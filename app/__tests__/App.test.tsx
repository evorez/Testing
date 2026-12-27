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

  // Let the async bootstrap (settings + history + device probe) settle.
  await ReactTestRenderer.act(async () => {
    await new Promise<void>(resolve => setTimeout(resolve, 50));
  });

  const texts = collectText(tree!.toJSON());

  expect(texts).toContain('PhoneAI');
  expect(texts).toContain('Chat');
  expect(texts).toContain('Models');
  expect(texts).toContain('Settings');
  expect(texts).toContain('Fully offline AI');
});
