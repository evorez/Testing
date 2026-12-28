/**
 * Chat modes (V2 section 13 / EV-REQ-029.1).
 *
 *   1. Resolution: explicit chatMode wins; legacy agentMode
 *      booleans map to agent/chat so upgrades keep behaviour.
 *   2. The global network gate is absolute — a mode may request
 *      network tools, never widen them.
 *   3. Runner wiring: chat sends no tools and an untouched
 *      system prompt; agent/research offer tools (web only when
 *      allowed) with the mode instruction appended; think
 *      requests the reasoning channel.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  CHAT_MODES,
  isChatMode,
  modeEffect,
  modeLabel,
  nextMode,
  resolveMode,
} from '../src/agent/modes';
import { runTurn } from '../src/agent/runner';
import { loadSettings } from '../src/store/settings';
import { DEFAULT_SETTINGS, type ChatSettings } from '../src/types';

const mock = AsyncStorage as unknown as Record<string, jest.Mock>;

beforeEach(() => {
  mock.getItem.mockImplementation(async () => null);
});

describe('resolveMode', () => {
  it('prefers an explicit chatMode', () => {
    expect(resolveMode({ chatMode: 'study', agentMode: true })).toBe('study');
  });

  it('maps legacy booleans', () => {
    expect(resolveMode({ agentMode: true })).toBe('agent');
    expect(resolveMode({ agentMode: false })).toBe('chat');
    expect(resolveMode({})).toBe('chat');
  });

  it('validates ids strictly and cycles through all seven', () => {
    expect(isChatMode('research')).toBe(true);
    expect(isChatMode('turbo')).toBe(false);
    expect(CHAT_MODES).toHaveLength(7);
    let mode = resolveMode({});
    const seen = new Set<string>();
    for (let i = 0; i < 7; i += 1) {
      seen.add(mode);
      mode = nextMode(mode);
    }
    expect(seen.size).toBe(7);
    expect(nextMode('write')).toBe('chat');
    expect(modeLabel('code')).toBe('Code');
  });
});

describe('modeEffect gates', () => {
  it('never widens the network gate', () => {
    expect(
      modeEffect('research', { allowNetworkTools: false, enableThinking: false })
        .networkTools,
    ).toBe(false);
    expect(
      modeEffect('research', { allowNetworkTools: true, enableThinking: false })
        .networkTools,
    ).toBe(true);
    expect(
      modeEffect('chat', { allowNetworkTools: true, enableThinking: false })
        .tools,
    ).toBe(false);
  });

  it('think forces the reasoning channel; chat honours the toggle', () => {
    expect(
      modeEffect('think', { allowNetworkTools: false, enableThinking: false })
        .thinking,
    ).toBe(true);
    expect(
      modeEffect('chat', { allowNetworkTools: false, enableThinking: true })
        .thinking,
    ).toBe(true);
    expect(
      modeEffect('agent', { allowNetworkTools: false, enableThinking: true })
        .thinking,
    ).toBe(false);
  });
});

describe('settings migration', () => {
  it('resolves legacy agentMode when chatMode is absent or invalid', async () => {
    mock.getItem.mockImplementation(async () =>
      JSON.stringify({ agentMode: true }),
    );
    expect((await loadSettings()).chatMode).toBe('agent');

    mock.getItem.mockImplementation(async () =>
      JSON.stringify({ agentMode: true, chatMode: 'turbo' }),
    );
    expect((await loadSettings()).chatMode).toBe('agent');

    mock.getItem.mockImplementation(async () =>
      JSON.stringify({ agentMode: true, chatMode: 'write' }),
    );
    expect((await loadSettings()).chatMode).toBe('write');
  });
});

function fakeCtx(captured: any[]) {
  return {
    completion: async (params: any) => {
      captured.push(params);
      return { content: 'ok', tokens_predicted: 2 };
    },
  };
}

function settings(overrides: Partial<ChatSettings>): ChatSettings {
  return { ...DEFAULT_SETTINGS, ...overrides };
}

const toolCtx = { sandboxRoot: '/tmp', allowNetwork: false };

describe('runTurn honours the mode', () => {
  it('chat: no tools, untouched system prompt', async () => {
    const captured: any[] = [];
    await runTurn({
      ctx: fakeCtx(captured),
      history: [],
      userInput: 'hi',
      settings: settings({ chatMode: 'chat' }),
      toolCtx,
    });
    expect(captured[0].tools).toBeUndefined();
    expect(captured[0].messages[0].content).toBe(
      DEFAULT_SETTINGS.systemPrompt,
    );
  });

  it('agent (legacy boolean): tools offered, web withheld, suffix appended', async () => {
    const captured: any[] = [];
    await runTurn({
      ctx: fakeCtx(captured),
      history: [],
      userInput: 'add it up',
      settings: settings({ agentMode: true }),
      toolCtx,
    });
    const names = captured[0].tools.map((t: any) => t.function.name);
    expect(names).toContain('calculator');
    expect(names).not.toContain('web_fetch');
    expect(captured[0].messages[0].content).toContain('Use tools when');
  });

  it('research with network on: web_fetch offered plus citation instruction', async () => {
    const captured: any[] = [];
    await runTurn({
      ctx: fakeCtx(captured),
      history: [],
      userInput: 'what does X say?',
      settings: settings({ chatMode: 'research' }),
      toolCtx: { sandboxRoot: '/tmp', allowNetwork: true },
    });
    const names = captured[0].tools.map((t: any) => t.function.name);
    expect(names).toContain('web_fetch');
    expect(captured[0].messages[0].content).toContain('Cite the source URL');
    expect(captured[0].messages[0].content).toContain('Never invent a citation');
  });

  it('think: requests the reasoning channel, offers no tools', async () => {
    const captured: any[] = [];
    await runTurn({
      ctx: fakeCtx(captured),
      history: [],
      userInput: 'hard problem',
      settings: settings({ chatMode: 'think' }),
      toolCtx,
    });
    expect(captured[0].enable_thinking).toBe(true);
    expect(captured[0].tools).toBeUndefined();
  });
});
