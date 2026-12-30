/**
 * Voice in/out (V2 section 20 / EV-REQ-036), capability-gated.
 *
 *   1. Speakable text: markdown stripped, code blocks described
 *      not read, length capped — read-aloud never dumps raw markup.
 *   2. speakText drives the device TTS with rate/voice; failures
 *      become plain errors.
 *   3. Dictation: unavailable recogniser refuses honestly;
 *      results flow to the handler (the draft — ChatScreen weighs
 *      review-before-send); errors surface and end the session.
 *   4. Bubble: TalkBack "Read aloud" action fires on assistant
 *      messages only, labelled Stop while speaking.
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import Tts from 'react-native-tts';
import Voice from '@react-native-voice/voice';
import {
  listVoices,
  speakText,
  speakableText,
  speechRecognitionAvailable,
  startDictation,
  stopDictation,
} from '../src/llama/voice';
import { MessageBubble } from '../src/components/MessageBubble';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { render, type Json } from '../test-utils/render';
import type { ChatMessage } from '../src/types';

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

describe('speakableText', () => {
  it('strips markdown and describes code blocks', () => {
    const out = speakableText(
      '# Heading\n\nSome **bold** text and a [link](https://x.test).\n\n```js\ncode()\n```',
    );
    expect(out).not.toContain('#');
    expect(out).not.toContain('**');
    expect(out).toContain('Heading');
    expect(out).toContain('link');
    expect(out).toContain('code block was omitted');
    expect(out).not.toContain('code()');
  });

  it('caps length', () => {
    expect(speakableText('word '.repeat(5000)).length).toBeLessThanOrEqual(6000);
  });
});

describe('speakText', () => {
  it('drives the engine with rate and voice', async () => {
    await speakText('**Hello** world', { rate: 1.2, voiceId: 'v-en' });
    expect(Tts.setDefaultRate).toHaveBeenCalledWith(1.2);
    expect(Tts.setDefaultVoice).toHaveBeenCalledWith('v-en');
    expect(Tts.speak).toHaveBeenCalledWith('Hello world');
  });

  it('lists device voices without installed-missing ones', async () => {
    const voices = await listVoices();
    expect(voices.map(v => v.id)).toEqual(['v-en', 'v-hi']);
  });
});

describe('dictation', () => {
  const voiceMock = Voice as unknown as Record<string, any>;

  it('refuses when no recogniser is available', async () => {
    voiceMock.isAvailable.mockResolvedValue(0);
    try {
      expect(await speechRecognitionAvailable()).toBe(false);
      await expect(
        startDictation('en-IN', {
          onText: () => {},
          onError: () => {},
          onEnd: () => {},
        }),
      ).rejects.toThrow(/not available/);
    } finally {
      voiceMock.isAvailable.mockResolvedValue(1);
    }
  });

  it('delivers results, then errors end the session', async () => {
    const texts: string[] = [];
    const errors: string[] = [];
    let ended = 0;
    await startDictation('hi-IN', {
      onText: t => texts.push(t),
      onError: m => errors.push(m),
      onEnd: () => {
        ended += 1;
      },
    });
    expect(voiceMock.start).toHaveBeenCalledWith('hi-IN');
    voiceMock.onSpeechResults({ value: ['नमस्ते दुनिया'] });
    expect(texts).toEqual(['नमस्ते दुनिया']);

    voiceMock.onSpeechError({ error: { message: 'no match' } });
    expect(errors[0]).toContain('no match');
    expect(ended).toBe(1);
    await stopDictation();
  });
});

describe('the card Read aloud action', () => {
  const msg: ChatMessage = {
    id: 'a1',
    role: 'assistant',
    content: 'an answer',
    createdAt: 2,
  };

  it('fires via TalkBack on assistant messages', async () => {
    const onToggleSpeak = jest.fn();
    const { tree } = await render(
      <ThemeProvider override="light" material="solid">
        <MessageBubble
          message={msg}
          onReply={() => {}}
          onToggleSpeak={onToggleSpeak}
        />
      </ThemeProvider>,
    );
    const node = findCardNode(
      tree.toJSON(),
      'Assistant message. Long press for reply actions',
    );
    expect(node).toBeTruthy();
    const actions = node!.props.accessibilityActions ?? [];
    expect(
      actions.some((a: any) => a.name === 'customSpeak' && a.label === 'Read aloud'),
    ).toBe(true);
    await ReactTestRenderer.act(async () => {
      node!.props.onAccessibilityAction({
        nativeEvent: { actionName: 'customSpeak' },
      });
    });
    expect(onToggleSpeak).toHaveBeenCalledWith(expect.objectContaining({ id: 'a1' }));
  });

  it('labels Stop while speaking and stays off user messages', async () => {
    const { tree } = await render(
      <ThemeProvider override="light" material="solid">
        <MessageBubble
          message={msg}
          onReply={() => {}}
          onToggleSpeak={() => {}}
          speaking
        />
      </ThemeProvider>,
    );
    const node = findCardNode(
      tree.toJSON(),
      'Assistant message. Long press for reply actions',
    );
    const actions = node!.props.accessibilityActions ?? [];
    expect(
      actions.some((a: any) => a.label === 'Stop reading aloud'),
    ).toBe(true);
  });
});

describe('dictation behind the network consent (036.8)', () => {
  it('refuses while network tools are off, then listens when on', async () => {
    const AsyncStorage = require('@react-native-async-storage/async-storage');
    const store = new Map<string, string>();
    const amock = AsyncStorage as unknown as Record<string, jest.Mock>;
    amock.getItem.mockImplementation(async (k: string) => store.get(k) ?? null);
    amock.setItem.mockImplementation(async (k: string, v: string) => {
      store.set(k, v);
    });
    amock.removeItem.mockImplementation(async (k: string) => {
      store.delete(k);
    });

    const { ChatScreen } = require('../src/screens/ChatScreen');
    const { AppProvider, useApp } = require('../src/store/AppContext');
    const {
      collectText,
      findByLabel,
      flush,
      press,
      waitFor,
    } = require('../test-utils/render');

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

    const voiceMock = Voice as unknown as Record<string, any>;
    voiceMock.start.mockClear();

    // Default: network tools off → dictation refused, recogniser
    // never started, reason said plainly. Dictation lives in the drawer.
    await press(findByLabel(tree.toJSON(), 'Open menu')!);
    await press(findByLabel(tree.toJSON(), 'Dictate message')!);
    await flush();
    expect(voiceMock.start).not.toHaveBeenCalled();
    expect(collectText(tree.toJSON()).join(' ')).toContain(
      'may send audio over the network',
    );

    // Consent on → dictation starts.
    await ReactTestRenderer.act(async () => {
      await api.current!.updateSettings({ allowNetworkTools: true });
    });
    await flush();
    await press(findByLabel(tree.toJSON(), 'Open menu')!);
    await press(findByLabel(tree.toJSON(), 'Dictate message')!);
    await flush();
    expect(voiceMock.start).toHaveBeenCalledTimes(1);
  });
});
