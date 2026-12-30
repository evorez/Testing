import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import ReactTestRenderer from 'react-test-renderer';
import { AppProvider, useApp } from '../src/store/AppContext';
import {
  branchMessages,
  migrateConversation,
  type Conversation,
} from '../src/store/conversations';
import type { StoredDocument } from '../src/store/documents';
import type { ChatMessage } from '../src/types';
import { flush, render, waitFor } from '../test-utils/render';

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
});

const userMessage: ChatMessage = {
  id: 'message-1',
  role: 'user',
  content: 'Keep this attachment',
  imageName: 'photo.jpg',
  createdAt: 1,
};

function conversation(
  id: string,
  agentId?: string | null,
): Conversation {
  return {
    id,
    title: id,
    createdAt: 1,
    updatedAt: 1,
    messages: [{ ...userMessage }],
    ...(agentId !== undefined ? { agentId } : {}),
  };
}

function document(id: string, agentId?: string | null): StoredDocument {
  return {
    id,
    name: id,
    createdAt: 1,
    textLength: 0,
    chunks: [],
    ...(agentId !== undefined ? { agentId } : {}),
  };
}

async function mountProvider() {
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
  await waitFor(() => (api.current?.agents.length ?? 0) === 6);
  return api;
}

async function actAction(action: () => void | Promise<void>) {
  await ReactTestRenderer.act(async () => {
    await action();
  });
  await flush();
}

describe('conversation ownership migration', () => {
  it('leaves legacy chats unbound and preserves messages and attachments', () => {
    const legacy = conversation('legacy');
    const migrated = migrateConversation(legacy);
    expect(migrated).not.toBeNull();
    expect(migrated?.agentId).toBeUndefined();
    expect(migrated?.messages).toEqual(legacy.messages);
    expect(migrated?.messages[0].imageName).toBe('photo.jpg');

    const bound = migrateConversation(conversation('bound', 'builtin-niko'));
    expect(bound?.agentId).toBe('builtin-niko');
    expect(bound?.messages).toEqual(legacy.messages);
  });

  it('marks malformed present ownership for reassignment without losing messages', () => {
    const malformed = migrateConversation({
      ...conversation('malformed'),
      agentId: 42,
    });
    expect(malformed?.agentAssignmentRequired).toBe(true);
    expect(malformed?.agentId).toBeUndefined();
    expect(malformed?.messages[0].imageName).toBe('photo.jpg');

    const empty = migrateConversation({
      ...conversation('empty'),
      agentId: '',
    });
    expect(empty?.agentAssignmentRequired).toBe(true);
    expect(empty?.messages).toEqual(conversation('empty').messages);
  });

  it('carries explicit ownership into branches without changing the source', () => {
    const source = conversation('source', 'builtin-niko');
    const branched = branchMessages(source, 'message-1', 'branch', 2);
    expect(branched?.agentId).toBe('builtin-niko');
    expect(branched?.messages[0].imageName).toBe('photo.jpg');
    expect(source.agentId).toBe('builtin-niko');
  });
});

describe('per-conversation agent isolation', () => {
  it('restores bindings on reopen and never applies global changes to old chats', async () => {
    store.set(
      'phoneai.conversations.v2',
      JSON.stringify([
        conversation('legacy'),
        conversation('niko-chat', 'builtin-niko'),
        conversation('forge-chat', 'builtin-forge'),
      ]),
    );
    store.set(
      'phoneai.settings.v1',
      JSON.stringify({
        activeAgentId: 'builtin-scholar',
        lastConversationId: 'niko-chat',
      }),
    );
    const api = await mountProvider();
    await waitFor(() => api.current?.activeConversationId === 'niko-chat');
    expect(api.current?.activeAgent?.id).toBe('builtin-niko');

    await actAction(() => api.current!.selectConversation('forge-chat'));
    expect(api.current?.activeAgent?.id).toBe('builtin-forge');
    await actAction(() => api.current!.selectConversation('legacy'));
    expect(api.current?.activeAgent).toBeNull();
    expect(api.current?.settings.activeAgentId).toBe('builtin-scholar');

    await actAction(() =>
      api.current!.updateSettings({ activeAgentId: 'builtin-forge' }),
    );
    expect(
      api.current?.conversations.find(item => item.id === 'legacy')?.agentId,
    ).toBeUndefined();
    expect(
      api.current?.conversations.find(item => item.id === 'niko-chat')?.agentId,
    ).toBe('builtin-niko');

    let newId = '';
    await actAction(() => {
      newId = api.current!.startConversation();
    });
    expect(
      api.current?.conversations.find(item => item.id === newId)?.agentId,
    ).toBe('builtin-forge');
  });

  it('keeps agent memories with their owner and excludes them from unbound chats', async () => {
    const api = await mountProvider();
    await actAction(() => api.current!.updateSettings({ memoryEnabled: true }));
    for (const [text, scope, scopeId] of [
      ['shared fact', 'global', undefined],
      ['Niko private fact', 'agent', 'builtin-niko'],
      ['Forge private fact', 'agent', 'builtin-forge'],
    ] as const) {
      await actAction(() => {
        api.current!.addMemoryAction(text, scope, scopeId);
      });
    }

    await actAction(() => {
      api.current!.startConversation('builtin-niko');
    });
    expect(api.current?.turnMemories.map(item => item.text)).toEqual(
      expect.arrayContaining(['shared fact', 'Niko private fact']),
    );
    expect(api.current?.turnMemories.map(item => item.text)).not.toContain(
      'Forge private fact',
    );

    await actAction(() => {
      api.current!.startConversation('builtin-forge');
    });
    expect(api.current?.turnMemories.map(item => item.text)).toEqual(
      expect.arrayContaining(['shared fact', 'Forge private fact']),
    );
    expect(api.current?.turnMemories.map(item => item.text)).not.toContain(
      'Niko private fact',
    );

    await actAction(() => {
      api.current!.startConversation(null);
    });
    expect(api.current?.turnMemories.map(item => item.text)).toEqual([
      'shared fact',
    ]);
  });

  it('does not retrieve another agent’s knowledge', async () => {
    const api = await mountProvider();
    for (const doc of [
      document('doc-niko', 'builtin-niko'),
      document('doc-forge', 'builtin-forge'),
      document('doc-shared'),
    ]) {
      await actAction(() => {
        api.current!.addDocumentAction(doc);
      });
    }

    await actAction(() => {
      api.current!.startConversation('builtin-niko');
    });
    await actAction(() =>
      api.current!.updateSettings({ activeDocumentId: 'doc-niko' }),
    );
    expect(api.current?.activeDocument?.id).toBe('doc-niko');
    await actAction(() =>
      api.current!.updateSettings({ activeDocumentId: 'doc-forge' }),
    );
    expect(api.current?.activeDocument).toBeNull();
    await actAction(() =>
      api.current!.updateSettings({ activeDocumentId: 'doc-shared' }),
    );
    expect(api.current?.activeDocument).toBeNull();

    await actAction(() => {
      api.current!.startConversation(null);
    });
    await actAction(() =>
      api.current!.updateSettings({ activeDocumentId: 'doc-shared' }),
    );
    expect(api.current?.activeDocument?.id).toBe('doc-shared');
    await actAction(() =>
      api.current!.updateSettings({ activeDocumentId: 'doc-niko' }),
    );
    expect(api.current?.activeDocument).toBeNull();
  });

  it('preserves a deleted agent’s chat and requires explicit reassignment', async () => {
    const api = await mountProvider();
    let conversationId = '';
    await actAction(() => {
      conversationId = api.current!.startConversation('builtin-niko');
    });
    await actAction(() => api.current!.appendMessages([{ ...userMessage }]));
    const before = api.current!.conversations.find(
      item => item.id === conversationId,
    )!;

    await actAction(() => api.current!.deleteAgentAction('builtin-niko'));
    const deleted = api.current!.conversations.find(
      item => item.id === conversationId,
    )!;
    expect(deleted.messages).toEqual(before.messages);
    expect(deleted.agentId).toBe('builtin-niko');
    expect(deleted.agentAssignmentRequired).toBe(true);
    expect(api.current?.conversationNeedsReassignment).toBe(true);
    expect(api.current?.activeAgent).toBeNull();

    let assigned = false;
    await actAction(() => {
      assigned = api.current!.assignConversationAgentAction(
        conversationId,
        'builtin-forge',
      );
    });
    expect(assigned).toBe(true);
    const reassigned = api.current!.conversations.find(
      item => item.id === conversationId,
    )!;
    expect(reassigned.messages).toEqual(before.messages);
    expect(reassigned.agentAssignmentRequired).toBe(false);
    expect(api.current?.activeAgent?.id).toBe('builtin-forge');
  });
});
