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
  expect(texts).toContain('No model selected');
});
