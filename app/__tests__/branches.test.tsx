/**
 * Branches (V2 section 16 / EV-REQ-032.10-11 first slice).
 *
 *   1. branchMessages clones the prefix up to the branch point —
 *      copies, not references — and stamps provenance.
 *   2. Through the real AppProvider: branching switches to the new
 *      conversation and leaves the original untouched; an unknown
 *      message id branches nothing.
 *   3. The card tray / TalkBack expose "Branch from here"; the
 *      drawer tags branch conversations.
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  render,
  collectText,
  waitFor,
  type Json,
} from '../test-utils/render';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { AppProvider, useApp } from '../src/store/AppContext';
import { branchMessages, type Conversation } from '../src/store/conversations';
import { MessageBubble } from '../src/components/MessageBubble';
import { Drawer } from '../src/components/Drawer';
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

function source(): Conversation {
  return {
    id: 'conv-a',
    title: 'Original chat',
    createdAt: 1,
    updatedAt: 3,
    messages: [
      { id: 'm1', role: 'user', content: 'first question', createdAt: 1 },
      { id: 'm2', role: 'assistant', content: 'first answer', createdAt: 2 },
      { id: 'm3', role: 'user', content: 'second question', createdAt: 3 },
    ],
  };
}

describe('branchMessages', () => {
  it('clones up to and including the branch point, as copies', () => {
    const src = { ...source(), projectId: 'project-a' };
    const branched = branchMessages(src, 'm2', 'conv-b', 99);
    expect(branched).not.toBeNull();
    expect(branched!.messages.map(m => m.id)).toEqual(['m1', 'm2']);
    expect(branched!.branchFrom).toEqual({
      conversationId: 'conv-a',
      messageId: 'm2',
    });
    expect(branched!.projectId).toBe('project-a');
    // Copies: editing the branch cannot rewrite the original.
    branched!.messages[0].content = 'edited in branch';
    expect(src.messages[0].content).toBe('first question');
    expect(src.messages).toHaveLength(3);
  });

  it('returns null for a message that is not in the source', () => {
    expect(branchMessages(source(), 'nope', 'conv-b', 99)).toBeNull();
  });
});

describe('branching through the app store', () => {
  it('switches to the branch and leaves the original untouched', async () => {
    store.set(
      'phoneai.conversations.v2',
      JSON.stringify([source()]),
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

    let newId: string | null = null;
    await ReactTestRenderer.act(async () => {
      newId = api.current!.branchConversation('conv-a', 'm2');
    });
    expect(newId).toBeTruthy();

    await waitFor(
      () => api.current!.activeConversationId === newId,
    );
    const all = api.current!.conversations;
    const original = all.find(c => c.id === 'conv-a')!;
    const branch = all.find(c => c.id === newId)!;
    expect(original.messages).toHaveLength(3);
    expect(branch.messages.map(m => m.id)).toEqual(['m1', 'm2']);
    expect(branch.branchFrom?.messageId).toBe('m2');

    // Unknown message: nothing branches, active stays.
    await ReactTestRenderer.act(async () => {
      expect(api.current!.branchConversation('conv-a', 'missing')).toBeNull();
    });
    expect(api.current!.activeConversationId).toBe(newId);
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

describe('branch affordances', () => {
  it('the accessibility action branches from this message', async () => {
    const onBranch = jest.fn();
    const msg: ChatMessage = {
      id: 'a1',
      role: 'assistant',
      content: 'an answer',
      createdAt: 2,
    };
    const { tree } = await render(
      <ThemeProvider override="light" material="solid">
        <MessageBubble message={msg} onReply={() => {}} onBranch={onBranch} />
      </ThemeProvider>,
    );
    const node = findCardNode(
      tree.toJSON(),
      'Assistant message. Long press for reply actions',
    );
    expect(node).toBeTruthy();
    await ReactTestRenderer.act(async () => {
      node!.props.onAccessibilityAction({
        nativeEvent: { actionName: 'customBranch' },
      });
    });
    expect(onBranch).toHaveBeenCalledTimes(1);
    expect(onBranch.mock.calls[0][0]).toMatchObject({ id: 'a1' });
  });

  it('the drawer tags branch conversations', async () => {
    const { tree } = await render(
      <ThemeProvider override="light" material="solid">
        <Drawer
          visible
          conversations={[
            { id: 'c1', title: 'Plain chat', updatedAt: 1 },
            { id: 'c2', title: 'Branched chat', updatedAt: 2, branch: true },
          ]}
          activeId="c1"
          onSelect={() => {}}
          onClose={() => {}}
          onNewChat={() => {}}
        />
      </ThemeProvider>,
    );
    await waitFor(() =>
      collectText(tree.toJSON()).includes('Branched chat'),
    );
    const text = collectText(tree.toJSON());
    expect(text).toContain('branch');
    expect(text).toContain('Branched chat');
  });
});
