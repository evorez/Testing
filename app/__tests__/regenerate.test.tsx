/**
 * Regenerate (V2 section 16 / EV-REQ-032.13 second half).
 *
 * The last assistant answer can be re-run through the current
 * model: the replacement splices into the same slot and the old
 * text archives into the replacement's revisions. The store splice
 * and the card affordance are tested here; the turn re-run itself
 * reuses the same doSend paths the quote/cloud suites cover.
 * Offered only on the last answer (ChatScreen gating) — replacing
 * mid-thread would orphan everything after it.
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { render, waitFor, type Json } from '../test-utils/render';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { AppProvider, useApp } from '../src/store/AppContext';
import { MessageBubble } from '../src/components/MessageBubble';
import type { ChatMessage } from '../src/types';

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
});

describe('spliceReplaceMessage in the store', () => {
  it('replaces in place and archives the old assistant text', async () => {
    store.set(
      'phoneai.conversations.v2',
      JSON.stringify([
        {
          id: 'conv-a',
          title: 'Chat',
          createdAt: 1,
          updatedAt: 2,
          messages: [
            { id: 'u1', role: 'user', content: 'question', createdAt: 1 },
            {
              id: 'a1',
              role: 'assistant',
              content: 'old answer',
              createdAt: 2,
              revisions: ['earlier answer'],
            },
          ],
        },
      ]),
    );

    const api: { current?: ReturnType<typeof useApp> } = {};
    function Probe() {
      api.current = useApp();
      return null;
    }
    await render(
      <AppProvider>
        <Probe />
      </AppProvider>,
    );
    await waitFor(() => (api.current?.conversations.length ?? 0) > 0);

    const replacement: ChatMessage = {
      id: 'a2',
      role: 'assistant',
      content: 'fresh answer',
      createdAt: 3,
    };
    await ReactTestRenderer.act(async () => {
      expect(
        api.current!.spliceReplaceMessage('conv-a', 'a1', [replacement]),
      ).toBe(true);
    });
    const messages = api.current!.conversations[0].messages;
    expect(messages.map(m => m.id)).toEqual(['u1', 'a2']);
    expect(messages[1].content).toBe('fresh answer');
    expect(messages[1].revisions).toEqual([
      'earlier answer',
      'old answer',
    ]);

    await ReactTestRenderer.act(async () => {
      expect(
        api.current!.spliceReplaceMessage('conv-a', 'missing', [replacement]),
      ).toBe(false);
    });
  });
});

function findCardNode(tree: Json, label: string): Json | null {
  let found: Json | null = null;
  (function walk(current: Json) {
    if (found || !current || typeof current !== 'object') return;
    if (Array.isArray(current)) {
      current.forEach(walk);
      return;
    }
    if (
      current.props?.accessibilityLabel === label &&
      typeof current.props?.onAccessibilityAction === 'function'
    ) {
      found = current;
      return;
    }
    walk(current.children);
  })(tree);
  return found;
}

describe('the card Regenerate affordance', () => {
  it('TalkBack Regenerate fires on assistant messages only', async () => {
    const onRegenerate = jest.fn();
    const { tree } = await render(
      <ThemeProvider override="light" material="solid">
        <MessageBubble
          message={{
            id: 'a1',
            role: 'assistant',
            content: 'an answer',
            createdAt: 2,
          }}
          onReply={() => {}}
          onRegenerate={onRegenerate}
        />
      </ThemeProvider>,
    );
    const node = findCardNode(
      tree.toJSON(),
      'Assistant message. Long press for reply actions',
    );
    expect(node).toBeTruthy();
    await ReactTestRenderer.act(async () => {
      node!.props.onAccessibilityAction({
        nativeEvent: { actionName: 'customRegenerate' },
      });
    });
    expect(onRegenerate.mock.calls[0][0]).toMatchObject({ id: 'a1' });

    const userRender = await render(
      <ThemeProvider override="light" material="solid">
        <MessageBubble
          message={{ id: 'u1', role: 'user', content: 'q', createdAt: 1 }}
          onReply={() => {}}
          onRegenerate={onRegenerate}
        />
      </ThemeProvider>,
    );
    const userNode = findCardNode(
      userRender.tree.toJSON(),
      'Your message. Long press for reply actions',
    );
    const actions = userNode!.props.accessibilityActions ?? [];
    expect(actions.map((a: { name: string }) => a.name)).not.toContain(
      'customRegenerate',
    );
  });
});
