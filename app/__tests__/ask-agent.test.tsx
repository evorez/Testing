/**
 * Ask another agent (V2 section 28 / EV-REQ-044).
 *
 * The side chat holds ONLY the chosen excerpt — the rest of the
 * thread must not travel with it.
 */

import React from 'react';
import { askAgentAboutMessages } from '../src/store/conversations';
import { ChatScreen } from '../src/screens/ChatScreen';
import { AppProvider, useApp } from '../src/store/AppContext';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import {
  collectText,
  findByLabel,
  flush,
  render,
  waitFor,
} from '../test-utils/render';

describe('askAgentAboutMessages', () => {
  it('contains only the excerpt, labelled with its source', () => {
    const conv = askAgentAboutMessages(
      { role: 'assistant', content: 'the answer text', author: 'Assistant' },
      'new1',
      5,
    );
    expect(conv.messages).toHaveLength(1);
    expect(conv.messages[0].content).toContain('the answer text');
    expect(conv.messages[0].content).toContain('Assistant');
    expect(conv.ephemeral).toBeFalsy();
    expect(conv.title).toContain('Ask about:');
  });
});

describe('Ask agent in the chat render', () => {
  it('offers Ask agent on a real message and creates an excerpt-only side chat', async () => {
    const api: { current?: ReturnType<typeof useApp> } = {};
    function Probe() {
      api.current = useApp();
      return null;
    }
    const { tree } = await render(
      <AppProvider>
        <Probe />
        <ThemeProvider>
          <ChatScreen />
        </ThemeProvider>
      </AppProvider>,
    );
    await flush();
    await waitFor(() => api.current?.ready === true);
    const ReactTestRenderer = require('react-test-renderer');
    await ReactTestRenderer.act(async () => {
      const id = api.current!.startConversation();
      api.current!.selectConversation(id);
    });
    await flush();
    await ReactTestRenderer.act(async () => {
      api.current!.appendMessages([
        { id: 'u1', role: 'user', content: 'first question', createdAt: 1 },
        { id: 'a1', role: 'assistant', content: 'first answer', createdAt: 2 },
        { id: 'u2', role: 'user', content: 'second question', createdAt: 3 },
      ]);
    });
    await flush();

    // Long-press is dropped from the host node in tests, so drive
    // the TalkBack custom action the same long-press offers.
    const card = findByLabel(
      tree.toJSON(),
      'Assistant message. Long press for reply actions',
    );
    expect(card).toBeTruthy();
    await ReactTestRenderer.act(async () => {
      expect(typeof card!.props.onAccessibilityAction).toBe('function');
      card!.props.onAccessibilityAction({
        nativeEvent: { actionName: 'customAskAgent' },
      });
    });
    await flush();
    await waitFor(() =>
      api.current!.conversations.some(c => c.title.startsWith('Ask about:')),
    );

    const side = api.current!.conversations.find(c =>
      c.title.startsWith('Ask about:'),
    );
    expect(side).toBeTruthy();
    // Only the excerpt travelled — no other thread content.
    expect(side!.messages).toHaveLength(1);
    const joined = side!.messages.map(m => m.content).join(' ');
    expect(joined).toContain('first answer');
    expect(joined).not.toContain('first question');
    expect(joined).not.toContain('second question');
    // The pivot does not send anything by itself.
    expect(collectText(tree.toJSON()).join(' ')).toContain(
      'New side chat with just this message',
    );
  });
});
