/**
 * Sampling presets (V2 section 21 / EV-REQ-037.1, .2).
 * A preset is a named bundle over the raw controls; the active
 * preset is derived from the values, so manual edits honestly
 * reclassify to Custom. Reasoning prescribes thinking on.
 */

import {
  SAMPLING_PRESETS,
  detectPreset,
  presetByName,
} from '../src/store/presets';

describe('sampling presets', () => {
  it('offers the six named presets plus Custom', () => {
    expect(SAMPLING_PRESETS.map(p => p.name)).toEqual([
      'precise',
      'balanced',
      'creative',
      'coding',
      'reasoning',
      'storytelling',
    ]);
    for (const p of SAMPLING_PRESETS) {
      expect(p.values.temperature).toBeGreaterThanOrEqual(0);
      expect(p.values.temperature).toBeLessThanOrEqual(2);
      expect(p.values.topP).toBeGreaterThanOrEqual(0);
      expect(p.values.topP).toBeLessThanOrEqual(1);
    }
  });

  it('detects each preset from its values', () => {
    for (const p of SAMPLING_PRESETS) {
      expect(
        detectPreset({
          temperature: p.values.temperature,
          topP: p.values.topP,
          enableThinking: p.values.enableThinking ?? false,
        }),
      ).toBe(p.name);
    }
  });

  it('reclassifies manual edits as Custom', () => {
    expect(
      detectPreset({ temperature: 0.73, topP: 0.95, enableThinking: false }),
    ).toBe('custom');
    expect(
      detectPreset({ temperature: 0.7, topP: 0.5, enableThinking: false }),
    ).toBe('custom');
  });

  it('Reasoning requires thinking on', () => {
    const r = presetByName('reasoning');
    expect(r.values.enableThinking).toBe(true);
    expect(
      detectPreset({
        temperature: r.values.temperature,
        topP: r.values.topP,
        enableThinking: false,
      }),
    ).toBe('custom');
    expect(
      detectPreset({
        temperature: r.values.temperature,
        topP: r.values.topP,
        enableThinking: true,
      }),
    ).toBe('reasoning');
  });
});
