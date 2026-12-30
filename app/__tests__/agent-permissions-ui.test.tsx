import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ReactTestRenderer from 'react-test-renderer';
import { ChatScreen } from '../src/screens/ChatScreen';
import { AppProvider, useApp } from '../src/store/AppContext';
import { BUILTIN_AGENTS } from '../src/store/agents';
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
      lastConversationId: 'chat-off',
    }),
  );
});

describe('conversation tool permissions', () => {
  it('uses the bound agent grant and keeps the global setting as a ceiling', async () => {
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
    ).not.toBeNull();

    await ReactTestRenderer.act(async () => {
      api.current!.selectConversation('chat-on');
    });
    await flush();
    expect(
      findByLabel(tree.toJSON(), 'Tools: on. Toggle tools'),
    ).not.toBeNull();

    await ReactTestRenderer.act(async () => {
      await api.current!.updateSettings({ allowNetworkTools: false });
    });
    await flush();
    expect(
      findByLabel(tree.toJSON(), 'Tools: off. Toggle tools'),
    ).not.toBeNull();
    expect(
      api.current!.conversations.find(item => item.id === 'chat-on')?.agentId,
    ).toBe('agent-on');
  });
});
