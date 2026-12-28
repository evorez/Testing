/**
 * Research citations (V2 section 14 / EV-REQ-030.4-.5).
 *
 *   1. web_fetch refuses private/loopback hosts before any
 *      network call (hostname-level guard; DNS rebinding is
 *      documented as unsolved, not hidden).
 *   2. The runner records the fetched URL on the tool message;
 *      the card shows a Source chip that opens the page, marks
 *      failed fetches unavailable, and offers Reply so follow-ups
 *      can quote the source itself.
 *   3. Exports carry the source line.
 */

import React from 'react';
import { Linking } from 'react-native';
import { isPrivateHost, runTool } from '../src/agent/tools';
import { runTurn } from '../src/agent/runner';
import { authorLabelFor } from '../src/agent/quotes';
import { conversationToMarkdown } from '../src/store/conversations';
import { MessageBubble } from '../src/components/MessageBubble';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import {
  collectText,
  findByLabel,
  flush,
  press,
  render,
} from '../test-utils/render';
import { DEFAULT_SETTINGS, type ChatMessage } from '../src/types';

const NET_CTX = { sandboxRoot: '/tmp', allowNetwork: true };

describe('private-host guard', () => {
  it('blocks loopback, LAN and link-local targets', async () => {
    for (const url of [
      'http://localhost/admin',
      'http://127.0.0.1:8080/',
      'http://192.168.1.1/router',
      'http://10.0.0.5/internal',
      'http://172.16.0.9/',
      'http://169.254.169.254/latest/meta-data/',
      'http://[::1]/',
    ]) {
      expect(isPrivateHost(url)).toBe(true);
      const out = await runTool('web_fetch', { url }, NET_CTX);
      expect(out).toContain('private or local addresses are not fetched');
    }
  });

  it('allows public hosts, including names starting with fc/fd', async () => {
    expect(isPrivateHost('https://example.com/page')).toBe(false);
    expect(isPrivateHost('https://fc-barcelona.example/news')).toBe(false);
    expect(isPrivateHost('https://172.32.0.1/')).toBe(false);
  });
});

function toolMessage(extra: Partial<ChatMessage> = {}): ChatMessage {
  return {
    id: 't1',
    role: 'tool',
    content: 'Fetched page text.',
    createdAt: 2,
    toolName: 'web_fetch',
    toolSourceUrl: 'https://example.com/article',
    ...extra,
  };
}

describe('the tool card source chip', () => {
  it('opens the source URL and offers reply about it', async () => {
    const openURL = jest.fn(async () => true);
    (Linking as any).openURL = openURL;
    const onReply = jest.fn();

    const { tree } = await render(
      <ThemeProvider override="light" material="solid">
        <MessageBubble message={toolMessage()} onReply={onReply} />
      </ThemeProvider>,
    );

    await press(
      findByLabel(tree.toJSON(), 'Open source: https://example.com/article'),
    );
    expect(openURL).toHaveBeenCalledWith('https://example.com/article');

    await press(findByLabel(tree.toJSON(), 'Reply about this tool result'));
    expect(onReply).toHaveBeenCalledWith(
      expect.objectContaining({ id: 't1' }),
      undefined,
    );
  });

  it('marks failed sources unavailable and says when opening fails', async () => {
    (Linking as any).openURL = jest.fn(async () => {
      throw new Error('no browser');
    });
    const { tree } = await render(
      <ThemeProvider override="light" material="solid">
        <MessageBubble message={toolMessage({ isError: true })} />
      </ThemeProvider>,
    );
    const chip = findByLabel(
      tree.toJSON(),
      'Source unavailable: https://example.com/article',
    );
    expect(chip?.props.accessibilityState?.disabled).toBe(true);
    expect(collectText(tree.toJSON()).join(' ')).toContain('failed');
  });

  it('reports an open failure instead of staying silent', async () => {
    (Linking as any).openURL = jest.fn(async () => {
      throw new Error('no browser');
    });
    const { tree } = await render(
      <ThemeProvider override="light" material="solid">
        <MessageBubble message={toolMessage()} />
      </ThemeProvider>,
    );
    await press(
      findByLabel(tree.toJSON(), 'Open source: https://example.com/article'),
    );
    await flush();
    expect(collectText(tree.toJSON()).join(' ')).toContain(
      'Could not open this link.',
    );
  });
});

describe('runner + quote + export plumbing', () => {
  it('records the fetched URL and labels tool quotes by tool', async () => {
    let step = 0;
    const ctx = {
      completion: async () => {
        step += 1;
        if (step === 1) {
          return {
            content: '',
            tool_calls: [
              {
                id: 'tc1',
                function: {
                  name: 'web_fetch',
                  arguments: '{"url":"https://example.com/a"}',
                },
              },
            ],
            tokens_predicted: 3,
          };
        }
        return { content: 'based on the source', tokens_predicted: 4 };
      },
    };

    const produced = await runTurn({
      ctx,
      history: [],
      userInput: 'research this',
      settings: { ...DEFAULT_SETTINGS, chatMode: 'research' },
      toolCtx: NET_CTX,
    });

    const tool = produced.find(m => m.role === 'tool');
    expect(tool?.toolSourceUrl).toBe('https://example.com/a');
    expect(authorLabelFor(tool!)).toBe('web_fetch');

    const md = conversationToMarkdown({
      id: 'c1',
      title: 'Research',
      createdAt: 1,
      updatedAt: 2,
      messages: produced,
    });
    expect(md).toContain('_Source: https://example.com/a_');
  });
});
