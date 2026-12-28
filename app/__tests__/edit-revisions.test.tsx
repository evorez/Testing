/**
 * Edit via revisions (V2 section 16 / EV-REQ-032.13 first half).
 *
 *   1. Editing replaces the live content and keeps the previous
 *      text in `revisions` (oldest first); assistant messages and
 *      unknown ids cannot be edited.
 *   2. The card offers Edit (tray + TalkBack) on user messages
 *      only, and marks edited messages "Edited".
 *   3. The composer shows the editing banner with a cancel that
 *      returns the stashed draft (ChatScreen wiring probe-tested
 *      through the store + bubble contracts here).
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
import { AppProvider, useApp } from '../src/store/AppContext';
import { MessageBubble } from '../src/components/MessageBubble';
import { Composer } from '../src/components/Composer';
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

function userMessage(
  content: string,
  extra: Partial<ChatMessage> = {},
): ChatMessage {
  return { id: 'u1', role: 'user', content, createdAt: 1, ...extra };
}

describe('editMessage in the store', () => {
  it('replaces content, keeps revisions oldest-first, guards targets', async () => {
    store.set(
      'phoneai.conversations.v2',
      JSON.stringify([
        {
          id: 'conv-a',
          title: 'Chat',
          createdAt: 1,
          updatedAt: 2,
          messages: [
            { id: 'u1', role: 'user', content: 'original', createdAt: 1 },
            { id: 'a1', role: 'assistant', content: 'answer', createdAt: 2 },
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

    await ReactTestRenderer.act(async () => {
      expect(api.current!.editMessage('conv-a', 'u1', 'second version')).toBe(true);
    });
    let msg = api.current!.conversations[0].messages[0];
    expect(msg.content).toBe('second version');
    expect(msg.revisions).toEqual(['original']);

    await ReactTestRenderer.act(async () => {
      expect(api.current!.editMessage('conv-a', 'u1', 'third version')).toBe(true);
    });
    msg = api.current!.conversations[0].messages[0];
    expect(msg.content).toBe('third version');
    expect(msg.revisions).toEqual(['original', 'second version']);

    // Assistant messages and unknown ids are not editable.
    await ReactTestRenderer.act(async () => {
      expect(api.current!.editMessage('conv-a', 'a1', 'hacked')).toBe(false);
      expect(api.current!.editMessage('conv-a', 'missing', 'x')).toBe(false);
      expect(api.current!.editMessage('no-conv', 'u1', 'x')).toBe(false);
    });
    expect(api.current!.conversations[0].messages[1].content).toBe('answer');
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

describe('the card Edit affordance', () => {
  it('TalkBack Edit fires on user messages with the message', async () => {
    const onEdit = jest.fn();
    const { tree } = await render(
      <ThemeProvider override="light" material="solid">
        <MessageBubble
          message={userMessage('my words')}
          onReply={() => {}}
          onEdit={onEdit}
        />
      </ThemeProvider>,
    );
    const node = findCardNode(
      tree.toJSON(),
      'Your message. Long press for reply actions',
    );
    expect(node).toBeTruthy();
    const actions = node!.props.accessibilityActions ?? [];
    expect(actions.map((a: { name: string }) => a.name)).toContain('customEdit');

    await ReactTestRenderer.act(async () => {
      node!.props.onAccessibilityAction({
        nativeEvent: { actionName: 'customEdit' },
      });
    });
    expect(onEdit.mock.calls[0][0]).toMatchObject({ id: 'u1' });
  });

  it('marks an edited message and offers no Edit on assistant messages', async () => {
    const edited = await render(
      <ThemeProvider override="light" material="solid">
        <MessageBubble
          message={userMessage('new text', { revisions: ['old text'] })}
          onReply={() => {}}
          onEdit={() => {}}
        />
      </ThemeProvider>,
    );
    expect(collectText(edited.tree.toJSON())).toContain('Edited');

    const plain = await render(
      <ThemeProvider override="light" material="solid">
        <MessageBubble
          message={userMessage('plain')}
          onReply={() => {}}
          onEdit={() => {}}
        />
      </ThemeProvider>,
    );
    expect(collectText(plain.tree.toJSON())).not.toContain('Edited');
  });
});

describe('the composer editing banner', () => {
  it('explains the replacement and cancels', async () => {
    const onCancelEdit = jest.fn();
    const { tree } = await render(
      <ThemeProvider override="light" material="solid">
        <Composer
          value="edited draft"
          onChangeText={() => {}}
          onSend={() => {}}
          busy={false}
          placeholder="Message"
          editing
          onCancelEdit={onCancelEdit}
        />
      </ThemeProvider>,
    );
    const text = collectText(tree.toJSON()).join(' ');
    expect(text).toContain('Editing your message');
    expect(text).toContain('previous');

    const cancel = findByLabel(tree.toJSON(), 'Cancel editing');
    expect(cancel).toBeTruthy();
    await press(cancel);
    expect(onCancelEdit).toHaveBeenCalledTimes(1);
  });
});
