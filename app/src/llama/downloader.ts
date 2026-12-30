import * as fs from './fs';
import { Platform } from 'react-native';
import { hfResolveUrl } from './hf';
import type { ModelEntry } from '../types';
import { hasSplitGgufParts } from './ggufValidation';
import {
  ifRangeValue,
  type DownloadValidator,
  type ValidatorUpdate,
} from './downloadTypes';

/**
 * Model file management.
 *
 * Models live in the app's documents directory so they survive app restarts
 * and are not wiped by the OS cache cleaner. Files are named
 * "<repoOwner>__<repoName>__<file>" to avoid collisions between repos that
 * ship identically-named files.
 */

export const MODELS_DIR = `${fs.DocumentDirectoryPath}/models`;

/**
 * Make sure the models directory exists, and really is a directory.
 *
 * The native downloader opens the target file directly
 * (`new FileOutputStream(dest)`), so a missing parent directory surfaces as
 * `ENOENT: .../models/<name>.gguf.part: open failed: ENOENT (No such file or
 * directory)` — the download dies before a single byte arrives. `exists()` on
 * its own is not enough to catch that, because a plain *file* called "models"
 * would also satisfy it, so the directory is verified with `stat` afterwards.
 */
export async function ensureModelsDir(): Promise<void> {
  if (await fs.isDirectory(MODELS_DIR)) return;

  try {
    await fs.mkdir(MODELS_DIR);
  } catch {
    // Already there, or the platform refused — the check below decides.
  }

  if (!(await fs.isDirectory(MODELS_DIR))) {
    throw new Error(
      `Could not create the models directory (${MODELS_DIR}). ` +
        'Check that the app has free storage.',
    );
  }
}

export function localPathFor(repo: string, file: string): string {
  const safe = `${repo.replace(/\//g, '__')}__${file.replace(/\//g, '__')}`;
  return `${MODELS_DIR}/${safe}`;
}

export const SPLIT_GGUF_ERROR =
  'This GGUF is split across multiple files. Choose a complete single-file GGUF; split models are not loaded partially.';

class DownloadRejectedError extends Error {}

export function quarantinePathFor(repo: string, file: string): string {
  return `${stagingPathFor(repo, file)}.quarantine`;
}

/**
 * Where a model actually is on this device.
 *
 * A downloaded model is named after the repo and the file it came from, so
 * that two repos shipping the same file name cannot collide. An *imported*
 * model has no repo to download from — it was copied in from somewhere
 * else — so it keeps the path it was given when it was imported.
 *
 * Everything that asks "is this model on the device?" has to ask here
 * rather than working the path out again. When it did not, an imported
 * model looked missing in one place and present in another: the Models
 * tab offered to download it (from a repo called "local/…", which does
 * not exist), and loading it looked for a file that was never written.
 */
export function modelLocalPath(model: ModelEntry): string {
  return model.localPath ?? localPathFor(model.repo, model.file);
}

/**
 * True when this model came from this device rather than from the Hub.
 *
 * These cannot be downloaded: there is no repo to download them from.
 */
export function isImportedModel(model: ModelEntry): boolean {
  return !!model.localPath || model.repo.startsWith('local/');
}

/**
 * Where a download is written to.
 *
 * The app's own documents directory always exists, so the file is opened
 * there and only moved into the models directory once it is complete. That
 * keeps a missing models directory from killing the download itself.
 *
 * The name carries a counter so that two attempts at the same model never
 * share a file. They used to: the second attempt truncated the first
 * one's file, and whichever finished first moved the staging file away —
 * so the other one woke up to find it gone and failed with a bare
 * "ENOENT" for a file the person had never heard of.
 */
function stagingPathFor(repo: string, file: string): string {
  const safe = `${repo.replace(/\//g, '__')}__${file.replace(/\//g, '__')}`;
  // A stable path is what lets a paused/interrupted download resume the
  // same partial file after a relaunch. The running map prevents two
  // writers from using this path at once.
  return `${fs.DocumentDirectoryPath}/.${safe}.part`;
}

/**
 * Delete the staging files left behind by an interrupted download.
 *
 * Older builds used a counter in each staging name. Those files cannot
 * be matched to a queue record reliably, so remove only that legacy
 * shape. The stable `.part` path is retained: it is the resume data for
 * a paused or interrupted download.
 */
export async function cleanupStagingFiles(): Promise<void> {
  let entries: fs.DirEntry[];
  try {
    entries = await fs.readDir(fs.DocumentDirectoryPath);
  } catch {
    return;
  }

  for (const entry of entries) {
    if (!entry.isFile()) continue;
    if (!/^\..+\.\d+\.part$/.test(entry.name)) continue;
    // Stable `.part` files are deliberately not matched here.
    try {
      await fs.unlink(entry.path);
    } catch {
      // If it cannot be removed now, it will be removed next launch.
    }
  }
}

/**
 * Downloads that are running right now, keyed by repo and file.
 *
 * The key is the *file*, not the model entry, because two entries can
 * point at the same file — the curated catalogue and the Hub's own list
 * both describe it. Two downloads of one file fight over the same
 * staging path, and the loser fails with a file error that looks like
 * the disk's fault.
 */
const running = new Map<
  string,
  { handle: DownloadHandle; listeners: Set<(p: DownloadProgress) => void> }
>();

export type DownloadProgress = {
  received: number;
  /** 0 when the server did not say how big the file is. */
  total: number;
  /** 0..1, or 0 when the total is unknown. */
  fraction: number;
  /** bytes/sec */
  speed: number;
  /** Estimated seconds remaining; absent when the rate/total is unknown. */
  etaSeconds?: number;
};

export type DownloadHandle = {
  cancel: () => void;
  pause: () => void;
  resume: () => void;
  setMaxBytesPerSecond?: (maxBytesPerSecond: number) => void;
  promise: Promise<string>;
};

/**
 * Turn a failed download into something a person can act on.
 *
 * The raw failure is a status code and, usually, an HTML error page. The
 * page is worth a look because HuggingFace puts the reason in it — a
 * missing repo, a gated repo, and a missing file all come back as 404 —
 * but it is far too long to show in full, so the tags are stripped and
 * the first line or two are kept.
 */
function describeDownloadFailure(
  err: fs.DownloadStatusError,
  repo: string,
): string {
  const reason = summariseBody(err.body);

  switch (err.statusCode) {
    case 206:
      return (
        'The fallback download returned only part of the model. The unsafe ' +
        'partial file was discarded; try the download again.'
      );
    case 401:
    case 403:
      return (
        `HuggingFace refused "${repo}" (${err.statusCode}). The repo is ` +
        'gated — you have to be logged in and accept its licence on the ' +
        'website before the app can fetch it.'
      );
    case 404:
      return (
        `HuggingFace has no file for "${repo}" (404). The model may have ` +
        'been renamed, or the repo may be private.' +
        (reason ? ` The server said: ${reason}` : '')
      );
    default:
      return (
        `HuggingFace answered ${err.statusCode} for "${repo}".` +
        (reason ? ` It said: ${reason}` : ' Check your connection and try again.')
      );
  }
}

/** Pull the readable text out of an HTML error page. */
function summariseBody(body: string): string {
  if (!body) return '';
  const text = body
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length <= 160) return text;
  return `${text.slice(0, 160)}…`;
}

/**
 * Download a GGUF straight from the HuggingFace CDN.
 *
 * We stream to a `.part` file and rename on success, so an interrupted
 * download never leaves a half-written .gguf that llama.cpp would try to load.
 */
export type DownloadOptions = {
  /**
   * Trusted SHA-256 of the exact file (the Hub's LFS oid), when known.
   * The staged file is hashed and compared before it is committed; a
   * mismatch deletes the file and fails the download.
   */
  expectedSha256?: string;
  /** Exact byte size when the Hub reported one; a mismatch fails. */
  expectedSizeBytes?: number;
  /** Validator saved with an interrupted download for a safe If-Range retry. */
  validator?: DownloadValidator;
  /** Receive response validators; undefined clears an obsolete saved value. */
  onValidator?: (validator: ValidatorUpdate) => void;
  /** 0 means unlimited; otherwise the native downloader throttles to this rate. */
  maxBytesPerSecond?: number;
  /** Pause/resume notifications drive the queue without settling the promise. */
  onState?: (state: 'active' | 'paused') => void;
};

export function downloadModel(
  repo: string,
  file: string,
  onProgress?: (p: DownloadProgress) => void,
  options?: DownloadOptions,
): DownloadHandle {
  const key = `${repo}::${file}`;

  // Somebody is already fetching this file. Join them rather than
  // starting a second download that would fight over the same path.
  const already = running.get(key);
  if (already) {
    if (onProgress) already.listeners.add(onProgress);
    return already.handle;
  }

  const url = hfResolveUrl(repo, file);
  const destination = localPathFor(repo, file);
  const partial = stagingPathFor(repo, file);

  let jobId = 0;
  let cancelled = false;
  let pauseWhenReady = false;
  let resumeWhenReady = false;
  let speedWhenReady: number | undefined;
  let downloadHandle:
    | {
        pause: () => void;
        resume: () => void;
        cancel: () => void;
        setMaxBytesPerSecond?: (maxBytesPerSecond: number) => void;
      }
    | undefined;

  const listeners = new Set<(p: DownloadProgress) => void>();
  if (onProgress) listeners.add(onProgress);
  const emit = (p: DownloadProgress) => {
    const etaSeconds =
      p.total > 0 && p.received < p.total && p.speed > 0
        ? Math.max(0, Math.ceil((p.total - p.received) / p.speed))
        : undefined;
    const next = { ...p, ...(etaSeconds === undefined ? {} : { etaSeconds }) };
    listeners.forEach(listener => listener(next));
  };

  const removePartial = async () => {
    try {
      await fs.unlink(partial);
    } catch (err) {
      // Missing files are already clean. A real unlink failure must not be
      // hidden behind a successful Cancel/Delete message.
      if (await fs.exists(partial)) throw err;
    }
  };

  /** Keep rejected bytes out of the library without pretending they are a model. */
  const quarantinePartial = async () => {
    const quarantine = quarantinePathFor(repo, file);
    try {
      if (await fs.exists(quarantine)) await fs.unlink(quarantine);
      await fs.moveFile(partial, quarantine);
    } catch (quarantineError) {
      // Leaving the partial in place is safer than deleting the only copy.
      // The caller still fails; a later retry cannot commit it automatically.
      throw new Error(
        `The download was rejected, but its partial file could not be quarantined: ${fs.describeFsError(quarantineError)}`,
      );
    }
  };

  const rejectDownload = async (message: string): Promise<never> => {
    await quarantinePartial();
    throw new DownloadRejectedError(message);
  };

  const promise = (async () => {
    try {
      if (cancelled) throw new Error('Download cancelled');

      // The models directory is created *before* the download, but a failure
      // there must not stop the file from being fetched — the file is written
      // to the documents directory, which always exists, and moved afterwards.
      try {
        await ensureModelsDir();
      } catch {
        // Reported when the move below fails.
      }

      if (cancelled) throw new Error('Download cancelled');
      if (await fs.exists(destination)) {
        if (cancelled) throw new Error('Download cancelled');
        emit({ received: 0, total: 0, fraction: 1, speed: 0 });
        return destination;
      }

      // `lastAt` is zero until the first progress event arrives. The
      // download is *started* here, but the time between starting it and
      // the first event is the time the native module spent opening the
      // connection — not the time the bytes took to arrive.
      let lastBytes = 0;
      let lastAt = 0;
      let lastTotal = 0;
      let paused = false;

      const partialExists = await fs.exists(partial);
      const ifRange = partialExists
        ? ifRangeValue(options?.validator)
        : undefined;
      const headers: Record<string, string> = ifRange
        ? { 'If-Range': ifRange }
        : {};

      const handle = fs.downloadFile(
        url,
        partial,
        {
          onBegin: (total, received) => {
            // A resumed response includes the bytes already on disk. Do not
            // measure that old data as a new burst of network speed. Publish
            // the actual offset too: a restart from zero must not leave the
            // queue showing the previous partial file's byte count.
            const nextReceived = received ?? 0;
            lastBytes = nextReceived;
            lastAt = 0;
            lastTotal = total > 0 ? total : lastTotal;
            paused = false;
            emit({
              received: nextReceived,
              total: lastTotal,
              fraction: lastTotal > 0 ? nextReceived / lastTotal : 0,
              speed: 0,
            });
          },
          onProgress: (received, total) => {
            if (cancelled || paused) return;
            const now = Date.now();
            const seconds = lastAt ? (now - lastAt) / 1000 : 0;
            const speed = seconds > 0 ? (received - lastBytes) / seconds : 0;
            lastBytes = received;
            lastAt = now;
            lastTotal = total > 0 ? total : lastTotal;
            emit({
              received,
              total: lastTotal,
              fraction: lastTotal > 0 ? received / lastTotal : 0,
              speed: speed > 0 ? speed : 0,
            });
          },
          onPause: (received, total) => {
            if (cancelled) return;
            paused = true;
            lastTotal = total > 0 ? total : lastTotal;
            // The native paused event carries the actual on-disk offset.
            // Publish it before notifying the queue so Pause never shows a
            // stale percentage or a non-zero speed.
            emit({
              received,
              total: lastTotal,
              fraction: lastTotal > 0 ? received / lastTotal : 0,
              speed: 0,
            });
            options?.onState?.('paused');
          },
          onResume: () => {
            paused = false;
            options?.onState?.('active');
          },
          onValidator: validator => options?.onValidator?.(validator),
        },
        options?.maxBytesPerSecond ?? 0,
        headers,
      );
      downloadHandle = handle;
      jobId = handle.jobId;
      if (speedWhenReady !== undefined) {
        const limit = speedWhenReady;
        speedWhenReady = undefined;
        handle.setMaxBytesPerSecond?.(limit);
      }

      // Pause/resume/cancel can be tapped while the asynchronous directory
      // checks are still running. Apply the latest requested state once the
      // native handle exists instead of silently dropping the action.
      if (cancelled) handle.cancel();
      else if (pauseWhenReady) {
        pauseWhenReady = false;
        handle.pause();
      } else if (resumeWhenReady) {
        resumeWhenReady = false;
        handle.resume();
      }

      await handle.promise;

      if (cancelled) throw new Error('Download cancelled');

      // The file has to actually be on the disk before it is moved into
      // place. Without this check the failure appears later as a move
      // error about a file nobody has heard of.
      const written = await fs.fileSize(partial);
      if (written === undefined) {
        await removePartial();
        throw new Error(
          'The download finished without saving a file. The connection ' +
            'probably dropped — try again.',
        );
      }
      if (written === 0) {
        await removePartial();
        throw new Error('The server sent an empty file.');
      }

      // Verify before committing anything: exact size when known, GGUF
      // magic, and SHA-256 when a trusted hash is known. Invalid or
      // truncated data is discarded; transient connection failures above
      // deliberately retain the partial file for a safe Range retry.
      if (options?.expectedSizeBytes && written !== options.expectedSizeBytes) {
        return rejectDownload(
          `The download is the wrong size (${written} bytes, expected ` +
            `${options.expectedSizeBytes}). It was quarantined — try again.`,
        );
      }

      let magic: string;
      try {
        magic = await fs.read(partial, 4, 0, 'utf8');
      } catch (err) {
        return rejectDownload(
          `The downloaded file could not be read: ${fs.describeFsError(err)}`,
        );
      }
      if (magic !== 'GGUF') {
        return rejectDownload(
          'What arrived is not a GGUF model file, so it was quarantined.',
        );
      }

      // Refuse split GGUF sets rather than loading only the first file.
      // Check both the staging and final library locations; an unreadable
      // directory is not evidence that a split set is safe.
      const modelFileName = file.split('/').pop() ?? file;
      const localName = localPathFor(repo, file).split('/').pop() ?? modelFileName;
      for (const directory of [fs.DocumentDirectoryPath, MODELS_DIR]) {
        let entries: fs.DirEntry[];
        try {
          entries = await fs.readDir(directory);
        } catch (err) {
          // Retain the partial for a later retry, but never commit without
          // completing this safety check.
          throw new Error(
            `Could not verify that the download is a single GGUF file: ${fs.describeFsError(err)}`,
          );
        }
        if (
          hasSplitGgufParts(entries, modelFileName) ||
          hasSplitGgufParts(entries, localName)
        ) {
          return rejectDownload(SPLIT_GGUF_ERROR);
        }
      }

      if (options?.expectedSha256) {
        let actual: string;
        try {
          actual = (await fs.hash(partial, 'sha256')).toLowerCase();
        } catch {
          return rejectDownload(
            'The download could not be verified (hashing failed), so it was quarantined.',
          );
        }
        if (actual !== options.expectedSha256.toLowerCase()) {
          return rejectDownload(
            'The downloaded file does not match the published hash, so it was quarantined. Try downloading it again.',
          );
        }
      }

      // The directory may not exist after all — now it has to.
      await ensureModelsDir();

      // Never unlink a library file to make room for a download. A second
      // writer or an imported file must win the race honestly; our staged
      // file is quarantined and the existing model is left untouched.
      if (await fs.exists(destination)) {
        return rejectDownload(
          'A model already exists at this destination. It was left untouched; the new download was quarantined.',
        );
      }

      try {
        await fs.moveFile(partial, destination);
        return destination;
      } catch (moveError) {
        if (moveError instanceof DownloadRejectedError) throw moveError;
        if (await fs.exists(destination)) {
          return rejectDownload(
            'A model already exists at this destination. It was left untouched; the new download was quarantined.',
          );
        }

        // Some filesystems cannot rename across directories. Stage the
        // fallback copy under a non-model name and rename that atomically;
        // never copy directly over a library destination.
        const commitPath = `${destination}.commit`;
        try {
          if (await fs.exists(commitPath)) await fs.unlink(commitPath);
          await fs.copyFile(partial, commitPath);
          if (await fs.exists(destination)) {
            return rejectDownload(
              'A model already exists at this destination. It was left untouched; the new download was quarantined.',
            );
          }
          await fs.moveFile(commitPath, destination);
          try {
            await removePartial();
          } catch {
            // The destination is already complete; a leftover .part is not
            // loadable and can be removed by the next cleanup pass.
          }
          return destination;
        } catch (commitError) {
          if (commitError instanceof DownloadRejectedError) throw commitError;
          if (await fs.exists(destination)) {
            return rejectDownload(
              'A model already exists at this destination. It was left untouched; the new download was quarantined.',
            );
          }
          throw new Error(
            `The model downloaded but could not be saved atomically. ${fs.describeFsError(commitError)} The partial file was retained for retry.`,
          );
        }
      }
    } catch (err) {
      if (err instanceof DownloadRejectedError) throw err;
      if (cancelled || (err instanceof Error && err.message === 'Download cancelled')) {
        try {
          await removePartial();
        } catch (cleanupError) {
          throw new Error(
            'Download cancelled, but the partial file could not be removed: ' +
              fs.describeFsError(cleanupError),
          );
        }
        throw new Error('Download cancelled');
      }
      if (err instanceof fs.DownloadStatusError) {
        // The native bridge does not write HTTP error bodies to the partial
        // file. RNFS can, so its status errors explicitly request cleanup.
        if (!err.preservePartial) await removePartial();
        throw new Error(describeDownloadFailure(err, repo));
      }
      // A connection reset, timeout, or native I/O failure is retryable.
      // Keep the .part file: the next attempt asks for bytes=offset- and
      // the native bridges validate the response before appending.
      throw new Error(fs.describeFsError(err));
    }
  })();

  const handle: DownloadHandle = {
    cancel: () => {
      if (cancelled) return;
      cancelled = true;
      pauseWhenReady = false;
      resumeWhenReady = false;
      if (downloadHandle) downloadHandle.cancel();
      else if (jobId) fs.downloadFileCancel(jobId);
    },
    pause: () => {
      if (cancelled) return;
      if (downloadHandle) downloadHandle.pause();
      else {
        pauseWhenReady = true;
        resumeWhenReady = false;
      }
    },
    resume: () => {
      if (cancelled) return;
      if (downloadHandle) downloadHandle.resume();
      else {
        pauseWhenReady = false;
        resumeWhenReady = true;
      }
    },
    setMaxBytesPerSecond: (limit: number) => {
      if (downloadHandle?.setMaxBytesPerSecond) {
        downloadHandle.setMaxBytesPerSecond(limit);
      } else {
        speedWhenReady = limit;
      }
    },
    promise,
  };

  running.set(key, { handle, listeners });

  // The entry has to go when the download ends, whatever happened to it,
  // or the next attempt at the same file would be told it is already
  // running.
  const release = () => {
    if (running.get(key)?.handle === handle) running.delete(key);
  };
  promise.then(release, release);

  return handle;
}

export async function modelExists(repo: string, file: string): Promise<boolean> {
  return fs.exists(localPathFor(repo, file));
}

/**
 * Remove a model from the device.
 *
 * An imported model is under its own name, so it has to be looked up the
 * same way it was written — otherwise deleting it leaves the file behind.
 */
/** Remove only resume data, leaving an already downloaded model intact. */
export async function deletePartialModel(repo: string, file: string): Promise<void> {
  const partial = stagingPathFor(repo, file);
  try {
    await fs.unlink(partial);
  } catch (err) {
    // Missing files are already deleted. A real unlink failure must reach
    // the caller, otherwise Cancel/Delete can claim success while resume
    // data remains on disk.
    if (await fs.exists(partial)) throw err;
  }
}

export async function deleteLocalModel(model: ModelEntry): Promise<void> {
  const path = modelLocalPath(model);
  if (await fs.exists(path)) {
    await fs.unlink(path);
  }
  // Remove also discards any paused/interrupted resume data. Otherwise a
  // later Retry could resurrect a file the person just deleted.
  await deletePartialModel(model.repo, model.file);
}

export async function deleteModel(repo: string, file: string): Promise<void> {
  const path = localPathFor(repo, file);
  if (await fs.exists(path)) {
    await fs.unlink(path);
  }
  await deletePartialModel(repo, file);
}

/** Every .gguf already on the device. */
export async function listLocalModels(): Promise<string[]> {
  if (!(await fs.exists(MODELS_DIR))) return [];
  try {
    const entries = await fs.readDir(MODELS_DIR);
    return entries
      .filter(e => e.isFile() && e.name.endsWith('.gguf'))
      .map(e => e.path);
  } catch {
    return [];
  }
}

/** Total bytes used by downloaded models. */
export async function modelsDiskUsage(): Promise<number> {
  if (!(await fs.exists(MODELS_DIR))) return 0;
  try {
    const entries = await fs.readDir(MODELS_DIR);
    return entries
      .filter(e => e.isFile())
      .reduce((sum, e) => sum + Number(e.size) || 0, 0);
  } catch {
    return 0;
  }
}

/**
 * Free space on the volume holding the app's documents directory.
 * Returns bytes, or undefined when it can't be determined.
 */
export async function freeDiskBytes(): Promise<number | undefined> {
  return fs.freeDiskBytes();
}

/**
 * Import a .gguf that the user already has on the device (downloaded in a
 * browser, or side-loaded). Returns the new local path.
 */
export async function importModelFile(
  sourceUri: string,
  displayName: string,
): Promise<string> {
  await ensureModelsDir();
  const safeName = displayName.replace(/[^\w.-]/g, '_');
  const destination = `${MODELS_DIR}/imported__${safeName}`;

  if (Platform.OS === 'android' && sourceUri.startsWith('content://')) {
    // RNFS can't read content:// directly — the picker copies it for us first
    // (see ModelsScreen), so this path is only reached with a file:// uri.
    throw new Error('content:// URIs must be copied with keepLocalCopy first');
  }

  const from = await pathFromUri(sourceUri);
  if (await fs.exists(destination)) {
    await fs.unlink(destination);
  }

  // Move the file rather than copy it. The picker has already staged a
  // copy in the app's own storage, so copying it again left two copies
  // of a model that can be several gigabytes — on a phone that is the
  // difference between a model that fits and one that does not.
  try {
    await fs.moveFile(from, destination);
  } catch {
    // A rename across filesystems cannot work; fall back to a copy and
    // then take the staged file away.
    await fs.copyFile(from, destination);
    try {
      await fs.unlink(from);
    } catch {
      // The staged copy stays; the model is still imported.
    }
  }

  await removeStagingDir(from);
  return destination;
}

/**
 * Turn the picker's file:// URI into a path.
 *
 * The picker hands back a URL-encoded URI, so a file whose name has a
 * space in it comes back as "My%20Model.gguf" — which is not a path
 * anything can open. The escapes are decoded, but only when the decoded
 * name is the one actually on the device: a file whose name really does
 * contain a percent sign must not be mangled.
 */
async function pathFromUri(uri: string): Promise<string> {
  const raw = uri.replace(/^file:\/\//, '');
  if (!raw.includes('%')) return raw;

  let decoded: string;
  try {
    decoded = decodeURIComponent(raw);
  } catch {
    return raw;
  }

  if (await fs.exists(decoded)) return decoded;
  if (await fs.exists(raw)) return raw;
  return decoded;
}

/**
 * Remove the folder the picker staged the file in.
 *
 * The picker copies each picked file into a folder named with a random
 * id under the app's files directory. Once the model has been moved into
 * the models directory that folder is empty, and leaving it behind means
 * a stray folder per import for the lifetime of the app.
 *
 * Only an empty folder that the picker made is removed — a direct child
 * of the documents directory, and never the models directory itself.
 */
async function removeStagingDir(path: string): Promise<void> {
  const parent = path.slice(0, path.lastIndexOf('/'));
  if (!parent) return;
  if (parent === fs.DocumentDirectoryPath) return;
  if (parent === MODELS_DIR) return;
  // Only a direct child of the documents directory: the picker's folder
  // is one level down, the models directory is the only other one.
  if (!parent.startsWith(`${fs.DocumentDirectoryPath}/`)) return;
  if (parent.slice(fs.DocumentDirectoryPath.length + 1).includes('/')) return;

  try {
    const entries = await fs.readDir(parent);
    if (entries.length === 0) {
      await fs.unlink(parent);
    }
  } catch {
    // Not a directory, or not ours to remove.
  }
}
