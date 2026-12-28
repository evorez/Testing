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

import type { ModelEntry } from '../types';

export type ModelSort = 'likes' | 'size-asc' | 'size-desc' | 'name';

export type SortOption = {
  key: ModelSort;
  label: string;
  /** Shown under the label in the sort menu. */
  hint: string;
};

export const MODEL_SORTS: SortOption[] = [
  {
    key: 'likes',
    label: 'Most liked',
    hint: 'The community’s favourites first',
  },
  {
    key: 'size-asc',
    label: 'Size ↑',
    hint: 'Smallest first — they fit on any phone',
  },
  {
    key: 'size-desc',
    label: 'Size ↓',
    hint: 'Largest first — the best answers',
  },
  {
    key: 'name',
    label: 'Name A–Z',
    hint: 'Alphabetical',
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
 * the size orders rather than pretending to be zero bytes.
 *
 * @param models    the models to sort
 * @param sort      which order to use
 * @param sizeOf    resolves a model's size in bytes (0 when unknown)
 */
export function sortModels(
  models: ModelEntry[],
  sort: ModelSort,
  sizeOf: (model: ModelEntry) => number,
): ModelEntry[] {
  const copy = [...models];

  /** Models whose size could not be looked up go last, not first. */
  const bySize = (a: ModelEntry, b: ModelEntry, direction: 1 | -1) => {
    const sa = sizeOf(a);
    const sb = sizeOf(b);
    if (!sa && sb) return 1;
    if (sa && !sb) return -1;
    if (sa === sb) return a.name.localeCompare(b.name);
    return (sa - sb) * direction;
  };

  /** The community's favourites first; the size breaks a tie. */
  const byLikes = (a: ModelEntry, b: ModelEntry) => {
    const ar = a.featuredRank ?? 999;
    const br = b.featuredRank ?? 999;
    if (ar !== br) return ar - br;
    const la = a.likes ?? 0;
    const lb = b.likes ?? 0;
    if (la !== lb) return lb - la;
    return bySize(a, b, 1);
  };

  switch (sort) {
    case 'likes':
      return copy.sort(byLikes);

    case 'size-asc':
      return copy.sort((a, b) => bySize(a, b, 1));

    case 'size-desc':
      return copy.sort((a, b) => bySize(a, b, -1));

    case 'name':
      return copy.sort((a, b) => a.name.localeCompare(b.name));

    default:
      return copy;
  }
}
