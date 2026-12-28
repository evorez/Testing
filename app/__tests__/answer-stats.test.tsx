/**
 * Per-answer statistics (V2 section 09 / EV-REQ-025.2-.5).
 *
 * The compact tok/s line expands into the honest detail:
 * measured (local) shows the engine's token count and elapsed
 * time; estimated (cloud) is labelled estimated, shows no token
 * count, and says the provider did not report usage on this
 * build. Absent values are named absent — never filled in.
 */

import React from 'react';
import {
  render,
  findByLabel,
  press,
  collectText,
} from '../test-utils/render';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { MessageBubble } from '../src/components/MessageBubble';
import type { ChatMessage } from '../src/types';

function assistant(extra: Partial<ChatMessage>): ChatMessage {
  return {
    id: 'a1',
    role: 'assistant',
    content: 'an answer',
    createdAt: 1,
    modelLabel: 'Qwen3 4B',
    ...extra,
  };
}

function textOf(tree: { toJSON: () => unknown }): string {
  return collectText(tree.toJSON() as never)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}

async function renderBubble(message: ChatMessage) {
  return render(
    <ThemeProvider override="light" material="solid">
      <MessageBubble message={message} />
    </ThemeProvider>,
  );
}

describe('measured local stats', () => {
  it('expands to tokens, time and provenance', async () => {
    const { tree } = await renderBubble(
      assistant({
        tps: 12.3,
        stats: { tokens: 128, seconds: 10.4, source: 'measured' },
      }),
    );
    expect(textOf(tree)).toContain('12.3 tok/s');
    expect(textOf(tree)).not.toContain('Tokens 128');

    await press(findByLabel(tree.toJSON(), 'Answer statistics'));
    const text = textOf(tree);
    expect(text).toContain('Tokens 128');
    expect(text).toContain('Generated in 10.4s');
    expect(text).toContain('Measured on this phone');
  });

  it('names missing token counts instead of inventing them', async () => {
    const { tree } = await renderBubble(
      assistant({ tps: 9.9, stats: { seconds: 2, source: 'measured' } }),
    );
    await press(findByLabel(tree.toJSON(), 'Answer statistics'));
    expect(textOf(tree)).toContain('Tokens not reported by the engine');
  });
});

describe('estimated cloud stats', () => {
  it('is labelled estimated with no token count', async () => {
    const { tree } = await renderBubble(
      assistant({
        tps: 40,
        stats: { seconds: 3.2, source: 'estimated' },
      }),
    );
    expect(textOf(tree)).toContain('40.0 tok/s (est.)');

    await press(findByLabel(tree.toJSON(), 'Answer statistics'));
    const text = textOf(tree);
    expect(text).toContain('Tokens not reported by the provider');
    expect(text).toContain('Estimated from text length');
    expect(text).toContain('Generated in 3.2s');
  });
});

describe('messages without stats', () => {
  it('keep the stopped marker and offer no statistics', async () => {
    const { tree } = await renderBubble(assistant({ stopped: true }));
    expect(textOf(tree)).toContain('Stopped by you');
    const button = findByLabel(tree.toJSON(), 'Answer statistics');
    expect(button?.props.accessibilityState?.disabled).toBe(true);
  });
});
