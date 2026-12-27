import {
  MODEL_SORTS,
  sortLabel,
  sortModels,
  type ModelSort,
} from '../src/llama/sort';
import type { ModelEntry } from '../src/types';

function model(id: string, name: string, sizeBytes = 0): ModelEntry {
  return {
    id,
    name,
    repo: `owner/${id}`,
    file: `${id}.gguf`,
    params: '',
    quant: 'Q4_K_M',
    family: 'Test',
    license: 'mit',
    uncensored: false,
    sizeBytes,
  };
}

const MODELS: ModelEntry[] = [
  model('big', 'Zeta 70B', 40 * 1024 * 1024),
  model('small', 'Alpha 1B', 1 * 1024 * 1024),
  model('mid', 'Mu 7B', 4 * 1024 * 1024),
  model('unknown', 'Omega', 0),
];

const sizeOf = (m: ModelEntry) => m.sizeBytes ?? 0;

describe('model sorting', () => {
  it('puts the smallest model first', () => {
    const sorted = sortModels(MODELS, 'size-asc', sizeOf);
    expect(sorted.map(m => m.id)).toEqual(['small', 'mid', 'big', 'unknown']);
  });

  it('puts the largest model first', () => {
    const sorted = sortModels(MODELS, 'size-desc', sizeOf);
    expect(sorted.map(m => m.id)).toEqual(['big', 'mid', 'small', 'unknown']);
  });

  it('sorts alphabetically', () => {
    const sorted = sortModels(MODELS, 'name', sizeOf);
    expect(sorted.map(m => m.name)).toEqual([
      'Alpha 1B',
      'Mu 7B',
      'Omega',
      'Zeta 70B',
    ]);
  });

  it('puts the most-liked model first', () => {
    // The Hub's favourites lead the list, because that is what the
    // Models screen shows when it opens.
    const liked: ModelEntry[] = [
      { ...model('quiet', 'Quiet 3B', 2 * 1024 * 1024), likes: 3 },
      { ...model('popular', 'Popular 8B', 8 * 1024 * 1024), likes: 900 },
      { ...model('middling', 'Middling 4B', 4 * 1024 * 1024), likes: 40 },
    ];

    const sorted = sortModels(liked, 'likes', sizeOf);
    expect(sorted.map(m => m.id)).toEqual(['popular', 'middling', 'quiet']);
  });

  it('puts models of unknown size last rather than pretending they are tiny', () => {
    const sorted = sortModels(MODELS, 'size-asc', sizeOf);
    expect(sorted[sorted.length - 1].id).toBe('unknown');
  });

  it('does not modify the list it was given', () => {
    const original = [...MODELS];
    sortModels(MODELS, 'size-desc', sizeOf);
    expect(MODELS).toEqual(original);
  });

  it('handles an empty list', () => {
    expect(sortModels([], 'size-asc', sizeOf)).toEqual([]);
  });

  it('offers the four orders the screen shows', () => {
    expect(MODEL_SORTS.map(o => o.key)).toEqual<ModelSort[]>([
      'likes',
      'size-asc',
      'size-desc',
      'name',
    ]);
    expect(MODEL_SORTS.every(o => o.label && o.hint)).toBe(true);
  });

  it('offers the size orders in both directions', () => {
    // The request was for "less to more" and "more to less".
    const labels = MODEL_SORTS.map(o => o.label);
    expect(labels).toContain('Size ↑');
    expect(labels).toContain('Size ↓');
  });

  it('labels every order it offers', () => {
    for (const option of MODEL_SORTS) {
      expect(sortLabel(option.key)).toBe(option.label);
    }
  });
});
