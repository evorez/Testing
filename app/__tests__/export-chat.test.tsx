/**
 * Chat export (V2 sections 16/27, lite slice).
 *
 *   1. The Markdown transcript is faithful: quotes as attributed
 *      blocks, stopped partials marked, revisions listed, tools
 *      named — never more complete than the chat was.
 *   2. The file lands in documents/exports with a safe name, via
 *      the real fs wrapper over the mocked native module.
 *   3. The drawer offers Export per conversation.
 */

import React from 'react';
import { render, findByLabel, press } from '../test-utils/render';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import {
  conversationToMarkdown,
  type Conversation,
} from '../src/store/conversations';
import { exportConversation, EXPORTS_DIR } from '../src/store/exportChat';
import { Drawer } from '../src/components/Drawer';
import { buildQuote } from '../src/agent/quotes';
import type { ChatMessage } from '../src/types';

const RNFS = require('@dr.pogodin/react-native-fs');

function rich(): Conversation {
  const source: ChatMessage = {
    id: 'a0',
    role: 'assistant',
    content: 'the original claim',
    createdAt: 0,
    modelLabel: 'Qwen3 4B',
  };
  return {
    id: 'c_abcdef123456',
    title: 'My Chat!',
    createdAt: 1,
    updatedAt: 4,
    branchFrom: { conversationId: 'conv-src', messageId: 'a0' },
    messages: [
      {
        id: 'u1',
        role: 'user',
        content: 'edited question',
        createdAt: 1,
        revisions: ['first wording'],
        quote: buildQuote(source),
      },
      {
        id: 'a1',
        role: 'assistant',
        content: 'partial answer',
        createdAt: 2,
        modelLabel: 'Qwen3 4B',
        stopped: true,
      },
      {
        id: 't1',
        role: 'tool',
        content: 'tool output',
        createdAt: 3,
        toolCalls: [{ id: 'tc1', name: 'calculator', args: {} }],
      } as ChatMessage,
    ],
  };
}

describe('conversationToMarkdown', () => {
  it('renders a faithful transcript', () => {
    const md = conversationToMarkdown(rich());
    expect(md).toContain('# My Chat!');
    expect(md).toContain('Branched from another chat');
    expect(md).toContain('## You');
    expect(md).toContain('> Quoted from Qwen3 4B:');
    expect(md).toContain('> the original claim');
    expect(md).toContain('edited question');
    expect(md).toContain('previous version');
    expect(md).toContain('first wording');
    expect(md).toContain('## Qwen3 4B (stopped)');
    expect(md).toContain('partial answer');
    expect(md).toContain('calculator');
  });
});

describe('exportConversation', () => {
  it('writes the transcript under documents/exports with a safe name', async () => {
    const writes: Array<[string, string]> = [];
    RNFS.writeFile.mockImplementation(async (path: string, content: string) => {
      writes.push([path, content]);
    });
    RNFS.mkdir.mockImplementation(async () => {});

    const path = await exportConversation(rich());
    expect(path.startsWith(EXPORTS_DIR)).toBe(true);
    expect(path).toContain('evorez-my-chat-');
    expect(path.endsWith('.md')).toBe(true);
    expect(writes).toHaveLength(1);
    expect(writes[0][1]).toContain('# My Chat!');
    expect(writes[0][1]).not.toContain('sk-');
  });
});

describe('the drawer Export action', () => {
  it('offers Export per conversation with a plain label', async () => {
    const onExportConversation = jest.fn();
    const { tree } = await render(
      <ThemeProvider override="light" material="solid">
        <Drawer
          visible
          conversations={[{ id: 'c9', title: 'Trip plan', updatedAt: 1 }]}
          activeId="c1"
          onSelect={() => {}}
          onClose={() => {}}
          onNewChat={() => {}}
          onExportConversation={onExportConversation}
        />
      </ThemeProvider>,
    );
    const button = findByLabel(tree.toJSON(), 'Export Trip plan');
    expect(button).toBeTruthy();
    await press(button);
    expect(onExportConversation).toHaveBeenCalledWith('c9');
  });
});
