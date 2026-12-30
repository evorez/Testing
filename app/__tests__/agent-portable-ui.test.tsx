import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AgentSettings } from '../src/screens/AgentSettings';
import { AppProvider, useApp } from '../src/store/AppContext';
import { BUILTIN_AGENTS } from '../src/store/agents';
import { serializeAgent } from '../src/store/agentPortable';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import {
  collectText,
  findByLabel,
  flush,
  press,
  render,
  waitFor,
} from '../test-utils/render';

const RNFS = require('@dr.pogodin/react-native-fs');
const picker = require('@react-native-documents/picker');
const mock = AsyncStorage as unknown as Record<string, jest.Mock>;
const store = new Map<string, string>();

beforeEach(() => {
  store.clear();
  mock.getItem.mockImplementation(async (key: string) => store.get(key) ?? null);
  mock.setItem.mockImplementation(async (key: string, value: string) => {
    store.set(key, value);
  });
  picker.pick.mockResolvedValue([
    { uri: 'content://agent', name: 'agent.json' },
  ]);
  picker.keepLocalCopy.mockResolvedValue([
    { status: 'success', localUri: '/tmp/agent-copy.json' },
  ]);
  RNFS.readFile.mockResolvedValue(
    serializeAgent({
      ...BUILTIN_AGENTS[0],
      id: 'source-agent',
      name: 'Imported helper',
      builtin: false,
      allowNetworkTools: true,
      memoryEnabled: true,
    }),
  );
});

describe('portable agent Settings flow', () => {
  it('keeps a picked definition inactive until reviewed confirmation', async () => {
    const api: { current?: ReturnType<typeof useApp> } = {};
    function Probe() {
      api.current = useApp();
      return null;
    }
    const { tree } = await render(
      <AppProvider>
        <Probe />
        <ThemeProvider override="light" material="solid">
          <AgentSettings />
        </ThemeProvider>
      </AppProvider>,
    );
    await waitFor(() => (api.current?.agents.length ?? 0) === 6);

    await press(findByLabel(tree.toJSON(), 'Import agent definition')!);
    await flush();
    expect(
      collectText(tree.toJSON())
        .join(' ')
        .replace(/\s+/g, ' '),
    ).toContain('Review Imported helper');
    expect(api.current!.agents).toHaveLength(6);

    // Reviewing network access does not implicitly review memory.
    await press(
      findByLabel(tree.toJSON(), 'Review imported network tools')!,
    );
    await flush();
    await press(
      findByLabel(tree.toJSON(), 'Confirm imported agent permissions')!,
    );
    await flush();

    expect(api.current!.agents).toHaveLength(7);
    const imported = api.current!.agents.find(
      agent => agent.name === 'Imported helper',
    );
    expect(imported).toMatchObject({
      builtin: false,
      allowNetworkTools: true,
      memoryEnabled: false,
      isolateMemory: true,
    });
    expect(api.current!.settings.activeAgentId).not.toBe(imported?.id);
  });
});
