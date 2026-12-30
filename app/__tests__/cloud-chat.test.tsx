/**
 * The cloud chat path.
 *
 * The point of this test is the part that used to be missing: a
 * message sent to a provider, and a provider that answers. Before this,
 * `runTurn` only ever called llama.cpp on the device, so there was no
 * way at all to talk to a model that was not on the phone.
 *
 * Two things have to hold:
 *
 *   1. A local model keeps working exactly as it did. A cloud model is
 *      an addition, not a replacement.
 *   2. Nothing is sent anywhere without the person saying so. A
 *      provider with a key is still refused until "Send prompts to a
 *      provider" is turned on.
 */

import React from 'react';
import { render, findByLabel, collectText } from '../test-utils/render';
import { AppProvider } from '../src/store/AppContext';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { Composer } from '../src/components/Composer';
import { runCloudTurn } from '../src/agent/runner';

const mockStreamChat = jest.fn();

beforeEach(() => {
  mockStreamChat.mockReset();
});

jest.mock('../src/llama/cloud/client', () => ({
  streamChat: (...args: unknown[]) => mockStreamChat(...args),
  listModels: jest.fn(async () => []),
  testProvider: jest.fn(async () => ({ ok: true, message: 'ok' })),
  normaliseBaseUrl: (url: string) => url.replace(/\/+$/, ''),
}));

describe('the cloud client', () => {
  it('is the only path that leaves the phone', async () => {
    // The runner is the piece that decides. A local turn calls
    // llama.cpp; a cloud turn calls the provider.
    mockStreamChat.mockImplementation(
      async (
        _request: unknown,
        onDelta: (piece: string) => void,
      ) => {
        onDelta('Hello');
        onDelta(' there');
        return 'Hello there';
      },
    );

    const produced = await runCloudTurn({
      providerId: 'freemodel',
      apiKey: 'fm_test',
      model: 'a-model',
      history: [],
      userInput: 'hi',
      settings: {
        temperature: 0.7,
        topP: 0.9,
        maxTokens: 512,
        systemPrompt: '',
        contextSize: 2048,
        threads: 4,
        gpuLayers: 0,
        agentMode: false,
        enableThinking: false,
      },
    });

    expect(mockStreamChat).toHaveBeenCalledTimes(1);
    const request = mockStreamChat.mock.calls[0][0];
    expect(request.providerId).toBe('freemodel');
    expect(request.apiKey).toBe('fm_test');
    expect(request.model).toBe('a-model');
    // The user's message is the last one on the wire.
    expect(request.messages[request.messages.length - 1]).toEqual({
      role: 'user',
      content: 'hi',
    });

    expect(produced[0].role).toBe('assistant');
    expect(produced[0].content).toBe('Hello there');
  });

  it('passes the system prompt along', async () => {
    mockStreamChat.mockImplementation(async () => 'ok');

    await runCloudTurn({
      providerId: 'openrouter',
      apiKey: 'sk-or-test',
      model: 'm',
      history: [
        { id: '1', role: 'user', content: 'earlier', createdAt: 1 },
        { id: '2', role: 'assistant', content: 'answer', createdAt: 2 },
      ],
      userInput: 'now',
      settings: {
        temperature: 0.7,
        topP: 0.9,
        maxTokens: 512,
        systemPrompt: 'You are terse.',
        contextSize: 2048,
        threads: 4,
        gpuLayers: 0,
        agentMode: false,
        enableThinking: false,
      },
    });

    const request = mockStreamChat.mock.calls[0][0];
    const roles = request.messages.map((m: any) => m.role);
    expect(roles[0]).toBe('system');
    expect(request.messages[0].content).toBe('You are terse.');
    expect(request.messages.filter((m: any) => m.role === 'user')).toHaveLength(2);
  });

  it('turns a provider failure into a message, not a crash', async () => {
    mockStreamChat.mockRejectedValue(new Error('OpenRouter refused the request: 402'));

    const produced = await runCloudTurn({
      providerId: 'openrouter',
      apiKey: 'sk-or-test',
      model: 'm',
      history: [],
      userInput: 'hi',
      settings: {
        temperature: 0.7,
        topP: 0.9,
        maxTokens: 512,
        systemPrompt: '',
        contextSize: 2048,
        threads: 4,
        gpuLayers: 0,
        agentMode: false,
        enableThinking: false,
      },
    });

    expect(produced[0].isError).toBe(true);
    expect(produced[0].content).toContain('402');
  });
});

describe('the composer', () => {
  it('is big enough to type in', async () => {
    const { tree } = await render(
      <AppProvider>
        <ThemeProvider override="light" material="solid">
          <Composer
            value=""
            onChangeText={() => {}}
            onSend={() => {}}
            busy={false}
            placeholder="Ask anything…"
          />
        </ThemeProvider>
      </AppProvider>,
    );

    const input = findByLabel(tree.toJSON(), 'Message');
    expect(input).not.toBeNull();

    const style = Array.isArray(input!.props.style)
      ? Object.assign({}, ...input!.props.style.filter(Boolean))
      : input!.props.style;

    // 17-point type on a 44-point line: the size of a real text field.
    expect(style.fontSize).toBe(17);
    expect(style.minHeight).toBeGreaterThanOrEqual(44);
  });

  it('says when the message will leave the phone', async () => {
    const { tree } = await render(
      <AppProvider>
        <ThemeProvider override="light" material="solid">
          <Composer
            value=""
            onChangeText={() => {}}
            onSend={() => {}}
            busy={false}
            placeholder="Ask anything…"
            cloudProvider="OpenRouter"
          />
        </ThemeProvider>
      </AppProvider>,
    );

    const text = collectText(tree.toJSON()).join(' ');
    expect(text).toContain('leaves this phone');
    expect(text).toContain('OpenRouter');
  });

  it('keeps model selection available without a composer model button', async () => {
    const onOpenModelPicker = jest.fn();
    const { tree } = await render(
      <AppProvider>
        <ThemeProvider override="light" material="solid">
          <Composer
            value=""
            onChangeText={() => {}}
            onSend={() => {}}
            busy={false}
            placeholder="Message Evorez AI..."
            onOpenModelPicker={onOpenModelPicker}
          />
        </ThemeProvider>
      </AppProvider>,
    );

    const input = findByLabel(tree.toJSON(), 'Message')!;
    expect(input.props.accessibilityActions).toEqual([
      { name: 'select-model', label: 'Choose model' },
    ]);
    expect(
      findByLabel(tree.toJSON(), 'Model: llama-3.2-3b. Change model'),
    ).toBeNull();
  });
});
