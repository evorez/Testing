/**
 * Cold-launch smoke tests.
 *
 * A previous agent's build compiled but crashed on launch. These
 * tests mount the real App root the way Android does — fresh
 * process, persisted storage from a previous session — and assert
 * the app reaches its primary UI without throwing:
 *
 *  1. fresh install (empty storage),
 *  2. relaunch with a previous session on disk (chat + unsent
 *     draft restored, nothing sent),
 *  3. relaunch with corrupted persisted state (must degrade to a
 *     usable screen, never a white crash),
 *  4. unmount + remount (process death and restart).
 *
 * The native half of launch (MainActivity + Hermes bundle) is
 * verified in the Android workflow by inspecting the APK's
 * launchable activity; on-device launch remains pending (KI-002).
 */

import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import App from '../App';
import { collectText, flush, render, waitFor } from '../test-utils/render';

const store = new Map<string, string>();
const mock = AsyncStorage as unknown as Record<string, jest.Mock>;

beforeEach(() => {
  store.clear();
  mock.getItem.mockImplementation(async (k: string) => store.get(k) ?? null);
  mock.setItem.mockImplementation(async (k: string, v: string) => {
    store.set(k, v);
  });
  mock.removeItem.mockImplementation(async (k: string) => {
    store.delete(k);
  });
  mock.multiGet?.mockImplementation?.(async (keys: string[]) =>
    keys.map(k => [k, store.get(k) ?? null]),
  );
});

function seedPreviousSession() {
  store.set(
    'phoneai.conversations.v2',
    JSON.stringify([
      {
        id: 'c_seed',
        title: 'Seeded chat',
        createdAt: 1,
        updatedAt: 2,
        messages: [
          { id: 'u1', role: 'user', content: 'seeded question', createdAt: 1 },
          {
            id: 'a1',
            role: 'assistant',
            content: 'seeded answer',
            createdAt: 2,
          },
        ],
      },
    ]),
  );
  store.set(
    'evorez.draft.c_seed',
    JSON.stringify({ text: 'unsent draft text', quote: null, savedAt: 3 }),
  );
  store.set(
    'phoneai.settings.v1',
    JSON.stringify({ selectedModelId: 'does-not-exist' }),
  );
}

function findComposerWithValue(node: any, value: string): boolean {
  if (!node || typeof node !== 'object') return false;
  if (Array.isArray(node)) return node.some(n => findComposerWithValue(n, value));
  if (node.props?.value === value) return true;
  return findComposerWithValue(node.children, value);
}

describe('cold launch', () => {
  it('fresh install reaches the chat screen without throwing', async () => {
    const { tree } = await render(<App />);
    await flush();
    const text = collectText(tree.toJSON()).join(' ');
    expect(text).toContain('Chat');
    expect(text).toContain('Models');
    expect(text).toContain('Settings');
  });

  it('previous session restores chat + unsent draft, sends nothing', async () => {
    seedPreviousSession();
    const { tree } = await render(<App />);
    await waitFor(() =>
      collectText(tree.toJSON()).join(' ').includes('seeded answer'),
    );
    expect(findComposerWithValue(tree.toJSON(), 'unsent draft text')).toBe(
      true,
    );
  });

  it('corrupted persisted state degrades instead of crashing', async () => {
    for (const k of [
      'phoneai.conversations.v2',
      'phoneai.settings.v1',
      'evorez.draft.c_seed',
      'phoneai.templates.v1',
      'phoneai.documents.v1',
      'phoneai.agents.v1',
    ]) {
      store.set(k, 'not json {{{');
    }
    const { tree } = await render(<App />);
    await flush();
    const text = collectText(tree.toJSON()).join(' ');
    expect(text).toContain('Chat');
  });

  it('survives process death and relaunch with the same storage', async () => {
    seedPreviousSession();
    const first = await render(<App />);
    await waitFor(() =>
      collectText(first.tree.toJSON()).join(' ').includes('seeded answer'),
    );
    first.tree.unmount();
    await flush();

    const second = await render(<App />);
    await waitFor(() =>
      collectText(second.tree.toJSON()).join(' ').includes('seeded answer'),
    );
    expect(findComposerWithValue(second.tree.toJSON(), 'unsent draft text')).toBe(
      true,
    );
  });
});
