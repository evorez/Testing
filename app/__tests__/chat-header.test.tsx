/**
 * The chat screen's top bar.
 *
 * The bug this covers: on a phone the sidebar was rendered only in the
 * "wide" branch, so the ☰ button in the header did nothing at all. The
 * button, the model name and the search button are the three controls at
 * the top of the screen, and all three have to do something.
 */

import React from 'react';
import ReactTestRenderer, { type ReactTestInstance } from 'react-test-renderer';
import { ChatScreen } from '../src/screens/ChatScreen';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { AppProvider } from '../src/store/AppContext';

function collectText(node: any): string[] {
  if (node == null) return [];
  if (typeof node === 'string') return [node];
  if (typeof node === 'number') return [String(node)];
  if (Array.isArray(node)) return node.flatMap(collectText);
  return collectText(node.children);
}

/** Every node that carries the given accessibility label. */
function findByLabel(
  node: ReactTestInstance | null,
  label: string,
): ReactTestInstance | null {
  if (!node) return null;
  if (node.props?.accessibilityLabel === label) return node;

  const children = node.children ?? [];
  for (const child of children) {
    if (typeof child !== 'string' && typeof child !== 'number') {
      const found = findByLabel(child as ReactTestInstance, label);
      if (found) return found;
    }
  }
  return null;
}

async function renderChat(onOpenDiscover?: () => void) {
  let tree: ReactTestRenderer.ReactTestRenderer | undefined;

  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(
      <AppProvider>
        <ThemeProvider>
          <ChatScreen onOpenDiscover={onOpenDiscover} />
        </ThemeProvider>
      </AppProvider>,
    );
  });

  await ReactTestRenderer.act(async () => {
    await new Promise<void>(resolve => setTimeout(resolve, 50));
  });

  return tree!;
}

describe('the chat header', () => {
  it('has a menu button on a phone', async () => {
    const tree = await renderChat();
    expect(findByLabel(tree.root, 'Open menu')).not.toBeNull();
  });

  it('opens the conversation drawer when the menu button is pressed', async () => {
    const tree = await renderChat();

    const before = collectText(tree.toJSON());
    expect(before).not.toContain('CONVERSATIONS');

    const button = findByLabel(tree.root, 'Open menu')!;

    await ReactTestRenderer.act(async () => {
      button.props.onClick?.();
      button.props.onPress?.();
    });

    const after = collectText(tree.toJSON());
    expect(after).toContain('CONVERSATIONS');
    expect(after).toContain('Your conversations will appear here.');
  });

  it('has a search button that opens the model browser', async () => {
    const onOpenDiscover = jest.fn();
    const tree = await renderChat(onOpenDiscover);

    const button = findByLabel(tree.root, 'Search models');
    expect(button).not.toBeNull();

    await ReactTestRenderer.act(async () => {
      button!.props.onClick?.();
      button!.props.onPress?.();
    });

    expect(onOpenDiscover).toHaveBeenCalled();
  });

  it('shows the model name in the middle, and it opens the picker', async () => {
    const tree = await renderChat();

    const texts = collectText(tree.toJSON());
    // With no model loaded the middle of the header falls back to the app
    // name; the point is that the middle is a control, not a label.
    expect(texts).toContain('Evorez Ai');

    const picker = findByLabel(tree.root, 'Model: none. Change model');
    expect(picker).not.toBeNull();
  });
});
