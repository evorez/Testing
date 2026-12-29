/**
 * Persistent download queue (V2 section 07).
 *
 *   1. A download cut off by process death comes back as
 *      "interrupted" — never silently restarted, never forgotten,
 *      and never falsely labelled resumable (this stack cannot
 *      append-resume; retry starts clean).
 *   2. Finished records are not kept; corrupt storage loads empty.
 *   3. The hub shows the Downloads section with Retry/Dismiss.
 */

import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { render, collectText, findByLabel, waitFor } from '../test-utils/render';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { AppProvider } from '../src/store/AppContext';
import { ModelsScreen } from '../src/screens/ModelsScreen';
import {
  loadQueue,
  recoverQueue,
  saveQueue,
  type QueueRecord,
} from '../src/store/downloadQueue';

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

function record(state: QueueRecord['state']): QueueRecord {
  return {
    key: 'owner/repo::model.gguf',
    state,
    model: {
      id: 'owner/repo@model.gguf',
      name: 'Half Downloaded Model',
      repo: 'owner/repo',
      file: 'model.gguf',
      sizeBytes: 1000,
    },
    received: 400,
    total: 1000,
    updatedAt: 1,
  };
}

describe('queue recovery', () => {
  it('turns a leftover active record into interrupted, touching nothing else', () => {
    const recovered = recoverQueue([
      record('active'),
      record('failed'),
      record('cancelled'),
    ]);
    expect(recovered.map(r => r.state)).toEqual([
      'interrupted',
      'failed',
      'cancelled',
    ]);
  });

  it('does not keep finished downloads', async () => {
    await saveQueue([record('done'), record('failed')]);
    const kept = JSON.parse(
      store.get('phoneai.downloadQueue.v1') ?? '[]',
    ) as QueueRecord[];
    expect(kept.map(r => r.state)).toEqual(['failed']);

    await saveQueue([record('done')]);
    expect(store.has('phoneai.downloadQueue.v1')).toBe(false);
  });

  it('retains response validators for a conditional retry', async () => {
    const interrupted = {
      ...record('paused'),
      validator: { etag: '"version-1"', lastModified: 'yesterday' },
    };
    await saveQueue([interrupted]);

    const [loaded] = await loadQueue();
    expect(loaded.state).toBe('interrupted');
    expect(loaded.validator).toEqual(interrupted.validator);
  });

  it('clears a persisted validator when the retry reports undefined', async () => {
    await saveQueue([
      {
        ...record('failed'),
        validator: { etag: '"version-1"', lastModified: 'yesterday' },
      },
    ]);
    await saveQueue([{ ...record('failed'), validator: undefined }]);

    const persisted = JSON.parse(
      store.get('phoneai.downloadQueue.v1') ?? '[]',
    ) as QueueRecord[];
    expect(persisted[0]).not.toHaveProperty('validator');
    expect((await loadQueue())[0].validator).toBeUndefined();
  });

  it('loads corrupt storage as an empty queue', async () => {
    store.set('phoneai.downloadQueue.v1', '{broken');
    expect(await loadQueue()).toEqual([]);
    store.set('phoneai.downloadQueue.v1', JSON.stringify({ nope: true }));
    expect(await loadQueue()).toEqual([]);
  });
});

describe('the Downloads section', () => {
  it('shows an interrupted download with a Retry, from storage alone', async () => {
    store.set(
      'phoneai.downloadQueue.v1',
      JSON.stringify([record('active')]),
    );

    const { tree } = await render(
      <AppProvider>
        <ThemeProvider>
          <ModelsScreen />
        </ThemeProvider>
      </AppProvider>,
    );

    await waitFor(() => collectText(tree.toJSON()).includes('Downloads'));
    const text = collectText(tree.toJSON()).join(' ');
    expect(text).toContain('Half Downloaded Model');
    expect(text).toContain(
      'Interrupted — the app closed before it finished',
    );
    expect(
      findByLabel(tree.toJSON(), 'Retry download of Half Downloaded Model'),
    ).toBeTruthy();
    expect(
      findByLabel(tree.toJSON(), 'Dismiss Half Downloaded Model download'),
    ).toBeTruthy();
  });
});
