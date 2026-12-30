import AsyncStorage from '@react-native-async-storage/async-storage';
import { listModels, normaliseBaseUrl, type CloudModel } from './client';
import {
  cloudModelEntry,
  providerById,
  type ProviderId,
} from './providers';
import type { CloudProviderSettings } from '../../store/settings';
import type { ModelEntry } from '../../types';

/**
 * Per-provider cloud catalogues (V2 section 10 / EV-REQ-026.5).
 *
 * A provider is not one model: `GET /models` returns everything the
 * key may use. The picker therefore lists the fetched catalogue, not
 * just the single model the provider was left pointing at. Fetches
 * are cached per provider + base URL (never keyed by, or containing,
 * the API key): the picker renders from cache instantly, refreshes
 * when it opens and on pull-to-refresh, and a failed refresh falls
 * back to the cached list with the error said out loud — a stale
 * catalogue is labelled stale, never presented as fresh.
 */

export type CatalogResult = {
  models: CloudModel[];
  fromCache: boolean;
  fetchedAt: number;
  error?: string;
};

type CacheRecord = {
  baseUrl: string;
  fetchedAt: number;
  models: CloudModel[];
};

function cacheKey(providerId: ProviderId): string {
  return `phoneai.cloudCatalog.v1:${providerId}`;
}

function effectiveBaseUrl(
  providerId: ProviderId,
  baseUrlOverride?: string,
): string {
  const provider = providerById(providerId);
  return normaliseBaseUrl(baseUrlOverride || provider?.baseUrl || '');
}

async function readCache(
  providerId: ProviderId,
  baseUrl: string,
): Promise<CacheRecord | null> {
  try {
    const raw = await AsyncStorage.getItem(cacheKey(providerId));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CacheRecord;
    if (!Array.isArray(parsed.models)) return null;
    // A cache entry for a different endpoint is a different
    // provider's catalogue wearing this one's name — never serve it.
    if (normaliseBaseUrl(parsed.baseUrl) !== baseUrl) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** The cached catalogue only — no network. Null when never fetched. */
export async function peekCatalog(
  providerId: ProviderId,
  baseUrlOverride?: string,
): Promise<CatalogResult | null> {
  const base = effectiveBaseUrl(providerId, baseUrlOverride);
  const cached = await readCache(providerId, base);
  if (!cached) return null;
  return { models: cached.models, fromCache: true, fetchedAt: cached.fetchedAt };
}

/**
 * Fetch the provider's catalogue, falling back to cache on failure.
 * The API key is used for the request and never stored, logged, or
 * included in the cache key.
 */
export async function fetchCatalog(
  providerId: ProviderId,
  apiKey: string,
  baseUrlOverride?: string,
): Promise<CatalogResult> {
  const base = effectiveBaseUrl(providerId, baseUrlOverride);
  try {
    const models = await listModels(providerId, apiKey, baseUrlOverride);
    const record: CacheRecord = {
      baseUrl: base,
      fetchedAt: Date.now(),
      models,
    };
    try {
      await AsyncStorage.setItem(
        cacheKey(providerId),
        JSON.stringify(record),
      );
    } catch {
      // A cache write failure must not fail a good fetch.
    }
    return { models, fromCache: false, fetchedAt: record.fetchedAt };
  } catch (err) {
    const cached = await readCache(providerId, base);
    const message = (err as Error).message;
    if (cached) {
      return {
        models: cached.models,
        fromCache: true,
        fetchedAt: cached.fetchedAt,
        error: message,
      };
    }
    return { models: [], fromCache: false, fetchedAt: 0, error: message };
  }
}

/**
 * The cloud catalogue entries to offer: the model each provider was
 * left pointing at first (it is the one restore/Use already know),
 * then everything the fetched catalogue lists, de-duplicated by
 * exact model ID. Identity stays provider + exact model ID.
 */
export function buildCloudEntries(
  providers: Record<string, CloudProviderSettings> | undefined,
  catalogs: Record<string, CloudModel[]>,
): ModelEntry[] {
  const out: ModelEntry[] = [];
  const seen = new Set<string>();
  for (const [providerId, config] of Object.entries(providers ?? {})) {
    if (!config?.apiKey?.trim()) continue;
    const push = (modelId: string, details?: (typeof catalogs)[string][number]) => {
      const key = `${providerId}:${modelId}`;
      if (seen.has(key) || !modelId) return;
      seen.add(key);
      out.push(cloudModelEntry(providerId, modelId, details));
    };
    push(config.model?.trim() ?? '');
    for (const m of catalogs[providerId] ?? []) push(m.id, m);
  }
  return out;
}

import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * React state over the caches above: peek on mount (instant, offline),
 * explicit refresh on demand. When cloud use is switched off
 * (`enabled` false — Local Only), refresh is a peek: no network call
 * is made for catalogues, previews, or anything else.
 */
export function useCloudCatalogs(
  providers: Record<string, CloudProviderSettings> | undefined,
  enabled: boolean,
) {
  const [catalogs, setCatalogs] = useState<Record<string, CloudModel[]>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [refreshing, setRefreshing] = useState(false);
  const catalogsRef = useRef(catalogs);
  catalogsRef.current = catalogs;

  useEffect(() => {
    let alive = true;
    (async () => {
      const out: Record<string, CloudModel[]> = {};
      for (const [providerId, config] of Object.entries(providers ?? {})) {
        if (!config?.apiKey?.trim()) continue;
        const peeked = await peekCatalog(providerId, config.baseUrl);
        if (peeked) out[providerId] = peeked.models;
      }
      if (alive && Object.keys(out).length) setCatalogs(out);
    })();
    return () => {
      alive = false;
    };
    // Mount only: peeking is a first-render concern; refresh() owns
    // every later update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refresh = useCallback(async () => {
    const entries = Object.entries(providers ?? {}).filter(([, c]) =>
      c?.apiKey?.trim(),
    );
    if (!entries.length) return;

    if (!enabled) {
      // Local Only: cache peeks only — zero network.
      const out: Record<string, CloudModel[]> = {};
      for (const [providerId, config] of entries) {
        const peeked = await peekCatalog(providerId, config.baseUrl);
        if (peeked) out[providerId] = peeked.models;
      }
      if (Object.keys(out).length) setCatalogs(out);
      return;
    }

    setRefreshing(true);
    try {
      const next: Record<string, CloudModel[]> = { ...catalogsRef.current };
      const nextErrors: Record<string, string> = {};
      for (const [providerId, config] of entries) {
        const result = await fetchCatalog(
          providerId,
          config.apiKey,
          config.baseUrl,
        );
        if (result.models.length > 0) {
          next[providerId] = result.models;
        }
        // An empty result after an error keeps the previous list: a
        // transient failure must not empty the picker.
        if (result.error) nextErrors[providerId] = result.error;
      }
      setCatalogs(next);
      setErrors(nextErrors);
    } finally {
      setRefreshing(false);
    }
  }, [providers, enabled]);

  return { catalogs, errors, refreshing, refresh };
}
