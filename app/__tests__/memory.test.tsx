/**
 * Personal memory (V2 section 18 / EV-REQ-034).
 *
 *   1. Secret-looking entries are refused at the door with a
 *      plain reason; ordinary facts pass; duplicates collapse.
 *   2. Scope + budget: globals always eligible, project/agent
 *      only in context, newest first within the char budget.
 *   3. Off means off: with memory disabled, turnMemories is
 *      empty even when entries exist.
 *   4. Settings UI: add, secret rejection shown, forget, and
 *      the "Sent in chats" marker (why-included, lite).
 */

import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  addMemory,
  looksLikeSecret,
  memoriesForScope,
  memoriesForTurn,
  removeMemory,
  searchMemories,
  type MemoryEntry,
} from '../src/store/memory';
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

describe('secret exclusion', () => {
  it('refuses keys, passwords and long opaque tokens', () => {
    expect(looksLikeSecret('my key is sk-1234567890abcdef')).toBe(true);
    expect(looksLikeSecret('api_key: abcdefghijklmnop')).toBe(true);
    expect(looksLikeSecret('password = hunter2hunter2')).toBe(true);
    expect(looksLikeSecret('token abcdef0123456789abcdef0123456789')).toBe(true);
    expect(looksLikeSecret('Bearer abcdefghijklmnop1234')).toBe(true);
  });

  it('allows ordinary facts', () => {
    expect(looksLikeSecret('Prefers short answers in bullet form')).toBe(false);
    expect(looksLikeSecret('Working on the Kashmir trip itinerary')).toBe(false);
    expect(looksLikeSecret('Allergic to peanuts')).toBe(false);
  });

  it('addMemory enforces the refusal with a reason', () => {
    const { entries, result } = addMemory(
      [],
      'api_key: secretsecret',
      'global',
      undefined,
      'm1',
      1,
    );
    expect(result.ok).toBe(false);
    expect(entries).toHaveLength(0);

    const dup = addMemory(
      [{ id: 'm0', text: 'Likes tea', scope: 'global', createdAt: 1 }],
      'Likes tea',
      'global',
      undefined,
      'm2',
      2,
    );
    expect(dup.result.ok).toBe(false);
  });
});

function mem(text: string, scope: MemoryEntry['scope'], scopeId?: string): MemoryEntry {
  return { id: `id-${text.slice(0, 8)}`, text, scope, scopeId, createdAt: 1 };
}

describe('scopes and budget', () => {
  it('includes globals, matching projects and matching agents only', () => {
    const entries = [
      mem('global fact', 'global'),
      mem('project fact', 'project', 'p1'),
      mem('other project', 'project', 'p2'),
      mem('agent fact', 'agent', 'a1'),
      mem('other agent', 'agent', 'a2'),
    ];
    const { included } = memoriesForTurn(entries, {
      projectId: 'p1',
      agentId: 'a1',
    });
    expect(included.map(e => e.text)).toEqual([
      'global fact',
      'project fact',
      'agent fact',
    ]);
  });

  it('uses the same owner boundary for management views', () => {
    const entries = [
      mem('global fact', 'global'),
      mem('agent fact', 'agent', 'a1'),
      mem('other agent fact', 'agent', 'a2'),
    ];
    expect(memoriesForScope(entries, {}).map(entry => entry.text)).toEqual([
      'global fact',
    ]);
    expect(
      memoriesForScope(entries, { agentId: 'a1' }).map(entry => entry.text),
    ).toEqual(['global fact', 'agent fact']);
    expect(
      memoriesForScope(entries, { agentId: 'a1', agentOnly: true }).map(
        entry => entry.text,
      ),
    ).toEqual(['agent fact']);
  });

  it('does not guess ownership for legacy agent memories with missing scope IDs', () => {
    const legacy = mem('legacy private fact', 'agent');
    expect(memoriesForScope([legacy], { agentId: 'a1' })).toEqual([]);
    expect(memoriesForScope([legacy], {})).toEqual([]);
  });

  it('budgets by characters, newest first, and reports withheld', () => {
    const long = 'x'.repeat(1995);
    const entries = [mem(long, 'global'), mem('second', 'global')];
    const { included, withheld } = memoriesForTurn(entries, {});
    // First (newest) fits alone (1997/2000); adding the second exceeds.
    expect(included.map(e => e.text)).toEqual([long]);
    expect(withheld).toBe(1);
  });

  it('search and remove behave plainly', () => {
    const entries = [mem('likes tea', 'global'), mem('likes coffee', 'global')];
    expect(searchMemories(entries, 'TEA')).toHaveLength(1);
    expect(removeMemory(entries, entries[0].id)).toHaveLength(1);
  });
});

describe('context behaviour', () => {
  it('disabled memory sends nothing; enabled sends globals', async () => {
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
    await waitFor(() => api.current?.ready === true);

    await ReactTestRenderer.act(async () => {
      api.current!.addMemoryAction('Prefers Hindi examples', 'global');
    });
    await flush();
    expect(api.current!.memories).toHaveLength(1);
    expect(api.current!.turnMemories).toHaveLength(0); // off by default

    await ReactTestRenderer.act(async () => {
      api.current!.updateSettings({ memoryEnabled: true });
    });
    await flush();
    expect(api.current!.turnMemories.map(m => m.text)).toEqual([
      'Prefers Hindi examples',
    ]);
  });
});

describe('the Settings memory UI', () => {
  it('adds, refuses secrets visibly, and marks what is sent', async () => {
    const api: { current?: ReturnType<typeof useApp> } = {};
    function Probe() {
      api.current = useApp();
      return null;
    }
    const { tree } = await render(
      <AppProvider>
        <Probe />
        <ThemeProvider override="light" material="solid">
          <SettingsScreen category="memory" />
        </ThemeProvider>
      </AppProvider>,
    );
    await waitFor(() => api.current?.ready === true);

    // Secret attempt: refused with reason, nothing stored.
    const input = findByLabel(tree.toJSON(), 'Memory to add');
    input!.props.onChangeText('api_key: supersecretvalue');
    await flush();
    await press(findByLabel(tree.toJSON(), 'Add memory'));
    await flush();
    expect(api.current!.memories).toHaveLength(0);
    expect(collectText(tree.toJSON()).join(' ')).toContain('looks like a secret');

    // Real memory + enable → stored and marked as sent.
    input!.props.onChangeText('Prefers bullet lists');
    await flush();
    await press(findByLabel(tree.toJSON(), 'Add memory'));
    await flush();
    expect(api.current!.memories).toHaveLength(1);

    await press(findByLabel(tree.toJSON(), 'Remember things'));
    await flush();
    expect(api.current!.settings.memoryEnabled).toBe(true);
    expect(collectText(tree.toJSON()).join(' ')).toContain('Sent in chats');

    await press(
      findByLabel(tree.toJSON(), 'Forget memory: Prefers bullet lists'),
    );
    await flush();
    expect(api.current!.memories).toHaveLength(0);
  });
});
