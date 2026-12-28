/**
 * Favourites (V2 section 06 / EV-REQ-022.1, 026.2).
 *
 *   1. The setting loads defensively: a corrupt stored value becomes
 *      an empty list, a good one round-trips.
 *   2. The heart on a hub card toggles the favourite, persists it,
 *      flips its label, and the Favorites section appears.
 *   3. The chat picker shows favourites in their own first section,
 *      once.
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  render,
  collectText,
  findByLabel,
  press,
  waitFor,
  type Json,
} from '../test-utils/render';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { AppProvider } from '../src/store/AppContext';
import { ModelsScreen } from '../src/screens/ModelsScreen';
import { ModelPickerSheet } from '../src/components/ModelPickerSheet';
import { loadSettings } from '../src/store/settings';
import type { ModelEntry } from '../src/types';

const store = new Map<string, string>();

beforeEach(() => {
  store.clear();
  const mock = AsyncStorage as unknown as Record<string, jest.Mock>;
  mock.getItem.mockImplementation(async (k: string) => store.get(k) ?? null);
  mock.setItem.mockImplementation(async (k: string, v: string) => {
    store.set(k, v);
  });
  mock.removeItem.mockImplementation(async (k: string) => {
    store.delete(k);
  });
  (global.fetch as jest.Mock).mockClear();
});

function allLabels(node: Json): string[] {
  if (!node || typeof node !== 'object') return [];
  if (Array.isArray(node)) return node.flatMap(allLabels);
  const own = node.props?.accessibilityLabel;
  return [
    ...(typeof own === 'string' ? [own] : []),
    ...allLabels(node.children),
  ];
}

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

describe('favourite persistence', () => {
  it('loads a stored list and tolerates a corrupt one', async () => {
    store.set(
      'phoneai.settings.v1',
      JSON.stringify({ favoriteModelIds: ['a', 7, 'b'] }),
    );
    expect((await loadSettings()).favoriteModelIds).toEqual(['a', 'b']);

    store.set(
      'phoneai.settings.v1',
      JSON.stringify({ favoriteModelIds: 'not-a-list' }),
    );
    expect((await loadSettings()).favoriteModelIds).toEqual([]);

    store.set('phoneai.settings.v1', JSON.stringify({}));
    expect((await loadSettings()).favoriteModelIds).toEqual([]);
  });
});

describe('the hub heart', () => {
  it('toggles a favourite, persists it, and opens the Favorites section', async () => {
    const { tree } = await render(
      <AppProvider>
        <ThemeProvider>
          <ModelsScreen />
        </ThemeProvider>
      </AppProvider>,
    );

    await waitFor(() =>
      allLabels(tree.toJSON()).some(l => l.endsWith('to favorites')),
    );
    const addLabel = allLabels(tree.toJSON()).find(l =>
      l.endsWith('to favorites'),
    )!;
    const name = addLabel.replace(/^Add /, '').replace(/ to favorites$/, '');

    const button = findByLabel(tree.toJSON(), addLabel);
    expect(button).toBeTruthy();
    await press(button);

    await waitFor(() =>
      allLabels(tree.toJSON()).some(l =>
        l.startsWith(`Remove ${name} from favorites`),
      ),
    );
    expect(
      allLabels(tree.toJSON()).some(l => l === `Add ${name} to favorites`),
    ).toBe(false);

    // Persisted through the real settings path.
    const saved = JSON.parse(store.get('phoneai.settings.v1') ?? '{}');
    expect(Array.isArray(saved.favoriteModelIds)).toBe(true);
    expect(saved.favoriteModelIds.length).toBe(1);

    // And the section is there now.
    await waitFor(() =>
      collectText(tree.toJSON()).includes('Favorites'),
    );
  });
});

describe('favourites in the chat picker', () => {
  it('shows them once, under Favorites, first', async () => {
    let tree: ReactTestRenderer.ReactTestRenderer | undefined;
    await ReactTestRenderer.act(async () => {
      tree = ReactTestRenderer.create(
        <ThemeProvider>
          <ModelPickerSheet
            visible
            models={[model('a', 'Alpha'), model('b', 'Beta')]}
            downloadedIds={['a', 'b']}
            favoriteIds={['b']}
            onSelect={() => {}}
            onClose={() => {}}
          />
        </ThemeProvider>,
      );
    });
    const text = collectText(tree!.toJSON()).join(' ');
    expect(text).toContain('Favorites');
    expect(text.split('Beta').length - 1).toBe(1);
    expect(text.indexOf('Favorites')).toBeLessThan(text.indexOf('Beta'));
  });
});
