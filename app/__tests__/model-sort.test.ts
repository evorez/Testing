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
const none = () => false;

describe('model sorting', () => {
  it('puts the smallest model first', () => {
    const sorted = sortModels(MODELS, 'ram-asc', sizeOf, none);
    expect(sorted.map(m => m.id)).toEqual(['small', 'mid', 'big', 'unknown']);
  });

  it('puts the largest model first', () => {
    const sorted = sortModels(MODELS, 'ram-desc', sizeOf, none);
    expect(sorted.map(m => m.id)).toEqual(['big', 'mid', 'small', 'unknown']);
  });

  it('sorts alphabetically', () => {
    const sorted = sortModels(MODELS, 'name', sizeOf, none);
    expect(sorted.map(m => m.name)).toEqual([
      'Alpha 1B',
      'Mu 7B',
      'Omega',
      'Zeta 70B',
    ]);
  });

  it('puts what is on the device first', () => {
    const onDevice = (m: ModelEntry) => m.id === 'mid';
    const sorted = sortModels(MODELS, 'downloaded', sizeOf, onDevice);
    expect(sorted[0].id).toBe('mid');
    // The rest keep the biggest-first order.
    expect(sorted.slice(1).map(m => m.id)).toEqual(['big', 'small', 'unknown']);
  });

  it('puts models of unknown size last rather than pretending they are tiny', () => {
    const sorted = sortModels(MODELS, 'ram-asc', sizeOf, none);
    expect(sorted[sorted.length - 1].id).toBe('unknown');
  });

  it('does not modify the list it was given', () => {
    const original = [...MODELS];
    sortModels(MODELS, 'ram-desc', sizeOf, none);
    expect(MODELS).toEqual(original);
  });

  it('handles an empty list', () => {
    expect(sortModels([], 'ram-asc', sizeOf, none)).toEqual([]);
  });

  it('offers the four orders the screen shows', () => {
    expect(MODEL_SORTS.map(o => o.key)).toEqual<ModelSort[]>([
      'ram-asc',
      'ram-desc',
      'name',
      'downloaded',
    ]);
    expect(MODEL_SORTS.every(o => o.label && o.hint)).toBe(true);
  });

  it('labels every order it offers', () => {
    for (const option of MODEL_SORTS) {
      expect(sortLabel(option.key)).toBe(option.label);
    }
  });
});
