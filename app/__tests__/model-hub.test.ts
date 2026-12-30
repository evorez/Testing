import {
  filterModelCatalogue,
  modelMatchesQuery,
} from '../src/llama/modelFilters';
import type { ModelEntry } from '../src/types';

const model = (patch: Partial<ModelEntry> = {}): ModelEntry => ({
  id: 'owner/repo@model.gguf',
  name: 'Example Model',
  repo: 'owner/repo',
  file: 'model.gguf',
  params: '3B',
  quant: 'Q4_K_M',
  family: 'Example',
  license: 'Apache 2.0',
  uncensored: false,
  ...patch,
});

describe('shared Model Hub catalogue filters', () => {
  it('searches alias, exact cloud ID and provider without requiring a download', () => {
    const cloud = model({
      id: 'cloud:openrouter:example',
      name: 'Example Cloud',
      alias: 'Everyday',
      cloud: { providerId: 'openrouter', modelId: 'example' },
    });
    expect(modelMatchesQuery(cloud, 'everyday')).toBe(true);
    expect(modelMatchesQuery(cloud, 'openrouter:example')).toBe(true);
    expect(modelMatchesQuery(cloud, 'not-present')).toBe(false);
  });

  it('does not infer capabilities that the catalogue left unknown', () => {
    const unknown = model();
    expect(filterModelCatalogue([unknown], { filter: 'vision' })).toEqual([]);
    expect(filterModelCatalogue([unknown], { filter: 'tools' })).toEqual([]);
    expect(
      filterModelCatalogue([model({ vision: true, tools: true })], {
        filter: 'vision',
      }),
    ).toHaveLength(1);
  });

  it('separates local and cloud destinations and explicit free models', () => {
    const local = model();
    const cloud = model({
      id: 'cloud:provider:free-model',
      cloud: { providerId: 'provider', modelId: 'free-model' },
      free: true,
    });
    expect(filterModelCatalogue([local, cloud], { filter: 'local' })).toEqual([
      local,
    ]);
    expect(filterModelCatalogue([local, cloud], { filter: 'cloud' })).toEqual([
      cloud,
    ]);
    expect(filterModelCatalogue([local, cloud], { filter: 'free' })).toEqual([
      cloud,
    ]);
  });

  it('uses known byte sizes for lightweight filtering', () => {
    const small = model({ sizeBytes: 1024 ** 3 });
    const large = model({ id: 'large', sizeBytes: 8 * 1024 ** 3 });
    expect(
      filterModelCatalogue([small, large], { filter: 'lightweight' }),
    ).toEqual([small]);
  });
});
