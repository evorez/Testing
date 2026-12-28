/**
 * Answer workbench (V2 section 28 / EV-REQ-044): editable per-answer
 * documents with append-only version history. The model proposes;
 * the user disposes — nothing executes or applies itself.
 */

import React from 'react';
import {
  appendWorkbenchVersion,
  createWorkbenchDoc,
  restoreWorkbenchVersion,
  touchWorkbenchDoc,
  type WorkbenchDoc,
} from '../src/store/workbench';
import { ChatScreen } from '../src/screens/ChatScreen';
import { AppProvider, useApp } from '../src/store/AppContext';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import {
  collectText,
  findByLabel,
  flush,
  press,
  render,
  waitFor,
} from '../test-utils/render';

describe('workbench store logic', () => {
  const doc = () =>
    createWorkbenchDoc('c1', { id: 'a1', content: 'first line\nbody' }, 100, 'wb1');

  it('creates from the answer with a title from its first line', () => {
    const d = doc();
    expect(d.title).toBe('first line');
    expect(d.versions).toHaveLength(1);
    expect(d.versions[0].text).toContain('body');
  });

  it('appending unchanged text is a no-op (same object)', () => {
    const d = doc();
    expect(appendWorkbenchVersion(d, 'first line\nbody', 200)).toBe(d);
  });

  it('restore appends rather than rewrites history', () => {
    const d0 = doc();
    const d1 = appendWorkbenchVersion(d0, 'edited', 200);
    const d2 = restoreWorkbenchVersion(d1, 0, 300);
    expect(d2.versions).toHaveLength(3);
    expect(d2.versions[2].text).toBe('first line\nbody');
    expect(d2.versions[1].text).toBe('edited');
  });

  it('touch keeps newest first and caps the shelf', () => {
    const docs: WorkbenchDoc[] = [];
    for (let i = 0; i < 25; i += 1) {
      docs.unshift({ ...doc(), id: `wb${i}` });
    }
    const touched = touchWorkbenchDoc(docs, docs[10]);
    expect(touched).toHaveLength(20);
  });
});

describe('workbench in the chat render', () => {
  it('opens an answer, saves a version, restores the original', async () => {
    const api: { current?: ReturnType<typeof useApp> } = {};
    function Probe() {
      api.current = useApp();
      return null;
    }
    const { tree } = await render(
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
      const id = api.current!.startConversation();
      api.current!.selectConversation(id);
    });
    await flush();
    await ReactTestRenderer.act(async () => {
      api.current!.appendMessages([
        { id: 'u1', role: 'user', content: 'draft me a note', createdAt: 1 },
        {
          id: 'a1',
          role: 'assistant',
          content: 'Dear team, the meeting moved.',
          createdAt: 2,
        },
      ]);
    });
    await flush();

    const card = findByLabel(
      tree.toJSON(),
      'Assistant message. Long press for reply actions',
    );
    expect(card).toBeTruthy();
    await ReactTestRenderer.act(async () => {
      card!.props.onAccessibilityAction({
        nativeEvent: { actionName: 'customWorkbench' },
      });
    });
    await flush();
    const text = collectText(tree.toJSON()).join(' ');
    expect(text).toContain('Workbench — Dear team');
    expect(text).toContain('Nothing here runs or applies itself');

    const box = findByLabel(tree.toJSON(), 'Workbench text');
    expect(box).toBeTruthy();
    expect(box!.props.value).toBe('Dear team, the meeting moved.');

    await ReactTestRenderer.act(async () => {
      box!.props.onChangeText('Dear team, the meeting moved to Tuesday.');
    });
    await flush();
    await press(findByLabel(tree.toJSON(), 'Save workbench version'));
    await flush();
    expect(collectText(tree.toJSON()).join(' ')).toContain('Version 2');

    await press(findByLabel(tree.toJSON(), 'Restore version 1'));
    await flush();
    const restored = findByLabel(tree.toJSON(), 'Workbench text');
    expect(restored!.props.value).toBe('Dear team, the meeting moved.');
  });
});
