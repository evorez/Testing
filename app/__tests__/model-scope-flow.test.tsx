import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as RNFS from '@dr.pogodin/react-native-fs';
import { ChatScreen } from '../src/screens/ChatScreen';
import { AppProvider, useApp } from '../src/store/AppContext';
import { BUILTIN_AGENTS } from '../src/store/agents';
import { CATALOG } from '../src/llama/catalog';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import {
  findByLabel,
  press,
  render,
  waitFor,
} from '../test-utils/render';

const storage = AsyncStorage as unknown as Record<string, jest.Mock>;
const nativeFS = RNFS as unknown as Record<string, jest.Mock>;
const store = new Map<string, string>();

function installChat({
  agentId,
  agentModelId,
  configuredModelId,
}: {
  agentId?: string;
  agentModelId?: string;
  configuredModelId: string;
}) {
  store.clear();
  const agents = agentId
    ? [
        {
          ...BUILTIN_AGENTS[0],
          id: agentId,
          modelId: agentModelId,
        },
      ]
    : [];
  store.set('phoneai.agents.v1', JSON.stringify(agents));
  store.set(
    'phoneai.conversations.v2',
    JSON.stringify([
      {
        id: 'chat-scope',
        title: 'Scope chat',
        createdAt: 1,
        updatedAt: 1,
        ...(agentId ? { agentId } : {}),
        messages: [
          { id: 'old-user', role: 'user', content: 'old', createdAt: 1 },
        ],
      },
    ]),
  );
  store.set(
    'phoneai.settings.v1',
    JSON.stringify({
      selectedModelId: configuredModelId,
      lastConversationId: 'chat-scope',
      allowCloudModels: false,
    }),
  );
}

async function renderChat() {
  const api: { current?: ReturnType<typeof useApp> } = {};
  function Probe() {
    api.current = useApp();
    return null;
  }
  const rendered = await render(
    <AppProvider>
      <Probe />
      <ThemeProvider override="light" material="solid">
        <ChatScreen />
      </ThemeProvider>
    </AppProvider>,
  );
  await waitFor(() => api.current?.ready === true);
  await waitFor(() => !!findByLabel(rendered.tree.toJSON(), 'Message'));
  return { ...rendered, api };
}

async function openPicker(tree: ReactTestRenderer.ReactTestRenderer) {
  const input = findByLabel(tree.toJSON(), 'Message')!;
  await ReactTestRenderer.act(async () => {
    input.props.onAccessibilityAction({
      nativeEvent: { actionName: 'select-model' },
    });
  });
  await waitFor(() => !!findByLabel(tree.toJSON(), 'Search models'));
}

beforeEach(() => {
  storage.getItem.mockImplementation(async (key: string) => store.get(key) ?? null);
  storage.setItem.mockImplementation(async (key: string, value: string) => {
    store.set(key, value);
  });
  storage.removeItem.mockImplementation(async (key: string) => {
    store.delete(key);
  });
  nativeFS.exists.mockResolvedValue(true);
});

afterEach(() => {
  store.clear();
  storage.getItem.mockResolvedValue(null);
  nativeFS.exists.mockResolvedValue(false);
});

describe('model selection scopes', () => {
  it('uses an @ model exclusively for one reply even with an agent-pinned model', async () => {
    const pinned = CATALOG[0];
    const configured = CATALOG[1];
    const mentioned = CATALOG[2];
    installChat({
      agentId: 'agent-pinned',
      agentModelId: pinned.id,
      configuredModelId: configured.id,
    });
    const { tree, api } = await renderChat();
    await waitFor(() => api.current?.selectedModel?.id === pinned.id);

    const input = findByLabel(tree.toJSON(), 'Message')!;
    await ReactTestRenderer.act(async () => {
      input.props.onSelectionChange({
        nativeEvent: { selection: { start: 0, end: 0 } },
      });
      input.props.onChangeText('hello @gem');
    });
    await ReactTestRenderer.act(async () => {
      findByLabel(tree.toJSON(), 'Message')!.props.onSelectionChange({
        nativeEvent: { selection: { start: 10, end: 10 } },
      });
    });
    await waitFor(() => !!findByLabel(tree.toJSON(), mentioned.name));
    await press(findByLabel(tree.toJSON(), mentioned.name)!);
    await waitFor(
      () => findByLabel(tree.toJSON(), 'Message')?.props.value === 'hello ',
    );
    await waitFor(() => api.current?.selectedModel?.id === mentioned.id);
    expect(api.current!.settings.selectedModelId).toBe(configured.id);
    expect(api.current!.settings.pinnedModelId).toBeNull();

    await press(findByLabel(tree.toJSON(), 'Send message')!);
    await waitFor(() =>
      api.current!.conversations[0]?.messages.some(message => message.role === 'assistant'),
    );
    await waitFor(() => api.current?.selectedModel?.id === pinned.id);
    const answer = api.current!.conversations[0]?.messages.find(
      message => message.role === 'assistant',
    );
    expect(answer?.configuredModelId).toBe(mentioned.id);
    expect(api.current!.settings.selectedModelId).toBe(configured.id);
    expect(api.current!.settings.pinnedModelId).toBeNull();
  });

  it('keeps pin persistent and New chats from changing the current model', async () => {
    const configured = CATALOG[0];
    const pinned = CATALOG[1];
    const nextDefault = CATALOG[2];
    installChat({ configuredModelId: configured.id });
    const { tree, api } = await renderChat();
    await waitFor(() => api.current?.selectedModel?.id === configured.id);

    await openPicker(tree);
    await press(findByLabel(tree.toJSON(), 'Model scope: Pin')!);
    await press(findByLabel(tree.toJSON(), pinned.name)!);
    await waitFor(() => api.current?.settings.pinnedModelId === pinned.id);
    expect(api.current!.settings.selectedModelId).toBe(pinned.id);
    expect(api.current!.selectedModel?.id).toBe(pinned.id);

    await openPicker(tree);
    await press(findByLabel(tree.toJSON(), 'Model scope: New chats')!);
    await press(findByLabel(tree.toJSON(), nextDefault.name)!);
    await waitFor(() => api.current?.settings.selectedModelId === nextDefault.id);
    expect(api.current!.settings.pinnedModelId).toBeNull();
    expect(api.current!.selectedModel?.id).toBe(pinned.id);
  });
});
