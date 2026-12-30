/**
 * Custom agents (V2 section 15 / EV-REQ-031).
 *
 *   1. Six editable builtins ship; duplicate makes an editable
 *      copy; builtins can be deleted and restored; nameless edits
 *      refused; temperature clamped.
 *   2. applyAgent joins persona+instructions to the system
 *      prompt and overrides temperature only when set — and the
 *      runner really sends it (fake completion captures wire).
 *   3. Context: selecting persists; deleting the active agent
 *      falls back to none.
 *   4. Settings lists agents, selects, edits and duplicates.
 */

import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  BUILTIN_AGENTS,
  applyAgent,
  cleanAgentName,
  duplicateAgent,
  removeAgent,
  restoreBuiltinAgents,
  updateAgent,
} from '../src/store/agents';
import { runTurn } from '../src/agent/runner';
import { SettingsScreen } from '../src/screens/SettingsScreen';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { AppProvider, useApp } from '../src/store/AppContext';
import {
  collectText,
  findByLabel,
  flush,
  press,
  render,
  waitFor,
} from '../test-utils/render';
import { DEFAULT_SETTINGS } from '../src/types';

const mock = AsyncStorage as unknown as Record<string, jest.Mock>;
const store = new Map<string, string>();

beforeEach(() => {
  store.clear();
  mock.getItem.mockImplementation(async (k: string) => store.get(k) ?? null);
  mock.setItem.mockImplementation(async (k: string, v: string) => {
    store.set(k, v);
  });
  mock.removeItem.mockImplementation(async (k: string) => {
    store.delete(k);
  });
});

describe('the builtin presets', () => {
  it('ships the six named agents, all editable', () => {
    expect(BUILTIN_AGENTS.map(a => a.name)).toEqual([
      'Niko',
      'Forge',
      'Atlas',
      'Nova',
      'Scholar',
      'Cipher',
    ]);
    expect(BUILTIN_AGENTS.every(a => a.builtin)).toBe(true);
  });

  it('duplicates into an editable, deletable copy', () => {
    const list = duplicateAgent(BUILTIN_AGENTS, 'builtin-forge', 'agent-x');
    const copy = list.find(a => a.id === 'agent-x');
    expect(copy?.name).toContain('Forge');
    expect(copy?.builtin).toBe(false);
    expect(removeAgent(list, 'agent-x').some(a => a.id === 'agent-x')).toBe(
      false,
    );
  });

  it('protects builtins by default, while Settings can delete and restore them', () => {
    expect(removeAgent(BUILTIN_AGENTS, 'builtin-niko')).toHaveLength(6);
    const removed = removeAgent(BUILTIN_AGENTS, 'builtin-niko', {
      allowBuiltin: true,
    });
    expect(removed).toHaveLength(5);
    expect(restoreBuiltinAgents(removed)).toHaveLength(6);
    const renamed = updateAgent(BUILTIN_AGENTS, 'builtin-niko', { name: '  ' });
    expect(renamed.find(a => a.id === 'builtin-niko')?.name).toBe('Niko');
    const heated = updateAgent(BUILTIN_AGENTS, 'builtin-niko', {
      temperature: 99,
    });
    expect(heated.find(a => a.id === 'builtin-niko')?.temperature).toBe(2);
    expect(cleanAgentName('  A   B  ')).toBe('A B');
  });
});

describe('applyAgent', () => {
  it('joins persona and instructions; temperature only when set', () => {
    const base = { ...DEFAULT_SETTINGS, temperature: 0.7 };
    const forge = BUILTIN_AGENTS.find(a => a.id === 'builtin-forge')!;
    const applied = applyAgent(base, forge);
    expect(applied.systemPrompt).toContain('Persona: Precise');
    expect(applied.systemPrompt).toContain('Focus on working code');
    expect(applied.temperature).toBe(0.2);

    const niko = BUILTIN_AGENTS.find(a => a.id === 'builtin-niko')!;
    expect(applyAgent(base, niko).temperature).toBe(0.7);
    expect(applyAgent(base, null)).toBe(base);
  });

  it('the runner sends the augmented prompt and temperature', async () => {
    const captured: any[] = [];
    const forge = BUILTIN_AGENTS.find(a => a.id === 'builtin-forge')!;
    await runTurn({
      ctx: {
        completion: async (params: any) => {
          captured.push(params);
          return { content: 'ok', tokens_predicted: 1 };
        },
      },
      history: [],
      userInput: 'write a loop',
      settings: applyAgent({ ...DEFAULT_SETTINGS }, forge),
      toolCtx: { sandboxRoot: '/tmp', allowNetwork: false },
    });
    expect(captured[0].messages[0].content).toContain('Focus on working code');
    expect(captured[0].temperature).toBe(0.2);
  });
});

describe('context behaviour', () => {
  it('deleting the active agent falls back to none', async () => {
    const api: { current?: ReturnType<typeof useApp> } = {};
    function Probe() {
      api.current = useApp();
      return null;
    }
    await render(
      <AppProvider>
        <Probe />
      </AppProvider>,
    );
    await waitFor(() => (api.current?.agents.length ?? 0) === 6);

    const ReactTestRenderer = require('react-test-renderer');
    await ReactTestRenderer.act(async () => {
      api.current!.duplicateAgentAction('builtin-niko');
    });
    await flush();
    const copy = api.current!.agents.find(a => !a.builtin);
    expect(copy).toBeTruthy();

    await ReactTestRenderer.act(async () => {
      api.current!.updateSettings({ activeAgentId: copy!.id });
    });
    await flush();
    expect(api.current!.activeAgent?.id).toBe(copy!.id);

    await ReactTestRenderer.act(async () => {
      api.current!.deleteAgentAction(copy!.id);
    });
    await flush();
    expect(api.current!.activeAgent).toBeNull();
    expect(api.current!.settings.activeAgentId).toBeNull();
  });
});

describe('built-in deletion from Settings', () => {
  it('removes a preset and restores it without duplicating the others', async () => {
    const api: { current?: ReturnType<typeof useApp> } = {};
    function Probe() {
      api.current = useApp();
      return null;
    }
    const ReactTestRenderer = require('react-test-renderer');
    await render(
      <AppProvider>
        <Probe />
      </AppProvider>,
    );
    await waitFor(() => (api.current?.agents.length ?? 0) === 6);

    await ReactTestRenderer.act(async () => {
      api.current!.deleteAgentAction('builtin-niko');
    });
    await flush();
    expect(api.current!.agents).toHaveLength(5);
    expect(api.current!.agents.some(a => a.id === 'builtin-niko')).toBe(false);

    await ReactTestRenderer.act(async () => {
      api.current!.restoreBuiltinAgentsAction();
    });
    await flush();
    expect(api.current!.agents).toHaveLength(6);
    expect(
      api.current!.agents.filter(a => a.id === 'builtin-niko'),
    ).toHaveLength(1);
  });
});

describe('the Settings agents UI', () => {
  it('lists presets, selects one, edits and duplicates', async () => {
    const api: { current?: ReturnType<typeof useApp> } = {};
    function Probe() {
      api.current = useApp();
      return null;
    }
    const { tree } = await render(
      <AppProvider>
        <Probe />
        <ThemeProvider override="light" material="solid">
          <SettingsScreen category="agents" />
        </ThemeProvider>
      </AppProvider>,
    );
    await waitFor(() => (api.current?.agents.length ?? 0) === 6);

    const texts = collectText(tree.toJSON()).join(' ');
    expect(texts).toContain('Niko');
    expect(texts).toContain('Cipher');

    // Select Scholar without leaving the collapsed card UI.
    await press(findByLabel(tree.toJSON(), 'Use Scholar'));
    await flush();
    expect(api.current!.settings.activeAgentId).toBe('builtin-scholar');

    // Open Nova's minimal editor, then duplicate it.
    await press(findByLabel(tree.toJSON(), 'Edit Nova'));
    await flush();
    await press(findByLabel(tree.toJSON(), 'Duplicate Nova'));
    await flush();
    expect(api.current!.agents.some(a => a.name.includes('Nova'))).toBe(true);
    expect(api.current!.agents.length).toBe(7);

    // Edit Niko: rename and save.
    await press(findByLabel(tree.toJSON(), 'Edit Niko'));
    const nameInput = findByLabel(tree.toJSON(), 'Agent name');
    expect(nameInput).toBeTruthy();
    nameInput!.props.onChangeText('Niko the Great');
    const descriptionInput = findByLabel(tree.toJSON(), 'Agent description');
    expect(descriptionInput).toBeTruthy();
    descriptionInput!.props.onChangeText('A concise companion for daily notes');
    await flush();
    await press(findByLabel(tree.toJSON(), 'Save Niko'));
    await flush();
    expect(
      api.current!.agents.find(a => a.id === 'builtin-niko')?.name,
    ).toBe('Niko the Great');
    expect(
      api.current!.agents.find(a => a.id === 'builtin-niko')?.description,
    ).toBe('A concise companion for daily notes');
  });
});
