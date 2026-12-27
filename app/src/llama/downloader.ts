import RNFS from 'react-native-fs';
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

export const MODELS_DIR = `${RNFS.DocumentDirectoryPath}/models`;

export async function ensureModelsDir(): Promise<void> {
  if (!(await RNFS.exists(MODELS_DIR))) {
    await RNFS.mkdir(MODELS_DIR);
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

    if (await RNFS.exists(destination)) {
      onProgress?.({ received: 0, total: 0, fraction: 1, speed: 0 });
      return destination;
    }

    const startedAt = Date.now();
    let lastBytes = 0;

    const { jobId: id, promise: inner } = RNFS.downloadFile({
      fromUrl: url,
      toFile: partial,
      background: false,
      discretionary: false,
      progressDivider: 1,
      progressInterval: 250,
      progress: res => {
        if (cancelled) return;
        const received = res.bytesWritten;
        const total = res.contentLength;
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
    jobId = id;

    try {
      await inner;
    } catch (err) {
      // Clean up the partial file so a retry starts from scratch.
      if (await RNFS.exists(partial)) {
        try {
          await RNFS.unlink(partial);
        } catch {
          // ignore
        }
      }
      throw err;
    }

    if (cancelled) {
      if (await RNFS.exists(partial)) {
        try {
          await RNFS.unlink(partial);
        } catch {
          // ignore
        }
      }
      throw new Error('Download cancelled');
    }

    if (await RNFS.exists(destination)) {
      try {
        await RNFS.unlink(destination);
      } catch {
        // ignore
      }
    }
    await RNFS.moveFile(partial, destination);
    return destination;
  })();

  return {
    cancel: () => {
      cancelled = true;
      try {
        RNFS.stopDownload(jobId);
      } catch {
        // ignore
      }
    },
    promise,
  };
}

export async function modelExists(repo: string, file: string): Promise<boolean> {
  return RNFS.exists(localPathFor(repo, file));
}

export async function deleteModel(repo: string, file: string): Promise<void> {
  const path = localPathFor(repo, file);
  if (await RNFS.exists(path)) {
    await RNFS.unlink(path);
  }
}

/** Every .gguf already on the device. */
export async function listLocalModels(): Promise<string[]> {
  if (!(await RNFS.exists(MODELS_DIR))) return [];
  try {
    const entries = await RNFS.readDir(MODELS_DIR);
    return entries
      .filter(e => e.isFile() && e.name.endsWith('.gguf'))
      .map(e => e.path);
  } catch {
    return [];
  }
}

/** Total bytes used by downloaded models. */
export async function modelsDiskUsage(): Promise<number> {
  if (!(await RNFS.exists(MODELS_DIR))) return 0;
  try {
    const entries = await RNFS.readDir(MODELS_DIR);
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
  try {
    const stat = await RNFS.stat(MODELS_DIR);
    const free = Number((stat as any).freeSpace);
    return Number.isFinite(free) ? free : undefined;
  } catch {
    return undefined;
  }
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
  if (await RNFS.exists(destination)) {
    await RNFS.unlink(destination);
  }
  await RNFS.copyFile(from, destination);
  return destination;
}
