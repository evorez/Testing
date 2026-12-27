import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { ModelPickerSheet } from '../src/components/ModelPickerSheet';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import type { ModelEntry } from '../src/types';

function model(id: string, name: string): ModelEntry {
  return {
    id,
    name,
    repo: `owner/${id}`,
    file: `${id}.gguf`,
    params: '1B',
    quant: 'Q4_K_M',
    family: 'Test',
    license: 'mit',
    uncensored: false,
    sizeBytes: 1024,
  };
}

const MODELS = [
  model('a', 'Alpha On Device'),
  model('b', 'Beta Not Downloaded'),
  model('c', 'Gamma On Device'),
];

function collectText(node: any): string[] {
  if (node == null) return [];
  if (typeof node === 'string') return [node];
  if (typeof node === 'number') return [String(node)];
  if (Array.isArray(node)) return node.flatMap(collectText);
  return collectText(node.children);
}

async function renderSheet(downloadedIds: string[]) {
  let tree: ReactTestRenderer.ReactTestRenderer | undefined;

  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(
      <ThemeProvider>
        <ModelPickerSheet
          visible={true}
          models={MODELS}
          downloadedIds={downloadedIds}
          onSelect={() => {}}
          onClose={() => {}}
          onBrowse={() => {}}
        />
      </ThemeProvider>,
    );
  });

  return collectText(tree!.toJSON());
}

describe('model picker', () => {
  it('lists only the models that are on the device', async () => {
    const texts = await renderSheet(['a', 'c']);

    expect(texts).toContain('Alpha On Device');
    expect(texts).toContain('Gamma On Device');
    expect(texts).not.toContain('Beta Not Downloaded');
  });

  it('says so when nothing is downloaded yet', async () => {
    const texts = await renderSheet([]);

    expect(texts).toContain('No models on this device yet');
    expect(texts).not.toContain('Alpha On Device');
  });

  it('still offers a way to get more models', async () => {
    const texts = await renderSheet([]);
    expect(texts).toContain('Get more models');
  });
});
