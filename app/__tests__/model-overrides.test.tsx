/**
 * Per-model sampling overrides + stop sequences (V2 section 21 /
 * EV-REQ-037.2).
 */

import { applyModelOverride, BUILTIN_STOP_SEQUENCES } from '../src/types';
import { DEFAULT_SETTINGS } from '../src/types';
import { loadModelOverrides } from '../src/store/settings';
import AsyncStorage from '@react-native-async-storage/async-storage';

describe('applyModelOverride', () => {
  it('overrides only the fields present, keeps the rest shared', () => {
    const base = { ...DEFAULT_SETTINGS };
    const merged = applyModelOverride(base, {
      temperature: 0.1,
      stopSequences: ['END'],
    });
    expect(merged.temperature).toBe(0.1);
    expect(merged.topP).toBe(base.topP);
    expect(merged.maxTokens).toBe(base.maxTokens);
    expect(merged.stopSequences).toEqual(['END']);
  });

  it('returns settings untouched without an override', () => {
    const base = { ...DEFAULT_SETTINGS };
    expect(applyModelOverride(base, undefined)).toBe(base);
  });

  it('keeps the built-in stop tokens available for composition', () => {
    expect(BUILTIN_STOP_SEQUENCES).toContain('</s>');
    expect(BUILTIN_STOP_SEQUENCES.length).toBeGreaterThan(0);
  });
});

describe('loadModelOverrides', () => {
  const mock = AsyncStorage as unknown as Record<string, jest.Mock>;
  beforeEach(() => {
    mock.getItem.mockResolvedValue(null);
  });

  it('returns {} when nothing stored', async () => {
    expect(await loadModelOverrides()).toEqual({});
  });

  it('drops malformed entries instead of trusting them', async () => {
    mock.getItem.mockResolvedValue(
      JSON.stringify({
        good: { temperature: 0.3, stopSequences: ['X', 4] },
        bad: 'nope',
        partial: { topP: 'high' },
      }),
    );
    const loaded = await loadModelOverrides();
    expect(loaded.good.temperature).toBe(0.3);
    expect(loaded.good.stopSequences).toEqual(['X']);
    expect(loaded.bad).toBeUndefined();
    expect(loaded.partial.topP).toBeUndefined();
  });
});
