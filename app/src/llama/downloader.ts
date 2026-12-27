import * as fs from './fs';
import { Platform } from 'react-native';
import { hfResolveUrl } from './hf';

/**
 * Model file management.
 *
 * Models live in the app's documents directory so they survive app restarts
 * and are not wiped by the OS cache cleaner. Files are named
 * "<repoOwner>__<repoName>__<file>" to avoid collisions between repos that
 * ship identically-named files.
 */

export const MODELS_DIR = `${fs.DocumentDirectoryPath}/models`;

export async function ensureModelsDir(): Promise<void> {
  if (!(await fs.exists(MODELS_DIR))) {
    await fs.mkdir(MODELS_DIR);
  }
}

export function localPathFor(repo: string, file: string): string {
  const safe = `${repo.replace(/\//g, '__')}__${file.replace(/\//g, '__')}`;
  return `${MODELS_DIR}/${safe}`;
}

export type DownloadProgress = {
  received: number;
  total: number;
  /** 0..1 */
  fraction: number;
  /** bytes/sec */
  speed: number;
};

export type DownloadHandle = {
  cancel: () => void;
  promise: Promise<string>;
};

/**
 * Download a GGUF straight from the HuggingFace CDN.
 *
 * We stream to a `.part` file and rename on success, so an interrupted
 * download never leaves a half-written .gguf that llama.cpp would try to load.
 */
export function downloadModel(
  repo: string,
  file: string,
  onProgress?: (p: DownloadProgress) => void,
): DownloadHandle {
  const url = hfResolveUrl(repo, file);
  const destination = localPathFor(repo, file);
  const partial = `${destination}.part`;

  let jobId = 0;
  let cancelled = false;

  const promise = (async () => {
    await ensureModelsDir();

    if (await fs.exists(destination)) {
      onProgress?.({ received: 0, total: 0, fraction: 1, speed: 0 });
      return destination;
    }

    const startedAt = Date.now();
    let lastBytes = 0;

    const handle = fs.downloadFile(url, partial, {
      onProgress: (received, total) => {
        if (cancelled) return;
        const elapsed = (Date.now() - startedAt) / 1000;
        const speed = elapsed > 0 ? (received - lastBytes) / elapsed : 0;
        lastBytes = received;
        onProgress?.({
          received,
          total,
          fraction: total > 0 ? received / total : 0,
          speed,
        });
      },
    });
    jobId = handle.jobId;

    try {
      await handle.promise;
    } catch (err) {
      // Clean up the partial file so a retry starts from scratch.
      if (await fs.exists(partial)) {
        try {
          await fs.unlink(partial);
        } catch {
          // ignore
        }
      }
      throw err;
    }

    if (cancelled) {
      if (await fs.exists(partial)) {
        try {
          await fs.unlink(partial);
        } catch {
          // ignore
        }
      }
      throw new Error('Download cancelled');
    }

    if (await fs.exists(destination)) {
      try {
        await fs.unlink(destination);
      } catch {
        // ignore
      }
    }
    await fs.moveFile(partial, destination);
    return destination;
  })();

  return {
    cancel: () => {
      cancelled = true;
      if (jobId) {
        fs.downloadFileCancel(jobId);
      }
    },
    promise,
  };
}

export async function modelExists(repo: string, file: string): Promise<boolean> {
  return fs.exists(localPathFor(repo, file));
}

export async function deleteModel(repo: string, file: string): Promise<void> {
  const path = localPathFor(repo, file);
  if (await fs.exists(path)) {
    await fs.unlink(path);
  }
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

  const from = sourceUri.replace(/^file:\/\//, '');
  if (await fs.exists(destination)) {
    await fs.unlink(destination);
  }
  await fs.copyFile(from, destination);
  return destination;
}
