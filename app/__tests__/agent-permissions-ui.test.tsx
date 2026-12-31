import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ReactTestRenderer from 'react-test-renderer';
import * as RNFS from '@dr.pogodin/react-native-fs';
import * as runner from '../src/agent/runner';
import { ChatScreen } from '../src/screens/ChatScreen';
import { AppProvider, useApp } from '../src/store/AppContext';
import { BUILTIN_AGENTS } from '../src/store/agents';
import { CATALOG } from '../src/llama/catalog';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import {
  findByLabel,
  flush,
  press,
  render,
  waitFor,
} from '../test-utils/render';

const mock = AsyncStorage as unknown as Record<string, jest.Mock>;
const store = new Map<string, string>();

beforeEach(() => {
  store.clear();
  mock.getItem.mockImplementation(async (key: string) => store.get(key) ?? null);
  mock.setItem.mockImplementation(async (key: string, value: string) => {
    store.set(key, value);
  });
  mock.removeItem.mockImplementation(async (key: string) => {
    store.delete(key);
  });
  const agents = [
    {
      ...BUILTIN_AGENTS[0],
      id: 'agent-off',
      name: 'Off agent',
      builtin: false,
      allowNetworkTools: false,
    },
    {
      ...BUILTIN_AGENTS[1],
      id: 'agent-on',
      name: 'On agent',
      builtin: false,
      allowNetworkTools: true,
    },
  ];
  store.set('phoneai.agents.v1', JSON.stringify(agents));
  store.set(
    'phoneai.conversations.v2',
    JSON.stringify([
      {
        id: 'chat-off',
        title: 'Off chat',
        createdAt: 1,
        updatedAt: 1,
        agentId: 'agent-off',
        messages: [
          { id: 'm-off', role: 'user', content: 'off', createdAt: 1 },
        ],
      },
      {
        id: 'chat-on',
        title: 'On chat',
        createdAt: 1,
        updatedAt: 1,
        agentId: 'agent-on',
        messages: [
          { id: 'm-on', role: 'user', content: 'on', createdAt: 1 },
        ],
      },
    ]),
  );
  store.set(
    'phoneai.settings.v1',
    JSON.stringify({
      allowNetworkTools: true,
      selectedModelId: CATALOG[0].id,
      lastConversationId: 'chat-off',
    }),
  );
});

afterEach(() => {
  jest.restoreAllMocks();
  (RNFS.exists as jest.Mock).mockResolvedValue(false);
});

describe('conversation tool permissions', () => {
  it('keeps per-reply tools off the homepage while preserving agent bindings', async () => {
    const api: { current?: ReturnType<typeof useApp> } = {};
    function Probe() {
      api.current = useApp();
      return null;
    }
    const { tree } = await render(
      <AppProvider>
        <Probe />
        <ThemeProvider override="light" material="solid">
          <ChatScreen />
        </ThemeProvider>
      </AppProvider>,
    );
    await waitFor(() => (api.current?.agents.length ?? 0) === 2);
    await waitFor(() => api.current?.activeConversationId === 'chat-off');
    await flush();
    await press(findByLabel(tree.toJSON(), 'Choose assistant')!);
    expect(
      findByLabel(tree.toJSON(), 'Tools: off. Toggle tools'),
    ).toBeNull();

    await ReactTestRenderer.act(async () => {
      api.current!.selectConversation('chat-on');
    });
    await flush();
    expect(
      findByLabel(tree.toJSON(), 'Tools: on. Toggle tools'),
    ).toBeNull();

    await ReactTestRenderer.act(async () => {
      await api.current!.updateSettings({ allowNetworkTools: false });
    });
    await flush();
    expect(
      findByLabel(tree.toJSON(), 'Tools: off. Toggle tools'),
    ).toBeNull();
    expect(
      api.current!.conversations.find(item => item.id === 'chat-on')?.agentId,
    ).toBe('agent-on');
  });

  it('applies the global and per-agent ceiling at the actual turn boundary', async () => {
    (RNFS.exists as jest.Mock).mockResolvedValue(true);
    const runTurn = jest.spyOn(runner, 'runTurn');
    const api: { current?: ReturnType<typeof useApp> } = {};
    function Probe() {
      api.current = useApp();
      return null;
    }
    const { tree } = await render(
      <AppProvider>
        <Probe />
        <ThemeProvider override="light" material="solid">
          <ChatScreen />
        </ThemeProvider>
      </AppProvider>,
    );
    await waitFor(() => api.current?.ready === true);
    await waitFor(() => api.current?.activeConversationId === 'chat-off');
    await waitFor(() => api.current?.selectedModel?.id === CATALOG[0].id);

    const send = async (text: string) => {
      await ReactTestRenderer.act(async () => {
        findByLabel(tree.toJSON(), 'Message')!.props.onChangeText(text);
      });
      const calls = runTurn.mock.calls.length;
      await press(findByLabel(tree.toJSON(), 'Send message')!);
      await waitFor(() => runTurn.mock.calls.length > calls);
      await waitFor(() => api.current?.isBusy === false);
      return runTurn.mock.calls.at(-1)![0].toolCtx.allowNetwork;
    };

    // The agent itself denies network access even though the global grant is on.
    expect(await send('agent off')).toBe(false);

    await ReactTestRenderer.act(async () => {
      api.current!.selectConversation('chat-on');
    });
    await flush();
    // Both the global and agent grants are on for this conversation.
    expect(await send('agent on')).toBe(true);

    await ReactTestRenderer.act(async () => {
      await api.current!.updateSettings({ allowNetworkTools: false });
    });
    // The global setting remains a ceiling even when the agent allows tools.
    expect(await send('global off')).toBe(false);
    expect(
      api.current!.conversations.find(item => item.id === 'chat-on')?.agentId,
    ).toBe('agent-on');
    runTurn.mockRestore();
    (RNFS.exists as jest.Mock).mockResolvedValue(false);
  });
});
