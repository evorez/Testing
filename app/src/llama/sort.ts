/**
 * Sorting for the models list.
 *
 * The list mixes curated models (whose size is looked up on HuggingFace) and
 * imported ones (whose size comes from the file on disk). Sorting therefore
 * works on a size *resolver* rather than on a field, so the caller decides
 * where the number comes from.
 *
 * Kept free of React so it can be unit tested directly.
 */

import { estimateRamMb } from '../theme';
import type { ModelEntry } from '../types';

export type ModelSort = 'ram-asc' | 'ram-desc' | 'name' | 'downloaded';

export type SortOption = {
  key: ModelSort;
  label: string;
  /** Shown under the label in the sort menu. */
  hint: string;
};

export const MODEL_SORTS: SortOption[] = [
  {
    key: 'ram-asc',
    label: 'Low RAM first',
    hint: 'Smallest models first — they fit anywhere',
  },
  {
    key: 'ram-desc',
    label: 'High RAM first',
    hint: 'Biggest models first — the best answers',
  },
  {
    key: 'name',
    label: 'Name A–Z',
    hint: 'Alphabetical',
  },
  {
    key: 'downloaded',
    label: 'Downloaded first',
    hint: 'What is on this device, then the rest',
  },
];

/** The label shown on the sort control. */
export function sortLabel(sort: ModelSort): string {
  return MODEL_SORTS.find(o => o.key === sort)?.label ?? 'Sort';
}

/**
 * Sort a list of models.
 *
 * Models whose size is unknown (the HuggingFace lookup failed) sort last in
 * the RAM orders rather than pretending to be zero bytes.
 *
 * @param models    the models to sort
 * @param sort      which order to use
 * @param sizeOf    resolves a model's size in bytes (0 when unknown)
 * @param isDownloaded tells whether the model is already on the device
 */
export function sortModels(
  models: ModelEntry[],
  sort: ModelSort,
  sizeOf: (model: ModelEntry) => number,
  isDownloaded: (model: ModelEntry) => boolean,
): ModelEntry[] {
  const copy = [...models];

  /**
   * The estimated RAM a model needs. A GGUF is memory-mapped, so the weight
   * file is roughly the working set plus the KV cache — about 1.5x the file
   * size. It is an estimate, but it is the number the "Low RAM first" order
   * is about.
   */
  const ramOf = (m: ModelEntry) => estimateRamMb(sizeOf(m));

  /** Models whose size could not be looked up go last, not first. */
  const byRam = (a: ModelEntry, b: ModelEntry, direction: 1 | -1) => {
    const ra = ramOf(a);
    const rb = ramOf(b);
    if (!ra && rb) return 1;
    if (ra && !rb) return -1;
    if (ra === rb) return a.name.localeCompare(b.name);
    return (ra - rb) * direction;
  };

  switch (sort) {
    case 'ram-asc':
      return copy.sort((a, b) => byRam(a, b, 1));

    case 'ram-desc':
      return copy.sort((a, b) => byRam(a, b, -1));

    case 'name':
      return copy.sort((a, b) => a.name.localeCompare(b.name));

    case 'downloaded':
      return copy.sort((a, b) => {
        const da = isDownloaded(a) ? 0 : 1;
        const db = isDownloaded(b) ? 0 : 1;
        if (da !== db) return da - db;
        return byRam(a, b, -1);
      });

    default:
      return copy;
  }
}
