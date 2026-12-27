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
  onProgress?: (received: number, total: number) => void;
};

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
 */
export function downloadFile(
  fromUrl: string,
  toFile: string,
  callbacks: DownloadCallbacks = {},
): { jobId: number; promise: Promise<DownloadResult>; cancel: () => void } {
  const { jobId, promise } = RNFSModule.downloadFile({
    fromUrl,
    toFile,
    background: false,
    discretionary: false,
    progressDivider: 1,
    progressInterval: 250,
    progress: res => {
      callbacks.onProgress?.(
        Number(res.bytesWritten) || 0,
        Number(res.contentLength) || 0,
      );
    },
  });

  return {
    jobId,
    promise,
    cancel: () => downloadFileCancel(jobId),
  };
}
