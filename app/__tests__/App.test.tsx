/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';

/** Collect every string rendered anywhere in the tree. */
function collectText(node: any): string[] {
  if (node == null) return [];
  if (typeof node === 'string') return [node];
  if (typeof node === 'number') return [String(node)];
  if (Array.isArray(node)) return node.flatMap(collectText);
  return collectText(node.children);
}

test('renders the app shell without crashing', async () => {
  let tree: ReactTestRenderer.ReactTestRenderer | undefined;

  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(<App />);
  });

  // Let the async bootstrap (settings + conversations + device probe) settle.
  await ReactTestRenderer.act(async () => {
    await new Promise<void>(resolve => setTimeout(resolve, 50));
  });

  const texts = collectText(tree!.toJSON());

  expect(texts).toContain('Your own AI, on your phone');
  expect(texts).toContain('Choose a model');
  expect(texts).toContain('Chat');
  expect(texts).toContain('Discover');
  expect(texts).toContain('Models');
  expect(texts).toContain('Settings');
});

test('renders without a model selected and without crashing', async () => {
  let tree: ReactTestRenderer.ReactTestRenderer | undefined;

  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(<App />);
  });
  await ReactTestRenderer.act(async () => {
    await new Promise<void>(resolve => setTimeout(resolve, 50));
  });

  const texts = collectText(tree!.toJSON());
  // With no model loaded the header falls back to the app name.
  expect(texts).toContain('Evorez Ai');
  expect(texts).toContain('Choose a model');
});

test('the conversation drawer is mounted on a phone, not only on a tablet', async () => {
  let tree: ReactTestRenderer.ReactTestRenderer | undefined;

  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(<App />);
  });
  await ReactTestRenderer.act(async () => {
    await new Promise<void>(resolve => setTimeout(resolve, 50));
  });

  // The drawer used to be rendered only in the "wide" branch, so the menu
  // button in the header did nothing on a phone. The sidebar is a modal, and
  // its content is only mounted once it is visible — but the button that
  // opens it has to be there and it has to have a label.
  const labels = collectLabels(tree!.toJSON());
  expect(labels).toContain('Open menu');
});

/** Collect every accessibility label rendered anywhere in the tree. */
function collectLabels(node: any): string[] {
  if (node == null) return [];
  if (Array.isArray(node)) return node.flatMap(collectLabels);
  if (typeof node !== 'object') return [];
  const own = node.props?.accessibilityLabel;
  const here = typeof own === 'string' ? [own] : [];
  return here.concat(collectLabels(node.children));
}
