import type { ModelEntry } from '../types';

export type ModelHubSection =
  | 'discover'
  | 'recommended'
  | 'installed'
  | 'downloads'
  | 'cloud'
  | 'favorites'
  | 'imported';

export type ModelFilter =
  | 'all'
  | 'local'
  | 'cloud'
  | 'free'
  | 'vision'
  | 'tools'
  | 'reasoning'
  | 'lightweight'
  | 'hindi'
  | 'embeddings'
  | 'context';

export const MODEL_FILTERS: Array<{ id: ModelFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'local', label: 'Local' },
  { id: 'cloud', label: 'Cloud' },
  { id: 'free', label: 'Free' },
  { id: 'vision', label: 'Vision' },
  { id: 'tools', label: 'Tools' },
  { id: 'reasoning', label: 'Reasoning' },
  { id: 'lightweight', label: 'Lightweight' },
  { id: 'hindi', label: 'Hindi' },
  { id: 'embeddings', label: 'Embeddings' },
  { id: 'context', label: 'Context 8k+' },
];

export function modelMatchesQuery(model: ModelEntry, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [
    model.name,
    model.alias,
    model.id,
    model.repo,
    model.file,
    model.family,
    model.params,
    model.quant,
    model.cloud?.providerId,
    model.cloud?.modelId,
    model.revision,
  ].some(value => value?.toLowerCase().includes(q));
}

export function modelMatchesFilter(
  model: ModelEntry,
  filter: ModelFilter,
  downloadedIds: string[] = [],
): boolean {
  // Downloaded IDs are used by Hub section selectors, not by capability
  // filters; keeping them in this API makes the shared indexing explicit.
  void downloadedIds;
  switch (filter) {
    case 'all':
      return true;
    case 'local':
      return !model.cloud;
    case 'cloud':
      return !!model.cloud;
    case 'free':
      return model.free === true || model.cloud?.modelId.endsWith(':free') === true;
    case 'vision':
      return model.vision === true;
    case 'tools':
      return model.tools === true;
    case 'reasoning':
      return model.reasoning === true || model.thinking === true;
    case 'lightweight': {
      if (model.cloud) return false;
      if (model.sizeBytes !== undefined) {
        return model.sizeBytes > 0 && model.sizeBytes <= 2 * 1024 ** 3;
      }
      return /(?:^|\b)(?:0\.[58]B|1B|1\.7B|2B|3B)(?:\b|$)/i.test(
        model.params,
      );
    }
    case 'hindi':
      return model.multilingual === true || /hindi|indic|devanagari/i.test(`${model.name} ${model.repo} ${model.notes ?? ''}`);
    case 'embeddings':
      return model.embedding === true || /embed/i.test(`${model.name} ${model.repo} ${model.file}`);
    case 'context':
      return (
        typeof model.contextLength === 'number' && model.contextLength >= 8192
      );
  }
}

/** One indexed catalogue feeds every Hub section and the chat picker. */
export function filterModelCatalogue(
  models: ModelEntry[],
  options: {
    query?: string;
    filter?: ModelFilter;
    downloadedIds?: string[];
  } = {},
): ModelEntry[] {
  return models.filter(
    model =>
      modelMatchesQuery(model, options.query ?? '') &&
      modelMatchesFilter(model, options.filter ?? 'all', options.downloadedIds),
  );
}

export function isImportedEntry(model: ModelEntry): boolean {
  return !!model.localPath || model.repo.startsWith('local/');
}

/**
 * The single index used by the Hub and the in-chat picker.
 *
 * A model can occur in the curated list, a Hub discovery and a custom
 * record at once. The first occurrence establishes stable ordering; later
 * metadata fills gaps without allowing an undefined field to erase a
 * known value. IDs, not display names, are the identity boundary.
 */
export function indexModelCatalogue(
  ...groups: Array<readonly ModelEntry[]>
): ModelEntry[] {
  const indexed = new Map<string, ModelEntry>();
  for (const group of groups) {
    for (const model of group) {
      if (!model.id) continue;
      const existing = indexed.get(model.id);
      if (!existing) {
        indexed.set(model.id, { ...model });
        continue;
      }
      const merged = { ...existing };
      for (const [key, value] of Object.entries(model)) {
        if (value !== undefined && value !== '') {
          (merged as unknown as Record<string, unknown>)[key] = value;
        }
      }
      indexed.set(model.id, merged);
    }
  }
  return [...indexed.values()];
}
