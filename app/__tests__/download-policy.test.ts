import {
  evaluateDownloadNetwork,
  formatDownloadEta,
} from '../src/llama/downloadPolicy';
import { ifRangeValue } from '../src/llama/downloadTypes';
import { hasSplitGgufParts, isSplitGgufPart } from '../src/llama/ggufValidation';

const entry = (name: string) => ({
  name,
  path: `/models/${name}`,
  size: 1,
  isFile: () => true,
  isDirectory: () => false,
});

describe('download network policy', () => {
  it('fails closed for Wi-Fi-only on mobile, other and unknown connections', () => {
    for (const kind of ['mobile', 'other', 'unknown'] as const) {
      const decision = evaluateDownloadNetwork('wifi-only', { kind });
      expect(decision.allowed).toBe(false);
      expect(decision.requiresConfirmation).toBe(false);
    }
  });

  it('allows Wi-Fi and asks before a possibly metered mobile transfer', () => {
    expect(evaluateDownloadNetwork('wifi-only', { kind: 'wifi' }).allowed).toBe(true);
    expect(
      evaluateDownloadNetwork('ask-mobile', { kind: 'mobile' }).requiresConfirmation,
    ).toBe(true);
    expect(
      evaluateDownloadNetwork('ask-mobile', { kind: 'wifi', metered: true })
        .requiresConfirmation,
    ).toBe(true);
  });

  it('does not invent an ETA when total or rate is unknown', () => {
    expect(formatDownloadEta(100, 1000, 100)).toBe('~9s remaining');
    expect(formatDownloadEta(100, 1000, 0)).toBeNull();
    expect(formatDownloadEta(100, 0, 100)).toBeNull();
    expect(formatDownloadEta(1000, 1000, 100)).toBeNull();
  });
});

describe('conditional Range and split-GGUF guards', () => {
  it('uses a strong ETag but never a weak ETag as If-Range', () => {
    expect(ifRangeValue({ etag: '"v1"', lastModified: 'yesterday' })).toBe('"v1"');
    expect(ifRangeValue({ etag: 'W/"v1"' })).toBeUndefined();
    expect(ifRangeValue({ etag: 'W/"v1"', lastModified: 'yesterday' })).toBe(
      'yesterday',
    );
  });

  it('recognises numeric shard siblings without matching unrelated files', () => {
    expect(isSplitGgufPart('model.gguf.1', 'model.gguf')).toBe(true);
    expect(isSplitGgufPart('model.gguf.10', 'model.gguf')).toBe(true);
    expect(isSplitGgufPart('model.gguf.backup', 'model.gguf')).toBe(false);
    expect(isSplitGgufPart('other.gguf.1', 'model.gguf')).toBe(false);
    expect(
      hasSplitGgufParts(
        [entry('model.gguf'), entry('model.gguf.2')],
        'model.gguf',
      ),
    ).toBe(true);
  });
});
