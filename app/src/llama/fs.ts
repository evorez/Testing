/**
 * Filesystem access, wrapped.
 *
 * The app talks to one small filesystem surface instead of the native module
 * directly. That keeps the rest of the codebase free of library-specific
 * details (the upstream module exposes named exports, older versions exposed
 * a default export object) and gives us a single place to normalise the
 * handful of API differences between versions.
 */
import * as RNFSModule from '@dr.pogodin/react-native-fs';
import { startNativeDownload } from './nativeDownload';
import type { ValidatorUpdate } from './downloadTypes';

/** Absolute path of the app's documents directory. */
export const DocumentDirectoryPath: string = RNFSModule.DocumentDirectoryPath;

/** Absolute path of the app's cache directory. */
export const CachesDirectoryPath: string = RNFSModule.CachesDirectoryPath;

export function exists(path: string): Promise<boolean> {
  return RNFSModule.exists(path);
}

export function mkdir(path: string): Promise<void> {
  return RNFSModule.mkdir(path);
}

export function unlink(path: string): Promise<void> {
  return RNFSModule.unlink(path);
}

export function moveFile(from: string, to: string): Promise<void> {
  return RNFSModule.moveFile(from, to);
}


export function copyFile(from: string, to: string): Promise<void> {
  return RNFSModule.copyFile(from, to);
}

/** Read a whole file as text. */
/** Write a text file (UTF-8), replacing any existing content. */
export function writeFile(path: string, content: string): Promise<void> {
  return RNFSModule.writeFile(path, content, 'utf8');
}

export function readFile(path: string, encoding: 'utf8' | 'base64'): Promise<string> {
  return RNFSModule.readFile(path, encoding);
}

/**
 * Read `length` bytes starting at `position`.
 *
 * `encoding` of 'base64' returns the raw bytes as base64 — that is how the
 * GGUF header parser gets at a file without loading the whole thing.
 */
export function read(
  path: string,
  length: number,
  position: number,
  encoding: 'utf8' | 'base64',
): Promise<string> {
  return RNFSModule.read(path, length, position, encoding);
}

/** SHA-256 (or another algorithm the native module supports) of a file. */
export function hash(path: string, algorithm: string): Promise<string> {
  return RNFSModule.hash(path, algorithm);
}

export type DirEntry = {
  name: string;
  path: string;
  size: number;
  isFile: () => boolean;
  isDirectory: () => boolean;
};

export function readDir(path: string): Promise<DirEntry[]> {
  return RNFSModule.readDir(path);
}

export function stat(path: string): Promise<{ size: number }> {
  return RNFSModule.stat(path);
}

/** The size of a file in bytes, or undefined when it cannot be read. */
export async function fileSize(path: string): Promise<number | undefined> {
  try {
    const info = await RNFSModule.stat(path);
    const size = Number(info?.size);
    return Number.isFinite(size) ? size : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Turn a native failure into something a person can act on.
 *
 * The native module reports raw errno messages: "ENOENT: /data/user/0/
 * com.example/files/.model.gguf.part: open failed: ENOENT (No such file
 * or directory), open '…'". That is a bug report, not an explanation,
 * and it was being shown to people as the reason a download failed.
 */
export function describeFsError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');

  if (/ENOSPC|No space left/i.test(raw)) {
    return 'There is not enough free storage to finish this.';
  }
  if (/EACCES|Permission denied/i.test(raw)) {
    return 'The app is not allowed to write to its own storage.';
  }
  if (/ETIMEDOUT|timed out|timeout/i.test(raw)) {
    return 'The connection timed out.';
  }
  if (/ECONNRESET|Connection reset|ECONNABORTED/i.test(raw)) {
    return 'The connection dropped before the file had finished.';
  }
  if (/EISDIR/i.test(raw)) {
    return 'That path is a folder, not a file.';
  }
  if (/ENOENT|no such file/i.test(raw)) {
    return 'The file was not where it was expected to be.';
  }
  return raw;
}

/**
 * Is this path a directory?
 *
 * `exists()` is not enough: a plain file with the same name would satisfy it,
 * and the native downloader then fails with a confusing ENOENT when it tries
 * to write a file *inside* it.
 */
export async function isDirectory(path: string): Promise<boolean> {
  try {
    const info = await RNFSModule.stat(path);
    return typeof info.isDirectory === 'function' ? info.isDirectory() : false;
  } catch {
    return false;
  }
}

/** Free bytes on the volume backing the documents directory, if known. */
export async function freeDiskBytes(): Promise<number | undefined> {
  try {
    const info = await RNFSModule.getFSInfo();
    const free = Number(info?.freeSpace);
    return Number.isFinite(free) ? free : undefined;
  } catch {
    return undefined;
  }
}

export type DownloadResult = {
  statusCode: number;
  bytesWritten: number;
};

export type DownloadCallbacks = {
  onBegin?: (total: number, received?: number) => void;
  onProgress?: (received: number, total: number) => void;
  onPause?: (received: number, total: number) => void;
  onResume?: () => void;
  onValidator?: (validator: ValidatorUpdate) => void;
};

/**
 * The server refused to send the file.
 *
 * The native downloader writes whatever the server sent it — a 404 page
 * goes into the target file exactly as a model would — and reports the
 * status code back rather than failing the job. Left alone that means a
 * missing repo quietly produces a 2 KB file with a model's name on it.
 *
 * So the check has to be here, where the status code is first visible.
 */
export class DownloadStatusError extends Error {
  readonly statusCode: number;
  /** The response body, which is usually an HTML error page. */
  readonly body: string;

  constructor(
    statusCode: number,
    body: string,
    /** RNFS may have written the error response into the partial file. */
    readonly preservePartial = false,
  ) {
    super(`The server answered ${statusCode}.`);
    this.name = 'DownloadStatusError';
    this.statusCode = statusCode;
    this.body = body;
  }
}

/** Abort a download that is still running. */
export function downloadFileCancel(jobId: number): void {
  try {
    RNFSModule.stopDownload(jobId);
  } catch {
    // The job may already be finished; nothing to cancel.
  }
}

/**
 * Start a download. The returned `promise` resolves when the file is fully
 * written; `cancel` aborts it.
 *
 * The promise rejects when the server answered with anything other than
 * a 2xx. Nothing is written to disk in that case, so the caller does not
 * have to guess whether a file was left behind.
 */
export function downloadFile(
  fromUrl: string,
  toFile: string,
  callbacks: DownloadCallbacks = {},
  maxBytesPerSecond = 0,
  headers: Record<string, string> = {},
): {
  jobId: number;
  promise: Promise<DownloadResult>;
  cancel: () => void;
  pause: () => void;
  resume: () => void;
  setMaxBytesPerSecond?: (maxBytesPerSecond: number) => void;
} {
  const verify = (
    result: DownloadResult & { body?: string },
    preservePartial: boolean,
    requireFullResponse = false,
  ) => {
    const statusCode = Number(result?.statusCode) || 0;
    // RNFS has no native Range resume in this path. A 206 would contain
    // only the remaining bytes, so never accept it as a complete model.
    if (requireFullResponse && statusCode === 206) {
      throw new DownloadStatusError(statusCode, String(result?.body ?? ''), false);
    }
    if (statusCode < 200 || statusCode >= 300) {
      throw new DownloadStatusError(
        statusCode,
        String(result?.body ?? ''),
        preservePartial,
      );
    }
    return {
      statusCode,
      bytesWritten: Number(result?.bytesWritten) || 0,
    };
  };

  const native = startNativeDownload(
    fromUrl,
    toFile,
    headers,
    maxBytesPerSecond,
    callbacks,
  );
  if (native) {
    return {
      jobId: native.jobId,
      promise: native.promise.then(result => verify(result, true)),
      cancel: native.cancel,
      pause: native.pause,
      resume: native.resume,
      setMaxBytesPerSecond: native.setMaxBytesPerSecond,
    };
  }

  // RNFS can cancel on both platforms, but its Android resume method is a
  // no-op. Never pretend that a cancel is a pause: older binaries get an
  // explicit error instead of losing the partial file or corrupting it.
  const unsupported = () => {
    throw new Error('Pause and resume need the Evorez native download bridge.');
  };
  // RNFS overwrites rather than appending on Android. Do not send If-Range
  // here: without our native Range request it could only produce a full
  // response, and a conditional partial response is rejected below.
  const fallbackHeaders = { ...headers };
  // RNFS writes directly to toFile and has no reliable resume protocol. Clear
  // the old validator before it can truncate anything. If the app dies before
  // a successful completion, the next native attempt must reset the partial
  // instead of combining it with a validator from another response.
  callbacks.onValidator?.(undefined);
  let fallbackValidator: ValidatorUpdate = undefined;
  for (const key of Object.keys(fallbackHeaders)) {
    if (key.toLowerCase() === 'if-range' || key.toLowerCase() === 'range') {
      delete fallbackHeaders[key];
    }
  }
  const { jobId, promise } = RNFSModule.downloadFile({
    fromUrl,
    toFile,
    background: false,
    discretionary: false,
    headers: fallbackHeaders,
    progressDivider: 1,
    progressInterval: 250,
      begin: res => {
        callbacks.onBegin?.(
          Number(res.contentLength) || 0,
          Number(
            (res as unknown as { bytesWritten?: number }).bytesWritten,
          ) || 0,
        );
        const responseHeaders = res.headers as
          | Record<string, string | undefined>
          | undefined;
        const etag = responseHeaders?.etag ?? responseHeaders?.ETag;
        const lastModified =
          responseHeaders?.['last-modified'] ??
          responseHeaders?.['Last-Modified'];
        fallbackValidator =
          etag || lastModified
            ? {
                ...(etag ? { etag: String(etag) } : {}),
                ...(lastModified
                  ? { lastModified: String(lastModified) }
                  : {}),
              }
            : undefined;
      },
    progress: res => {
      callbacks.onProgress?.(
        Number(res.bytesWritten) || 0,
        Number(res.contentLength) || 0,
      );
    },
  });

  return {
    jobId,
    promise: promise.then(result => {
      const verified = verify(result, false, true);
      // The destination is complete only now. Publishing the validator before
      // this point could associate it with a partially overwritten old file.
      callbacks.onValidator?.(fallbackValidator);
      return verified;
    }),
    cancel: () => downloadFileCancel(jobId),
    pause: unsupported,
    resume: unsupported,
  };
}
