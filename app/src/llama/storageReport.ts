/**
 * Storage breakdown (V2 section 27 / EV-REQ-043.1).
 *
 * Real bytes where the filesystem can answer (model files, cache
 * files), free/total from getFSInfo, and honest counts where
 * AsyncStorage offers no size API — counts are labelled as
 * counts, never converted into invented megabytes.
 */

import * as fs from './fs';
import { MODELS_DIR } from './downloader';

export type StorageReport = {
  modelsBytes: number;
  modelFiles: number;
  /** Staging/partial files sitting beside the models. */
  stagingBytes: number;
  cacheBytes: number;
  freeBytes?: number;
  counts: {
    conversations: number;
    messages: number;
    documents: number;
    memories: number;
    templates: number;
  };
};

async function sumDir(
  path: string,
  accept: (name: string) => boolean,
): Promise<{ bytes: number; files: number }> {
  try {
    const entries = await fs.readDir(path);
    let bytes = 0;
    let files = 0;
    for (const entry of entries) {
      if (!entry.isFile() || !accept(entry.name)) continue;
      bytes += entry.size ?? 0;
      files += 1;
    }
    return { bytes, files };
  } catch {
    return { bytes: 0, files: 0 };
  }
}

export async function buildStorageReport(args: {
  conversations: number;
  messages: number;
  documents: number;
  memories: number;
  templates: number;
}): Promise<StorageReport> {
  const [models, staging, cache, freeBytes] = await Promise.all([
    sumDir(MODELS_DIR, name => name.endsWith('.gguf')),
    sumDir(MODELS_DIR, name => name.includes('.part')),
    sumDir(fs.CachesDirectoryPath, () => true),
    fs.freeDiskBytes(),
  ]);
  return {
    modelsBytes: models.bytes,
    modelFiles: models.files,
    stagingBytes: staging.bytes,
    cacheBytes: cache.bytes,
    freeBytes,
    counts: {
      conversations: args.conversations,
      messages: args.messages,
      documents: args.documents,
      memories: args.memories,
      templates: args.templates,
    },
  };
}
