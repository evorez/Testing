import React from 'react';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ReactTestRenderer from 'react-test-renderer';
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
const originalMessage = {
  id: 'message-1',
  role: 'user' as const,
  content: 'Preserve this message',
  imageName: 'photo.jpg',
  createdAt: 1,
};

beforeEach(() => {
  store.clear();
  mock.getItem.mockImplementation(async (key: string) => store.get(key) ?? null);
  mock.setItem.mockImplementation(async (key: string, value: string) => {
    store.set(key, value);
  });
  mock.removeItem.mockImplementation(async (key: string) => {
    store.delete(key);
  });
  store.set(
    'phoneai.conversations.v2',
    JSON.stringify([
      {
        id: 'chat-a',
        title: 'Owned chat',
        createdAt: 1,
        updatedAt: 1,
        messages: [originalMessage],
        agentId: 'builtin-niko',
      },
    ]),
  );
  store.set(
    'phoneai.settings.v1',
    JSON.stringify({ lastConversationId: 'chat-a' }),
  );
});

describe('confirmed conversation assistant switching', () => {
  it('waits for confirmation and preserves the transcript', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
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
    await waitFor(() => (api.current?.agents.length ?? 0) === 6);
    await waitFor(() => api.current?.activeConversationId === 'chat-a');
    await flush();

    await press(findByLabel(tree.toJSON(), 'Choose assistant')!);
    await press(findByLabel(tree.toJSON(), 'Forge')!);
    expect(alert).toHaveBeenCalledTimes(1);
    expect(
      api.current!.conversations.find(item => item.id === 'chat-a')?.agentId,
    ).toBe('builtin-niko');

    const buttons = alert.mock.calls[0][2] ?? [];
    const confirm = buttons.find(button => button.text === 'Switch assistant');
    expect(confirm).toBeTruthy();
    await ReactTestRenderer.act(async () => {
      confirm!.onPress?.();
    });
    await flush();

    const switched = api.current!.conversations.find(
      item => item.id === 'chat-a',
    )!;
    expect(switched.agentId).toBe('builtin-forge');
    expect(api.current?.settings.activeAgentId).toBe('builtin-forge');
    expect(switched.messages).toEqual([originalMessage]);
    expect(switched.messages[0].imageName).toBe('photo.jpg');
    alert.mockRestore();
  });

  it('restores the configured model after leaving an agent model override', async () => {
    const pinned = CATALOG[0];
    const configured = CATALOG[1];
    store.set(
      'phoneai.agents.v1',
      JSON.stringify([
        { ...BUILTIN_AGENTS[0], id: 'agent-pinned', modelId: pinned.id },
        { ...BUILTIN_AGENTS[1], id: 'agent-plain' },
      ]),
    );
    store.set(
      'phoneai.conversations.v2',
      JSON.stringify([
        {
          id: 'chat-pinned',
          title: 'Pinned chat',
          createdAt: 1,
          updatedAt: 1,
          agentId: 'agent-pinned',
          messages: [{ ...originalMessage, id: 'message-pinned' }],
        },
        {
          id: 'chat-plain',
          title: 'Plain chat',
          createdAt: 1,
          updatedAt: 1,
          agentId: 'agent-plain',
          messages: [{ ...originalMessage, id: 'message-plain' }],
        },
      ]),
    );
    store.set(
      'phoneai.settings.v1',
      JSON.stringify({
        selectedModelId: configured.id,
        lastConversationId: 'chat-pinned',
      }),
    );

    const api: { current?: ReturnType<typeof useApp> } = {};
    function Probe() {
      api.current = useApp();
      return null;
    }
    await render(
      <AppProvider>
        <Probe />
        <ThemeProvider override="light" material="solid">
          <ChatScreen />
        </ThemeProvider>
      </AppProvider>,
    );
    await waitFor(() => (api.current?.agents.length ?? 0) === 2);
    await waitFor(() => api.current?.selectedModel?.id === pinned.id);

    await ReactTestRenderer.act(async () => {
      api.current!.selectConversation('chat-plain');
    });
    await flush();
    await waitFor(() => api.current?.selectedModel?.id === configured.id);
  });
});
