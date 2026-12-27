/**
 * The Models tab's sort control.
 *
 * The request was for "Low RAM first" and "High RAM first" — the orders a
 * phone user actually cares about, because the first question with a local
 * model is "will this even fit on my phone".
 */

import React from 'react';
import ReactTestRenderer, { type ReactTestInstance } from 'react-test-renderer';
import { ModelsScreen } from '../src/screens/ModelsScreen';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { AppProvider } from '../src/store/AppContext';

function collectText(node: any): string[] {
  if (node == null) return [];
  if (typeof node === 'string') return [node];
  if (typeof node === 'number') return [String(node)];
  if (Array.isArray(node)) return node.flatMap(collectText);
  return collectText(node.children);
}

/** Every pressable whose rendered text matches. */
function findPressableByText(
  node: ReactTestInstance | null,
  text: string,
): ReactTestInstance | null {
  if (!node) return null;
  const children = node.children ?? [];
  if (
    node.props?.onPress &&
    collectText(node).includes(text) &&
    !node.props?.accessibilityLabel
  ) {
    // Only leaf-ish pressables; the first match wins.
    const own = collectText(node);
    if (own.length === 1 && own[0] === text) return node;
  }
  for (const child of children) {
    if (typeof child !== 'string' && typeof child !== 'number') {
      const found = findPressableByText(child as ReactTestInstance, text);
      if (found) return found;
    }
  }
  return null;
}

async function renderModels() {
  let tree: ReactTestRenderer.ReactTestRenderer | undefined;

  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(
      <AppProvider>
        <ThemeProvider>
          <ModelsScreen />
        </ThemeProvider>
      </AppProvider>,
    );
  });

  await ReactTestRenderer.act(async () => {
    await new Promise<void>(resolve => setTimeout(resolve, 50));
  });

  return tree!;
}

describe('the Models tab', () => {
  it('offers the RAM orders the user asked for', async () => {
    const tree = await renderModels();
    const texts = collectText(tree.toJSON());

    expect(texts).toContain('Low RAM first');
    expect(texts).toContain('High RAM first');
  });

  it('also offers name and downloaded-first orders', async () => {
    const tree = await renderModels();
    const texts = collectText(tree.toJSON());

    expect(texts).toContain('Name A–Z');
    expect(texts).toContain('Downloaded first');
  });

  it('marks the current order as selected', async () => {
    const tree = await renderModels();
    const button = findPressableByText(tree.root, 'High RAM first');

    expect(button).not.toBeNull();
    expect(button!.props.accessibilityState).toEqual({ selected: false });
  });

  it('switches the order when a different chip is pressed', async () => {
    const tree = await renderModels();

    const highRam = findPressableByText(tree.root, 'High RAM first')!;

    await ReactTestRenderer.act(async () => {
      highRam.props.onPress();
    });

    const after = findPressableByText(tree.root, 'High RAM first')!;
    expect(after.props.accessibilityState).toEqual({ selected: true });

    const lowRam = findPressableByText(tree.root, 'Low RAM first')!;
    expect(lowRam.props.accessibilityState).toEqual({ selected: false });
  });
});
