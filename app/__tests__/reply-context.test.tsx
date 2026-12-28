/**
 * Reply context persistence + stopped labelling (V2 sections 04/16).
 *
 *   1. A draft (text + quote) persists per conversation and restores
 *      exactly; an empty draft removes its key.
 *   2. A stopped assistant partial keeps its text, is labelled
 *      "Stopped by you" on the card, and is marked as stopped on the
 *      wire so later turns never read it as finished.
 *   3. Back-to-reply restores a user message's quote + sent text —
 *      and is offered only where that context exists.
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { render, collectText, type Json } from '../test-utils/render';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { MessageBubble } from '../src/components/MessageBubble';
import { buildQuote, buildSendPreview, wireContentFor } from '../src/agent/quotes';
import { loadDraft, saveDraft, draftKey } from '../src/store/drafts';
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

function assistantMessage(
  content: string,
  extra: Partial<ChatMessage> = {},
): ChatMessage {
  return {
    id: 'a1',
    role: 'assistant',
    content,
    createdAt: 2,
    modelLabel: 'Qwen3 4B',
    ...extra,
  };
}

function userMessage(
  content: string,
  extra: Partial<ChatMessage> = {},
): ChatMessage {
  return { id: 'u1', role: 'user', content, createdAt: 1, ...extra };
}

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

describe('per-conversation drafts', () => {
  it('round-trips text and quote under the conversation key', async () => {
    const quote = buildQuote(assistantMessage('quoted words'));
    await saveDraft('conv-1', { text: 'half typed', quote });
    expect(store.has(draftKey('conv-1'))).toBe(true);

    const loaded = await loadDraft('conv-1');
    expect(loaded?.text).toBe('half typed');
    expect(loaded?.quote?.excerpt).toBe('quoted words');
    expect(loaded?.quote?.sourceMessageId).toBe('a1');
  });

  it('keeps conversations separate and clears an emptied draft', async () => {
    await saveDraft('conv-1', { text: 'one', quote: null });
    await saveDraft('conv-2', { text: 'two', quote: null });
    expect((await loadDraft('conv-1'))?.text).toBe('one');
    expect((await loadDraft('conv-2'))?.text).toBe('two');

    await saveDraft('conv-1', { text: '', quote: null });
    expect(await loadDraft('conv-1')).toBeNull();
    expect((await loadDraft('conv-2'))?.text).toBe('two');
  });

  it('tolerates a corrupt stored draft', async () => {
    store.set(draftKey('conv-x'), '{not json');
    expect(await loadDraft('conv-x')).toBeNull();
    store.set(draftKey('conv-x'), JSON.stringify({ nope: 1 }));
    expect(await loadDraft('conv-x')).toBeNull();
  });
});

describe('stopped partials', () => {
  it('marks a stopped assistant message on the wire, stored text untouched', () => {
    const msg = assistantMessage('half an answer', { stopped: true });
    const wire = wireContentFor(msg);
    expect(wire).toContain('half an answer');
    expect(wire).toContain('stopped by the user before finishing');
    expect(msg.content).toBe('half an answer');

    const preview = buildSendPreview({
      providerId: 'openrouter',
      providerName: 'OpenRouter',
      modelId: 'm1',
      modelName: 'M1',
      systemPrompt: '',
      history: [msg],
      userText: 'continue',
    });
    const historyText = preview.parts
      .filter(p => p.kind === 'history')
      .map(p => p.text)
      .join('\n');
    expect(historyText).toContain('stopped by the user before finishing');
  });

  it('labels the card "Stopped by you", combined with speed when present', async () => {
    const { tree } = await render(
      <ThemeProvider override="light" material="solid">
        <MessageBubble
          message={assistantMessage('partial', { stopped: true, tps: 12.34 })}
        />
      </ThemeProvider>,
    );
    const text = collectText(tree.toJSON()).join(' ');
    expect(text).toContain('Stopped by you');
    expect(text).toContain('12.3 tok/s');

    const clean = await render(
      <ThemeProvider override="light" material="solid">
        <MessageBubble message={assistantMessage('done', { tps: 9.876 })} />
      </ThemeProvider>,
    );
    const cleanText = collectText(clean.tree.toJSON()).join(' ');
    expect(cleanText).not.toContain('Stopped by you');
    expect(cleanText).toContain('9.9 tok/s');
  });
});

describe('back to reply context', () => {
  it('the accessibility action restores the earlier reply context', async () => {
    const onBackToReply = jest.fn();
    const msg = userMessage('Why is that?', {
      quote: buildQuote(assistantMessage('the earlier claim')),
    });
    const { tree } = await render(
      <ThemeProvider override="light" material="solid">
        <MessageBubble
          message={msg}
          onReply={() => {}}
          onBackToReply={onBackToReply}
        />
      </ThemeProvider>,
    );

    const node = findCardNode(
      tree.toJSON(),
      'Your message. Long press for reply actions',
    );
    expect(node).toBeTruthy();
    const actions = node!.props.accessibilityActions ?? [];
    expect(actions.map((a: { name: string }) => a.name)).toContain(
      'customBackToReply',
    );

    await ReactTestRenderer.act(async () => {
      node!.props.onAccessibilityAction({
        nativeEvent: { actionName: 'customBackToReply' },
      });
    });
    expect(onBackToReply).toHaveBeenCalledTimes(1);
    expect(onBackToReply.mock.calls[0][0]).toMatchObject({
      id: 'u1',
      content: 'Why is that?',
    });
  });

  it('is not offered on a user message without a quote', async () => {
    const { tree } = await render(
      <ThemeProvider override="light" material="solid">
        <MessageBubble
          message={userMessage('plain message')}
          onReply={() => {}}
          onBackToReply={() => {}}
        />
      </ThemeProvider>,
    );
    const node = findCardNode(
      tree.toJSON(),
      'Your message. Long press for reply actions',
    );
    expect(node).toBeTruthy();
    const actions = node!.props.accessibilityActions ?? [];
    expect(actions.map((a: { name: string }) => a.name)).not.toContain(
      'customBackToReply',
    );
  });
});
