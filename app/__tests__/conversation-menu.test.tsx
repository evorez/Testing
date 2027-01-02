import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Drawer } from '../src/components/Drawer';
import { conversationMenuPosition } from '../src/components/ConversationActionsMenu';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { AppProvider, useApp } from '../src/store/AppContext';
import { loadConversations } from '../src/store/conversations';
import {
  collectText,
  findByLabel,
  press,
  render,
  waitFor,
} from '../test-utils/render';

const CHATS = [
  { id: 'c1', title: 'Alpha chat', updatedAt: 3 },
  { id: 'c2', title: 'Beta chat', updatedAt: 2 },
  { id: 'c3', title: 'Gamma chat', updatedAt: 1 },
];

async function renderDrawer(overrides: Partial<React.ComponentProps<typeof Drawer>> = {}) {
  const props: React.ComponentProps<typeof Drawer> = {
    visible: true,
    conversations: CHATS,
    activeId: 'c1',
    onSelect: jest.fn(),
    onClose: jest.fn(),
    onNewChat: jest.fn(),
    onTogglePin: jest.fn(),
    onDelete: jest.fn(),
    ...overrides,
  };
  const { tree } = await render(
    <ThemeProvider override="light" material="solid">
      <Drawer {...props} />
    </ThemeProvider>,
  );
  return { tree, props };
}

function findMenuModal(node: any): any {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findMenuModal(child);
      if (found) return found;
    }
    return null;
  }
  if (
    node.props?.statusBarTranslucent &&
    typeof node.props?.onRequestClose === 'function'
  ) {
    return node;
  }
  return findMenuModal(node.children);
}

describe('conversation menu geometry', () => {
  it('flips above a bottom row and keeps the popup inside a small screen', () => {
    const position = conversationMenuPosition(
      { x: 20, y: 750, width: 44, height: 44 },
      { width: 260, height: 148 },
      { width: 320, height: 800 },
      { top: 0, bottom: 0 },
    );
    expect(position.top).toBeLessThan(750);
    expect(position.left).toBeGreaterThanOrEqual(12);
    expect(position.left + position.width).toBeLessThanOrEqual(308);
  });
});

describe('conversation actions menu', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('opens from the left without selecting the conversation', async () => {
    const onSelect = jest.fn();
    const { tree } = await renderDrawer({ onSelect });
    await press(
      findByLabel(
        tree.toJSON(),
        'Conversation actions for Alpha chat',
      )!,
    );

    expect(onSelect).not.toHaveBeenCalled();
    expect(findByLabel(tree.toJSON(), 'Pin Alpha chat')).toBeTruthy();
    expect(findByLabel(tree.toJSON(), 'Delete Alpha chat')).toBeTruthy();
  });

  it('pin and unpin actions call the real callback and dismiss the menu', async () => {
    const onTogglePin = jest.fn();
    const { tree } = await renderDrawer({ onTogglePin });
    await press(
      findByLabel(
        tree.toJSON(),
        'Conversation actions for Alpha chat',
      )!,
    );
    await press(findByLabel(tree.toJSON(), 'Pin Alpha chat')!);
    expect(onTogglePin).toHaveBeenCalledWith('c1');
    expect(findByLabel(tree.toJSON(), 'Pin Alpha chat')).toBeNull();

    await press(
      findByLabel(
        tree.toJSON(),
        'Conversation actions for Beta chat',
      )!,
    );
    expect(findByLabel(tree.toJSON(), 'Pin Beta chat')).toBeTruthy();
  });

  it('shows pinned conversations first and offers Unpin', async () => {
    const onTogglePin = jest.fn();
    const { tree } = await renderDrawer({
      onTogglePin,
      conversations: [
        CHATS[0],
        { ...CHATS[1], pinned: true },
        CHATS[2],
      ],
    });
    const text = collectText(tree.toJSON()).join(' ');
    expect(text.indexOf('Beta chat')).toBeLessThan(text.indexOf('Alpha chat'));

    await press(
      findByLabel(
        tree.toJSON(),
        'Conversation actions for Beta chat',
      )!,
    );
    await press(findByLabel(tree.toJSON(), 'Unpin Beta chat')!);
    expect(onTogglePin).toHaveBeenCalledWith('c2');
  });

  it('requires confirmation and names the conversation before deletion', async () => {
    const onDelete = jest.fn();
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const { tree } = await renderDrawer({ onDelete });
    await press(
      findByLabel(
        tree.toJSON(),
        'Conversation actions for Alpha chat',
      )!,
    );
    await press(findByLabel(tree.toJSON(), 'Delete Alpha chat')!);

    expect(onDelete).not.toHaveBeenCalled();
    expect(alert).toHaveBeenCalledTimes(1);
    const [title, message, buttons] = alert.mock.calls[0];
    expect(title).toBe('Delete conversation?');
    expect(message).toContain('Alpha chat');
    const destructive = (buttons as Array<{
      style?: string;
      onPress?: () => void;
    }>).find(button => button.style === 'destructive');
    destructive?.onPress?.();
    expect(onDelete).toHaveBeenCalledWith('c1');
  });

  it('dismisses through outside tap and Android Back', async () => {
    const { tree } = await renderDrawer();
    const open = async () => {
      await press(
        findByLabel(
          tree.toJSON(),
          'Conversation actions for Alpha chat',
        )!,
      );
    };
    await open();
    await press(findByLabel(tree.toJSON(), 'Close conversation menu')!);
    expect(findByLabel(tree.toJSON(), 'Pin Alpha chat')).toBeNull();

    await open();
    const modal = findMenuModal(tree.toJSON());
    expect(modal).toBeTruthy();
    await ReactTestRenderer.act(async () => {
      modal.props.onRequestClose();
    });
    expect(findByLabel(tree.toJSON(), 'Pin Alpha chat')).toBeNull();
  });
});

describe('conversation pin persistence', () => {
  const store = new Map<string, string>();
  const mock = AsyncStorage as unknown as Record<string, jest.Mock>;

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
        { id: 'c1', title: 'Alpha chat', createdAt: 1, updatedAt: 3, messages: [] },
        { id: 'c2', title: 'Beta chat', createdAt: 2, updatedAt: 2, messages: [] },
      ]),
    );
  });

  it('persists pin state, restores pinned-first order, and handles active deletion', async () => {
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
    await waitFor(
      () => (api.current?.conversations.length ?? 0) === 2,
    );

    await ReactTestRenderer.act(async () => {
      api.current!.toggleConversationPin('c2');
    });
    await waitFor(() => api.current!.conversations[0]?.id === 'c2');
    await waitFor(() => (store.get('phoneai.conversations.v2') ?? '').includes('"pinned":true'));

    const restored = await loadConversations();
    expect(restored.map(conversation => conversation.id)).toEqual(['c2', 'c1']);
    expect(restored[0].pinned).toBe(true);

    await ReactTestRenderer.act(async () => {
      api.current!.selectConversation('c1');
    });
    await ReactTestRenderer.act(async () => {
      api.current!.appendMessages([
        { id: 'm-new', role: 'user', content: 'next', createdAt: 4 },
      ]);
    });
    await waitFor(
      () =>
        api.current!.conversations.find(conversation => conversation.id === 'c1')
          ?.messages.length === 1,
    );
    expect(api.current!.conversations.map(conversation => conversation.id)).toEqual([
      'c2',
      'c1',
    ]);

    await ReactTestRenderer.act(async () => {
      api.current!.selectConversation('c2');
    });
    await ReactTestRenderer.act(async () => {
      api.current!.deleteConversation('c2');
    });
    expect(api.current!.conversations.map(conversation => conversation.id)).toEqual([
      'c1',
    ]);
    expect(api.current!.activeConversationId).toBe('c1');
    await waitFor(
      () =>
        !(store.get('phoneai.conversations.v2') ?? '').includes('"id":"c2"'),
    );
    const afterDelete = await loadConversations();
    expect(afterDelete.map(conversation => conversation.id)).toEqual(['c1']);
  });

  it('keeps an async first response in the conversation created by its first message', async () => {
    store.set('phoneai.conversations.v2', '[]');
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
    await waitFor(() => api.current?.ready === true);

    // A cloud turn retains this callback while its provider request is in
    // flight. The first response must not create a second conversation when
    // the first message has not yet been rendered into a new callback.
    const appendFromFirstRender = api.current!.appendMessages;
    await ReactTestRenderer.act(async () => {
      appendFromFirstRender([
        {
          id: 'u-first',
          role: 'user',
          content: 'Persistence probe',
          createdAt: 1,
        },
      ]);
      appendFromFirstRender([
        {
          id: 'a-first',
          role: 'assistant',
          content: 'Provider error',
          createdAt: 2,
        },
      ]);
    });

    await waitFor(() => (api.current?.conversations.length ?? 0) > 0);
    expect(api.current!.conversations).toHaveLength(1);
    expect(api.current!.conversations[0].title).toBe('Persistence probe');
    expect(api.current!.conversations[0].messages.map(message => message.id)).toEqual([
      'u-first',
      'a-first',
    ]);
    expect(api.current!.activeConversationId).toBe(
      api.current!.conversations[0].id,
    );
  });

  it('resumes the newest chat when an older chat is pinned', async () => {
    store.set(
      'phoneai.conversations.v2',
      JSON.stringify([
        {
          id: 'old-pinned',
          title: 'Older pinned',
          createdAt: 1,
          updatedAt: 1,
          pinned: true,
          messages: [],
        },
        {
          id: 'new-normal',
          title: 'Newer ordinary',
          createdAt: 2,
          updatedAt: 2,
          messages: [],
        },
      ]),
    );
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
    await waitFor(() => api.current?.ready === true);
    expect(api.current!.conversations[0]?.id).toBe('old-pinned');
    expect(api.current!.activeConversationId).toBe('new-normal');
  });
});
