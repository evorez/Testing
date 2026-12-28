/**
 * Drawer conversation search (V2 section 24 / EV-REQ-040).
 * Typing filters by title live; no match says so honestly instead
 * of showing an empty list that looks broken.
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { render, collectText, type Json } from '../test-utils/render';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { Drawer } from '../src/components/Drawer';

const CONVS = [
  { id: 'c1', title: 'Alpha chat', updatedAt: 3 },
  { id: 'c2', title: 'Beta chat', updatedAt: 2 },
  { id: 'c3', title: 'Alphabet soup', updatedAt: 1 },
];

function findSearch(tree: Json): Json | null {
  let found: Json | null = null;
  (function walk(current: Json) {
    if (found || !current || typeof current !== 'object') return;
    if (Array.isArray(current)) {
      current.forEach(walk);
      return;
    }
    if (
      current.props?.accessibilityLabel === 'Search chats' &&
      typeof current.props?.onChangeText === 'function'
    ) {
      found = current;
      return;
    }
    walk(current.children);
  })(tree);
  return found;
}

async function renderDrawer() {
  return render(
    <ThemeProvider override="light" material="solid">
      <Drawer
        visible
        conversations={CONVS}
        activeId="c1"
        onSelect={() => {}}
        onClose={() => {}}
        onNewChat={() => {}}
      />
    </ThemeProvider>,
  );
}

describe('drawer search', () => {
  it('shows every chat before typing', async () => {
    const { tree } = await renderDrawer();
    const text = collectText(tree.toJSON());
    expect(text).toContain('Alpha chat');
    expect(text).toContain('Beta chat');
    expect(text).toContain('Alphabet soup');
  });

  it('filters by title as you type', async () => {
    const { tree } = await renderDrawer();
    const search = findSearch(tree.toJSON());
    expect(search).toBeTruthy();

    await ReactTestRenderer.act(async () => {
      search!.props.onChangeText('alpha');
    });
    const text = collectText(tree.toJSON());
    expect(text).toContain('Alpha chat');
    expect(text).toContain('Alphabet soup');
    expect(text).not.toContain('Beta chat');
  });

  it('says so plainly when nothing matches', async () => {
    const { tree } = await renderDrawer();
    const search = findSearch(tree.toJSON());
    await ReactTestRenderer.act(async () => {
      search!.props.onChangeText('zzzz');
    });
    const joined = collectText(tree.toJSON()).join(' ');
    expect(joined).toContain('No chats match');
    expect(joined).toContain('zzzz');
    expect(collectText(tree.toJSON())).not.toContain('Alpha chat');
  });
});
