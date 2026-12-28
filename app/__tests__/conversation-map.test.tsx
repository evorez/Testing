/**
 * Conversation map (V2 section 28 / EV-REQ-044): navigate a long
 * chat by content, jump to a message, return via Latest.
 */

import React from 'react';
import { conversationMapEntries } from '../src/store/conversations';
import { ChatScreen } from '../src/screens/ChatScreen';
import { AppProvider, useApp } from '../src/store/AppContext';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import {
  collectText,
  findByLabel,
  flush,
  press,
  render,
  waitFor,
} from '../test-utils/render';

describe('conversationMapEntries', () => {
  it('labels authors and truncates snippets honestly', () => {
    const entries = conversationMapEntries([
      { id: 'u1', role: 'user', content: '  hello there  \nsecond line', createdAt: 1 },
      { id: 'a1', role: 'assistant', content: 'x'.repeat(90), createdAt: 2 },
      { id: 't1', role: 'tool', content: '', toolName: 'web_fetch', createdAt: 3 },
    ]);
    expect(entries[0]).toMatchObject({ author: 'You', label: 'hello there', index: 0 });
    expect(entries[1].label).toHaveLength(71);
    expect(entries[1].label.endsWith('…')).toBe(true);
    expect(entries[2]).toMatchObject({ author: 'web_fetch', label: '(empty message)' });
  });
});

describe('conversation map in the chat render', () => {
  it('opens from the header, lists turns, and jumps with a return path', async () => {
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
    await waitFor(() => api.current?.ready === true);
    const ReactTestRenderer = require('react-test-renderer');
    await ReactTestRenderer.act(async () => {
      const id = api.current!.startConversation();
      api.current!.selectConversation(id);
    });
    await flush();
    await ReactTestRenderer.act(async () => {
      api.current!.appendMessages([
        { id: 'u1', role: 'user', content: 'first distinctive question', createdAt: 1 },
        { id: 'a1', role: 'assistant', content: 'first distinctive answer', createdAt: 2 },
        { id: 'u2', role: 'user', content: 'latest topic here', createdAt: 3 },
      ]);
    });
    await flush();

    const open = findByLabel(tree.toJSON(), 'Conversation map');
    expect(open).toBeTruthy();
    await press(open);
    await flush();
    let text = collectText(tree.toJSON()).join(' ');
    expect(text).toContain('Conversation map');
    expect(text).toContain('first distinctive question');

    const jump = findByLabel(
      tree.toJSON(),
      'Jump to message: first distinctive answer',
    );
    expect(jump).toBeTruthy();
    await press(jump);
    await flush();
    text = collectText(tree.toJSON()).join(' ');
    expect(text).toContain('Jumped to that message');
    expect(text).toContain('Latest');
  });
});
