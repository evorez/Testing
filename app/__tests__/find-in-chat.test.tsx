/**
 * Find in this chat (V2 sections 16/24).
 *
 * The header's find button opens a bar under the header; typing a
 * query counts matches across the active conversation and
 * Prev/Next walk them (wrapping), reusing the quote-jump
 * scroll+highlight path. No matches is said plainly and stepping
 * is disabled. Closing or switching chats clears the search.
 */

import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ChatScreen } from '../src/screens/ChatScreen';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { AppProvider, useApp } from '../src/store/AppContext';
import {
  collectText,
  findByLabel,
  flush,
  press,
  render,
  waitFor,
} from '../test-utils/render';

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
  store.set(
    'phoneai.conversations.v2',
    JSON.stringify([
      {
        id: 'conv-a',
        title: 'Find me',
        createdAt: 1,
        updatedAt: 5,
        messages: [
          { id: 'u1', role: 'user', content: 'tell me about apples', createdAt: 1 },
          { id: 'a1', role: 'assistant', content: 'Apples are fruit.', createdAt: 2, modelLabel: 'Qwen3 4B' },
          { id: 'u2', role: 'user', content: 'and bananas?', createdAt: 3 },
          { id: 'a2', role: 'assistant', content: 'Bananas too. Apples win.', createdAt: 4, modelLabel: 'Qwen3 4B' },
        ],
      },
    ]),
  );
});

async function renderChat() {
  const api: { current?: ReturnType<typeof useApp> } = {};
  function Probe() {
    api.current = useApp();
    return null;
  }
  const rendered = await render(
    <AppProvider>
      <Probe />
      <ThemeProvider>
        <ChatScreen />
      </ThemeProvider>
    </AppProvider>,
  );
  // Message bubbles do not paint in the test renderer (no layout),
  // but find counts come from the store — wait for that instead.
  await waitFor(
    () =>
      (api.current?.conversations[0]?.messages.length ?? 0) === 4,
  );
  return rendered;
}

function findTypingNode(node: unknown): Record<string, any> | null {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findTypingNode(child);
      if (found) return found;
    }
    return null;
  }
  const props = (node as { props?: Record<string, any> }).props;
  // The header button shares the "Find in this chat" label; the
  // input is the node that also accepts text.
  if (
    props?.accessibilityLabel === 'Find in this chat' &&
    typeof props?.onChangeText === 'function'
  ) {
    return node as Record<string, any>;
  }
  return findTypingNode((node as { children?: unknown }).children);
}

async function typeFind(tree: { toJSON: () => unknown }, text: string) {
  const input = findTypingNode(tree.toJSON());
  expect(input).toBeTruthy();
  input!.props.onChangeText(text);
  await flush();
}

describe('find in this chat', () => {
  it('counts matches and steps between them', async () => {
    const { tree } = await renderChat();

    await press(findByLabel(tree.toJSON(), 'Find in this chat'));
    await typeFind(tree, 'apples');

    let texts = collectText(tree.toJSON()).join(' ');
    expect(texts).toContain('1 of 3');

    await press(findByLabel(tree.toJSON(), 'Next match'));
    texts = collectText(tree.toJSON()).join(' ');
    expect(texts).toContain('2 of 3');

    await press(findByLabel(tree.toJSON(), 'Next match'));
    await press(findByLabel(tree.toJSON(), 'Next match'));
    texts = collectText(tree.toJSON()).join(' ');
    expect(texts).toContain('1 of 3'); // wraps around

    await press(findByLabel(tree.toJSON(), 'Previous match'));
    texts = collectText(tree.toJSON()).join(' ');
    expect(texts).toContain('3 of 3');
  });

  it('says No matches plainly and disables stepping', async () => {
    const { tree } = await renderChat();
    await press(findByLabel(tree.toJSON(), 'Find in this chat'));
    await typeFind(tree, 'zebras');

    const json = tree.toJSON();
    expect(collectText(json).join(' ')).toContain('No matches');
    const next = findByLabel(json, 'Next match');
    expect(next?.props.accessibilityState?.disabled).toBe(true);
  });

  it('closing the bar clears the query', async () => {
    const { tree } = await renderChat();
    await press(findByLabel(tree.toJSON(), 'Find in this chat'));
    await typeFind(tree, 'apples');
    expect(collectText(tree.toJSON()).join(' ')).toContain('1 of 3');

    await press(findByLabel(tree.toJSON(), 'Find in this chat'));
    expect(findByLabel(tree.toJSON(), 'Find in this chat')).toBeTruthy(); // header button remains
    expect(collectText(tree.toJSON()).join(' ')).not.toContain('1 of 3');
    // The find input itself is gone (only the header button carries the label now).
    const labels = collectText(tree.toJSON());
    expect(labels).not.toContain('No matches');
  });
});
