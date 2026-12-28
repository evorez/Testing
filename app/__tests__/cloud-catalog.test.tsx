/**
 * Per-provider cloud catalogues (V2 section 10 / EV-REQ-026.5).
 *
 *   1. A fetched catalogue is cached per provider (never under a key
 *      that contains the API key) and served on peek.
 *   2. A failed refresh falls back to the cached list, labelled with
 *      its error — stale is said out loud.
 *   3. A cache written for a different endpoint is never served.
 *   4. Entries: configured model first, catalogue deduped, keyless
 *      providers skipped.
 *   5. Local Only (enabled=false): refresh makes zero network calls.
 */

import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { render } from '../test-utils/render';
import {
  buildCloudEntries,
  fetchCatalog,
  peekCatalog,
  useCloudCatalogs,
} from '../src/llama/cloud/catalog';
import type { CloudProviderSettings } from '../src/store/settings';

const mockListModels = jest.fn();

jest.mock('../src/llama/cloud/client', () => ({
  listModels: (...args: unknown[]) => mockListModels(...args),
  normaliseBaseUrl: (url: string) => url.replace(/\/+$/, ''),
  streamChat: jest.fn(),
  testProvider: jest.fn(async () => ({ ok: true, message: 'ok', models: 0 })),
}));

const store = new Map<string, string>();

beforeEach(() => {
  store.clear();
  mockListModels.mockReset();
  const mock = AsyncStorage as unknown as Record<string, jest.Mock>;
  mock.getItem.mockImplementation(async (k: string) => store.get(k) ?? null);
  mock.setItem.mockImplementation(async (k: string, v: string) => {
    store.set(k, v);
  });
  mock.removeItem.mockImplementation(async (k: string) => {
    store.delete(k);
  });
});

describe('fetch + cache', () => {
  it('caches a successful fetch and peeks it back', async () => {
    mockListModels.mockResolvedValue([
      { id: 'model-a', name: 'Model A' },
      { id: 'model-b', name: 'Model B', contextLength: 128000 },
    ]);

    const result = await fetchCatalog('openrouter', 'sk-secret-1');
    expect(result.fromCache).toBe(false);
    expect(result.models.map(m => m.id)).toEqual(['model-a', 'model-b']);

    const peeked = await peekCatalog('openrouter');
    expect(peeked?.fromCache).toBe(true);
    expect(peeked?.models).toHaveLength(2);

    // The key is never part of storage keys or values.
    for (const [k, v] of store.entries()) {
      expect(k).not.toContain('sk-secret-1');
      expect(v).not.toContain('sk-secret-1');
    }
  });

  it('falls back to cache with the error when a refresh fails', async () => {
    mockListModels.mockResolvedValue([{ id: 'model-a', name: 'Model A' }]);
    await fetchCatalog('openrouter', 'sk-secret-1');

    mockListModels.mockRejectedValue(new Error('provider is down'));
    const result = await fetchCatalog('openrouter', 'sk-secret-1');
    expect(result.fromCache).toBe(true);
    expect(result.models.map(m => m.id)).toEqual(['model-a']);
    expect(result.error).toContain('provider is down');
  });

  it('returns an empty, errored result with no cache and no prior fetch', async () => {
    mockListModels.mockRejectedValue(new Error('nope'));
    const result = await fetchCatalog('groq', 'sk-secret-2');
    expect(result.models).toEqual([]);
    expect(result.error).toContain('nope');
    expect(await peekCatalog('groq')).toBeNull();
  });

  it('never serves a cache written for a different endpoint', async () => {
    mockListModels.mockResolvedValue([{ id: 'model-a', name: 'Model A' }]);
    await fetchCatalog('openrouter', 'sk-secret-1');
    expect(await peekCatalog('openrouter', 'https://other.example/v1')).toBeNull();
  });
});

describe('buildCloudEntries', () => {
  const providers: Record<string, CloudProviderSettings> = {
    openrouter: { apiKey: 'sk-1', model: 'configured/model' },
    groq: { apiKey: 'sk-2' },
    deepseek: { apiKey: '' },
  };

  it('puts the configured model first and dedupes the catalogue', () => {
    const entries = buildCloudEntries(providers, {
      openrouter: [
        { id: 'configured/model', name: 'Configured' },
        { id: 'other/model', name: 'Other' },
      ],
      groq: [{ id: 'llama-3.3', name: 'Llama' }],
    });
    expect(entries.map(e => e.id)).toEqual([
      'cloud:openrouter:configured/model',
      'cloud:openrouter:other/model',
      'cloud:groq:llama-3.3',
    ]);
  });
});

describe('the Local Only gate', () => {
  it('refresh with enabled=false peeks only — zero network', async () => {
    mockListModels.mockResolvedValue([{ id: 'model-a', name: 'Model A' }]);
    await fetchCatalog('openrouter', 'sk-secret-1');
    mockListModels.mockClear();

    const probe: { refresh?: () => Promise<void> } = {};
    function Probe() {
      const { refresh } = useCloudCatalogs(
        { openrouter: { apiKey: 'sk-secret-1' } },
        false,
      );
      probe.refresh = refresh;
      return null;
    }
    await render(<Probe />);
    await probe.refresh!();
    expect(mockListModels).not.toHaveBeenCalled();
  });
});
