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

const mountedTrees: ReactTestRenderer.ReactTestRenderer[] = [];

afterEach(async () => {
  await ReactTestRenderer.act(async () => {
    for (const tree of mountedTrees) tree.unmount();
  });
  mountedTrees.length = 0;
});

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

  mountedTrees.push(tree!);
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

    expect(texts).toContain('No downloaded models');
    expect(texts).not.toContain('Alpha On Device');
  });

  it('still offers a way to get more models', async () => {
    const texts = await renderSheet([]);
    expect(texts).toContain('Browse models');
  });
});

describe('model picker search (V2 section 10)', () => {
  async function renderTree() {
    let tree: ReactTestRenderer.ReactTestRenderer | undefined;
    await ReactTestRenderer.act(async () => {
      tree = ReactTestRenderer.create(
        <ThemeProvider>
          <ModelPickerSheet
            visible={true}
            models={MODELS}
            downloadedIds={['a', 'b', 'c']}
            onSelect={() => {}}
            onClose={() => {}}
          />
        </ThemeProvider>,
      );
    });
    mountedTrees.push(tree!);
    return tree!;
  }

  function findSearch(tree: ReactTestRenderer.ReactTestRenderer): any {
    let found: any = null;
    (function walk(node: any) {
      if (found || !node || typeof node !== 'object') return;
      if (Array.isArray(node)) {
        node.forEach(walk);
        return;
      }
      if (
        node.props?.accessibilityLabel === 'Search models' &&
        typeof node.props?.onChangeText === 'function'
      ) {
        found = node;
        return;
      }
      walk(node.children);
    })(tree.toJSON());
    return found;
  }

  it('filters by name, and says so when nothing matches', async () => {
    const tree = await renderTree();
    const search = findSearch(tree);
    expect(search).toBeTruthy();

    await ReactTestRenderer.act(async () => {
      search.props.onChangeText('gamma');
    });
    let texts = collectText(tree.toJSON());
    expect(texts).toContain('Gamma On Device');
    expect(texts).not.toContain('Alpha On Device');

    await ReactTestRenderer.act(async () => {
      findSearch(tree).props.onChangeText('zzzz-no-such-model');
    });
    texts = collectText(tree.toJSON());
    // The sentence is split across JSX text children, so join first.
    expect(texts.join(' ')).toContain('No models match “zzzz-no-such-model”');
    expect(texts).not.toContain('Alpha On Device');
  });

  it('groups local models under their section header', async () => {
    const tree = await renderTree();
    const texts = collectText(tree.toJSON());
    expect(texts).toContain('DOWNLOADED');
  });
});
