/**
 * Prompt templates + slash commands (V2 section 21 /
 * EV-REQ-037.3, .4).
 *
 *   1. Store: validated adds with a cap, favourites sort first,
 *      variables listed, export/import round-trips and refuses
 *      junk without dying.
 *   2. Slash matching: builtins + templates by name; inserting a
 *      template edits the draft only.
 *   3. ChatScreen: typing '/…' shows chips and sends NOTHING;
 *      tapping clear empties the draft; /send strips its token
 *      and sends through the normal path.
 */

import React from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  addTemplate,
  exportTemplates,
  importTemplates,
  sortTemplates,
  templateVariables,
  type PromptTemplate,
} from '../src/store/templates';
import {
  draftWithoutCommand,
  insertTemplate,
  matchingCommands,
} from '../src/llama/slash';
import { ChatScreen } from '../src/screens/ChatScreen';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { AppProvider, useApp } from '../src/store/AppContext';
import {
  collectText,
  findByLabel,
  flush,
  press,
  render,
  waitFor,
  type Json,
} from '../test-utils/render';
import type { ModelEntry } from '../src/types';

const tpl = (over: Partial<PromptTemplate> = {}): PromptTemplate => ({
  id: 't1',
  name: 'Summarise',
  body: 'Summarise {{topic}} in three lines.',
  createdAt: 10,
  ...over,
});

describe('the template store', () => {
  it('validates adds and caps the library', () => {
    expect(addTemplate([], tpl({ name: ' ' })).ok).toBe(false);
    expect(addTemplate([], tpl({ body: '  ' })).ok).toBe(false);
    const full = Array.from({ length: 24 }, (_, i) =>
      tpl({ id: `t${i}`, name: `N${i}` }),
    );
    const res = addTemplate(full, tpl({ id: 'tx', name: 'One more' }));
    expect(res.ok).toBe(false);
    expect(res.reason).toContain('24');
  });

  it('sorts favourites first, then newest', () => {
    const sorted = sortTemplates([
      tpl({ id: 'a', createdAt: 1 }),
      tpl({ id: 'b', createdAt: 5, favorite: true }),
      tpl({ id: 'c', createdAt: 9 }),
    ]);
    expect(sorted.map(t => t.id)).toEqual(['b', 'c', 'a']);
  });

  it('lists placeholders and round-trips export/import', () => {
    expect(templateVariables('Hi {{ name }}, about {{topic}} and {{topic}}')).toEqual([
      'name',
      'topic',
    ]);
    const json = exportTemplates([tpl()]);
    const res = importTemplates([], json, 1000);
    expect(res.error).toBeUndefined();
    expect(res.added).toBe(1);
    expect(res.templates[0].name).toBe('Summarise');
    expect(res.templates[0].body).toContain('{{topic}}');

    expect(importTemplates([], 'not json', 1).error).toContain('JSON');
    expect(importTemplates([], '{"nope":1}', 1).error).toContain('list');
    const junk = importTemplates([], '[42, {"name":"Ok","body":"B"}, {"x":1}]', 7);
    expect(junk.added).toBe(1);
  });
});

describe('slash matching', () => {
  const list = [tpl(), tpl({ id: 't2', name: 'Translate', body: 'Translate to Hindi.' })];

  it('matches builtins and templates by prefix/name', () => {
    expect(matchingCommands('hello', list)).toBeNull();
    const clear = matchingCommands('/cl', list) ?? [];
    expect(clear.map(c => c.label)).toContain('clear draft');
    const sum = matchingCommands('/sum', list) ?? [];
    expect(sum.some(c => c.kind === 'template')).toBe(true);
    const all = matchingCommands('/', list) ?? [];
    expect(all.length).toBeGreaterThanOrEqual(6);
  });

  it('strips the command token and inserts templates into the draft', () => {
    expect(draftWithoutCommand('/send hello there')).toBe('hello there');
    expect(draftWithoutCommand('/send')).toBe('');
    expect(insertTemplate('/summarise', 'Body text')).toBe('Body text');
    expect(insertTemplate('/summarise extra note', 'Body')).toBe(
      'extra note\n\nBody',
    );
  });
});

function findInput(tree: Json): Json | null {
  let found: Json | null = null;
  (function walk(current: Json) {
    if (found || !current || typeof current !== 'object') return;
    if (Array.isArray(current)) {
      current.forEach(walk);
      return;
    }
    if (
      current.props?.accessibilityLabel === 'Message' &&
      typeof current.props?.onChangeText === 'function'
    ) {
      found = current;
      return;
    }
    walk(current.children);
  })(tree);
  return found;
}

describe('slash commands in the chat', () => {
  const store = new Map<string, string>();

  beforeEach(() => {
    store.clear();
    const mock = AsyncStorage as unknown as Record<string, jest.Mock>;
    mock.getItem.mockImplementation(async (k: string) => store.get(k) ?? null);
    mock.setItem.mockImplementation(async (k: string, v: string) => {
      store.set(k, v);
    });
    mock.removeItem.mockImplementation(async (k: string) => {
      store.delete(k);
    });
    store.set(
      'phoneai.templates.v1',
      JSON.stringify([
        {
          id: 't1',
          name: 'Summarise',
          body: 'Summarise {{topic}} in three lines.',
          createdAt: 10,
        },
      ]),
    );
  });

  const localModel: ModelEntry = {
    id: 'fake/text@x.gguf',
    name: 'Fake Text 3B',
    repo: 'fake/text',
    file: 'x.gguf',
    params: '3B',
    quant: 'Q4_K_M',
    family: 'Fake',
    license: 'MIT',
    uncensored: false,
  };

  async function renderChat() {
    const api: { current?: ReturnType<typeof useApp> } = {};
    function Probe() {
      api.current = useApp();
      return null;
    }
    const rendered = await render(
      <AppProvider>
        <Probe />
        <ThemeProvider>
          <ChatScreen />
        </ThemeProvider>
      </AppProvider>,
    );
    await waitFor(() => api.current?.ready === true);
    const ReactTestRenderer = require('react-test-renderer');
    await ReactTestRenderer.act(async () => {
      await api.current!.selectModel(localModel);
    });
    await flush();
    return { ...rendered, api };
  }

  function messageCount(api: { current?: ReturnType<typeof useApp> }) {
    return (api.current?.conversations ?? []).flatMap(c => c.messages)
      .length;
  }

  it('shows chips, sends nothing while typing, and clear empties the draft', async () => {
    const { tree, api } = await renderChat();
    const before = messageCount(api);
    const input = findInput(tree.toJSON());
    expect(input).toBeTruthy();
    input!.props.onChangeText('/cl');
    await flush();
    expect(findByLabel(tree.toJSON(), 'Use slash command clear draft')).toBeTruthy();
    expect(messageCount(api)).toBe(before);

    await press(findByLabel(tree.toJSON(), 'Use slash command clear draft'));
    await flush();
    expect(findInput(tree.toJSON())?.props.value ?? '').toBe('');
    expect(messageCount(api)).toBe(before);
  });

  it('inserts a template into the draft without sending', async () => {
    const { tree, api } = await renderChat();
    const before = messageCount(api);
    findInput(tree.toJSON())!.props.onChangeText('/summ');
    await flush();
    await press(findByLabel(tree.toJSON(), 'Use slash command Summarise'));
    await flush();
    expect(findInput(tree.toJSON())?.props.value).toContain(
      'Summarise {{topic}}',
    );
    expect(messageCount(api)).toBe(before);
    expect(collectText(tree.toJSON()).join(' ')).not.toContain('clear draft');
  });
});
