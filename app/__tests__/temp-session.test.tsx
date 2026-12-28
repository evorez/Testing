/**
 * Temporary sessions (V2 section 18 / EV-REQ-034.6).
 *
 * A temporary chat lives in memory only: the persistence layer
 * filters it out of every save, switching away discards it, and
 * branching from it produces a normal saved copy.
 */

import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  saveConversations,
  type Conversation,
} from '../src/store/conversations';
import { ChatScreen } from '../src/screens/ChatScreen';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { AppProvider, useApp } from '../src/store/AppContext';
import {
  collectText,
  flush,
  render,
  waitFor,
} from '../test-utils/render';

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
});

const conv = (over: Partial<Conversation> = {}): Conversation => ({
  id: 'c1',
  title: 'Saved chat',
  createdAt: 1,
  updatedAt: 2,
  messages: [],
  ...over,
});

describe('the persistence filter', () => {
  it('never writes ephemeral conversations', async () => {
    await saveConversations([
      conv({ id: 'tmp_1', ephemeral: true, title: 'Temporary chat' }),
      conv({ id: 'c2' }),
    ]);
    const raw = store.get('phoneai.conversations.v2') ?? '';
    expect(raw).not.toContain('tmp_1');
    expect(raw).not.toContain('Temporary chat');
    expect(raw).toContain('c2');
  });
});

describe('temporary sessions in the provider', () => {
  async function renderProvider() {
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
    await waitFor(() => api.current?.ready === true);
    return { ...rendered, api };
  }

  it('shows the banner, keeps messages in memory only, and discards on switch', async () => {
    const { tree, api } = await renderProvider();
    const ReactTestRenderer = require('react-test-renderer');

    let tempId = '';
    await ReactTestRenderer.act(async () => {
      tempId = api.current!.startTemporaryConversation();
    });
    await flush();
    expect(api.current!.activeConversationId).toBe(tempId);
    expect(collectText(tree.toJSON()).join(' ')).toContain(
      'nothing here is saved',
    );

    await ReactTestRenderer.act(async () => {
      api.current!.appendMessages([
        { id: 'u1', role: 'user', content: 'secret thought', createdAt: 1 },
      ]);
    });
    await flush();
    const during = api.current!.conversations.find(c => c.id === tempId);
    expect(during?.messages).toHaveLength(1);
    expect(during?.ephemeral).toBe(true);
    // Persistence never saw it.
    expect(store.get('phoneai.conversations.v2') ?? '').not.toContain(
      'secret thought',
    );

    // Starting a normal chat discards the temporary session.
    await ReactTestRenderer.act(async () => {
      api.current!.startConversation();
    });
    await flush();
    expect(
      api.current!.conversations.some(c => c.id === tempId),
    ).toBe(false);
    expect(api.current!.activeConversationId).not.toBe(tempId);
  });

  it('branching from a temporary chat saves the copy', async () => {
    const { api } = await renderProvider();
    const ReactTestRenderer = require('react-test-renderer');
    let tempId = '';
    await ReactTestRenderer.act(async () => {
      tempId = api.current!.startTemporaryConversation();
    });
    await flush();
    await ReactTestRenderer.act(async () => {
      api.current!.appendMessages([
        { id: 'u1', role: 'user', content: 'hello', createdAt: 1 },
        { id: 'a1', role: 'assistant', content: 'hi', createdAt: 2 },
      ]);
    });
    await flush();
    let branchId: string | null = null;
    await ReactTestRenderer.act(async () => {
      branchId = api.current!.branchConversation(tempId, 'a1');
    });
    await flush();
    expect(branchId).toBeTruthy();
    const branch = api.current!.conversations.find(c => c.id === branchId);
    expect(branch?.ephemeral).toBeFalsy();
    expect(branch?.messages).toHaveLength(2);
  });
});
