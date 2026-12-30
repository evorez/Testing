import { fitEstimate } from '../src/llama/fit';
import { starterOfferFor } from '../src/llama/starter';
import {
  DEFAULT_PERSISTED,
  migrateReturningWelcome,
} from '../src/store/settings';
import type { ModelEntry } from '../src/types';

const smallModel: ModelEntry = {
  id: 'owner/small@model.gguf',
  name: 'Small local model',
  repo: 'owner/small',
  file: 'model.gguf',
  params: '1B',
  quant: 'Q4_K_M',
  family: 'Test',
  license: 'Apache 2.0',
  uncensored: false,
  sizeBytes: 1024 ** 3,
  featuredRank: 1,
};

describe('welcome and device-fit planning', () => {
  it('shows weights, KV, runtime and OS headroom as separate estimates', () => {
    const estimate = fitEstimate(1024 ** 3, 8 * 1024 ** 3, {
      contextSize: 2048,
      kvBytesPerToken: 1024,
      runtimeBufferBytes: 128 * 1024 ** 2,
      osHeadroomFraction: 0.1,
    });
    expect(estimate.weightsBytes).toBe(1024 ** 3);
    expect(estimate.kvCacheBytes).toBe(2048 * 1024);
    expect(estimate.runtimeBufferBytes).toBe(128 * 1024 ** 2);
    expect(estimate.osHeadroomBytes).toBe(Math.round(8 * 1024 ** 3 * 0.1));
    expect(estimate.assumptions.length).toBeGreaterThanOrEqual(4);
    expect(estimate.label).not.toBe('');
  });

  it('does not invent a fit rating without size or device memory', () => {
    expect(fitEstimate(undefined, 8 * 1024 ** 3).level).toBe('unknown');
    expect(fitEstimate(1024 ** 3, undefined).level).toBe('unknown');
  });

  it('offers only a small local starter and never starts a transfer', () => {
    const offer = starterOfferFor(
      [smallModel, { ...smallModel, id: 'large', sizeBytes: 8 * 1024 ** 3 }],
      8 * 1024 ** 3,
    );
    expect(offer?.model.id).toBe(smallModel.id);
    expect(offer?.costLabel).toContain('no API cost');
    expect(offer?.consentLabel).toContain('Nothing downloads automatically');
    expect(starterOfferFor([], 8 * 1024 ** 3)).toBeNull();
  });

  it('migrates returning users without overriding an explicit welcome choice', () => {
    const legacy = { ...DEFAULT_PERSISTED, welcomeCompleted: false };
    expect(migrateReturningWelcome(legacy, 2).welcomeCompleted).toBe(true);
    expect(migrateReturningWelcome(legacy, 0).welcomeCompleted).toBe(false);
    const explicit = {
      ...legacy,
      welcomeChoice: 'local' as const,
      welcomeCompleted: false,
    };
    expect(migrateReturningWelcome(explicit, 2)).toBe(explicit);
  });
});
