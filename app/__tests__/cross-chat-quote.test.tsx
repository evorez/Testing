/**
 * Cross-chat quotes (V2 section 16 / EV-REQ-032.10).
 *
 *   1. A quote copied from another conversation keeps its snapshot
 *      excerpt (assembled into the prompt exactly once, like any
 *      quote) and records where it came from.
 *   2. Jumping to it from here honestly explains the origin instead
 *      of pretending the source is merely missing.
 *   3. The drawer offers "Quote from <chat>" per conversation; the
 *      sent quote inset reports its provenance on tap.
 */

import React from 'react';
import { render, findByLabel, press, collectText } from '../test-utils/render';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { buildQuote, formatUserContent, quoteJumpNotice } from '../src/agent/quotes';
import { MessageBubble } from '../src/components/MessageBubble';
import { Drawer } from '../src/components/Drawer';
import type { ChatMessage } from '../src/types';

function assistantMessage(content: string): ChatMessage {
  return {
    id: 'a1',
    role: 'assistant',
    content,
    createdAt: 2,
    modelLabel: 'Qwen3 4B',
  };
}

describe('cross-chat quote data', () => {
  it('keeps the snapshot excerpt and provenance', () => {
    const quote = {
      ...buildQuote(assistantMessage('words from another chat')),
      sourceConversationId: 'conv-other',
    };
    const wire = formatUserContent('What about this?', quote);
    expect(wire.split('words from another chat')).toHaveLength(2);
    expect(wire).toContain('Quoted from Qwen3 4B.');
    expect(quote.sourceConversationId).toBe('conv-other');
  });

  it('explains cross-chat origin, and missing same-chat sources plainly', () => {
    const cross = {
      ...buildQuote(assistantMessage('from elsewhere')),
      sourceConversationId: 'conv-other',
    };
    const notice = quoteJumpNotice(cross, 'conv-current');
    expect(notice).toContain('came from another chat');
    expect(notice).toContain('from elsewhere');
    expect(notice).toContain('stays in its own chat');

    const sameChat = buildQuote(assistantMessage('gone'));
    expect(quoteJumpNotice(sameChat, 'conv-current')).toBe(
      'That original message is no longer in this chat.',
    );
    // Same conversation id on the quote: not cross-chat.
    expect(
      quoteJumpNotice(
        { ...sameChat, sourceConversationId: 'conv-current' },
        'conv-current',
      ),
    ).toBe('That original message is no longer in this chat.');
  });
});

describe('the sent cross-chat quote inset', () => {
  it('reports provenance (id + conversation) on tap', async () => {
    const onJumpToQuote = jest.fn();
    const quote = {
      ...buildQuote(assistantMessage('quoted across chats')),
      sourceConversationId: 'conv-other',
    };
    const { tree } = await render(
      <ThemeProvider override="light" material="solid">
        <MessageBubble
          message={{
            id: 'u9',
            role: 'user',
            content: 'Replying here.',
            createdAt: 9,
            quote,
          }}
          onJumpToQuote={onJumpToQuote}
        />
      </ThemeProvider>,
    );
    expect(collectText(tree.toJSON()).join(' ')).toContain(
      'quoted across chats',
    );
    const inset = findByLabel(
      tree.toJSON(),
      'Quoted Qwen3 4B. Go to original message',
    );
    expect(inset).toBeTruthy();
    await press(inset);
    expect(onJumpToQuote.mock.calls[0][0]).toMatchObject({
      sourceMessageId: 'a1',
      sourceConversationId: 'conv-other',
    });
  });
});

describe('the drawer affordance', () => {
  it('offers Quote from <chat> per conversation', async () => {
    const onQuoteFromConversation = jest.fn();
    const { tree } = await render(
      <ThemeProvider override="light" material="solid">
        <Drawer
          visible
          conversations={[{ id: 'c9', title: 'Other chat', updatedAt: 1 }]}
          activeId="c1"
          onSelect={() => {}}
          onClose={() => {}}
          onNewChat={() => {}}
          onQuoteFromConversation={onQuoteFromConversation}
        />
      </ThemeProvider>,
    );
    const button = findByLabel(tree.toJSON(), 'Quote from Other chat');
    expect(button).toBeTruthy();
    await press(button);
    expect(onQuoteFromConversation).toHaveBeenCalledWith('c9');
  });
});
