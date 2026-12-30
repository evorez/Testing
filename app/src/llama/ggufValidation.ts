import type { DirEntry } from './fs';

/** GGUF split files use a numeric sibling suffix (model.gguf.1, …). */
export function isSplitGgufPart(fileName: string, modelFileName: string): boolean {
  const base = modelFileName.split('/').pop() ?? modelFileName;
  const escaped = base.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`^${escaped}\\.\\d+$`).test(fileName);
}

/**
 * A single-file GGUF loader must not silently load only the first part.
 * This check is intentionally conservative and does not attempt to
 * reconstruct a multi-file model.
 */
export function hasSplitGgufParts(
  entries: DirEntry[],
  modelFileName: string,
): boolean {
  return entries.some(entry =>
    isSplitGgufPart(entry.name, modelFileName),
  );
}
