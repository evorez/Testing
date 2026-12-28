/**
 * Context meter (V2 section 18 / EV-REQ-034.5), lite.
 *
 * Character-based composition of instructions + history with a
 * labelled rough percentage of the configured window. No token
 * counts are invented; empty segments are omitted.
 */

import { buildContextMeter } from '../src/store/contextMeter';

describe('buildContextMeter', () => {
  it('sums segments and estimates window use at ~4 chars/token', () => {
    const meter = buildContextMeter({
      systemPromptChars: 400,
      historyChars: 3600,
      contextSize: 2048,
    });
    expect(meter.totalChars).toBe(4000);
    expect(meter.segments).toHaveLength(2);
    // 4000 chars ≈ 1000 tokens ≈ 49% of 2048.
    expect(meter.usedPercent).toBe(49);
  });

  it('omits empty segments and handles unknown window', () => {
    const meter = buildContextMeter({
      systemPromptChars: 100,
      historyChars: 0,
      contextSize: 0,
    });
    expect(meter.segments).toHaveLength(1);
    expect(meter.usedPercent).toBeNull();
  });

  it('caps the percentage at 100', () => {
    const meter = buildContextMeter({
      systemPromptChars: 999_999,
      historyChars: 0,
      contextSize: 2048,
    });
    expect(meter.usedPercent).toBe(100);
  });
});
