/**
 * @format
 */

import React from 'react';
import App from '../App';
import { mount, waitFor } from '../test-utils/render';

/** Collect every string rendered anywhere in the tree. */
function collectText(node: any): string[] {
  if (node == null) return [];
  if (typeof node === 'string') return [node];
  if (typeof node === 'number') return [String(node)];
  if (Array.isArray(node)) return node.flatMap(collectText);
  return collectText(node.children);
}

/** Collect every accessibility label rendered anywhere in the tree. */
function collectLabels(node: any): string[] {
  if (node == null) return [];
  if (Array.isArray(node)) return node.flatMap(collectLabels);
  if (typeof node !== 'object') return [];
  const own = node.props?.accessibilityLabel;
  const here = typeof own === 'string' ? [own] : [];
  return here.concat(collectLabels(node.children));
}

/**
 * Render the app and let its async bootstrap settle.
 *
 * `mount` registers the tree so it is unmounted when the test ends.
 * Without that, the app keeps running after the test file is over: its
 * timers fire against a Jest environment that has already been torn
 * down, and the suite fails with an error that says nothing about the
 * timer that caused it.
 */
async function renderApp() {
  const tree = await mount(<App />);

  // Let the async bootstrap (settings + conversations + device probe)
  // settle. It is polled for rather than slept through: on a loaded
  // machine a fixed wait ends before the bootstrap has, and the test
  // then asserts against a tree that is not ready.
  await waitFor(() =>
    collectText(tree.toJSON()).includes('What can I help with?'),
  );

  return tree.toJSON();
}

test('renders the app shell without crashing', async () => {
  const json = await renderApp();
  const texts = collectText(json);

  expect(texts).toContain('What can I help with?');
  expect(texts).toContain('Evorez Ai');
  const labels = collectLabels(json);
  expect(labels).toContain('Open menu');
  expect(labels).toContain('Find in this chat');
  expect(labels).toContain('Persona settings');
  expect(labels).not.toContain('OpenAI connector settings');
  expect(texts).not.toContain('MCP connectors');
  expect(labels).not.toContain('Chat controls');
  expect(labels).not.toContain('Search models');
});

test('keeps Models and Discover as one section', async () => {
  const texts = collectText(await renderApp());

  // Discover used to be a tab of its own. It is now part of Models, so
  // the tab bar carries one fewer item and there is no separate screen.
  expect(texts).not.toContain('Discover');
});

test('renders without a model selected and without crashing', async () => {
  const texts = collectText(await renderApp());

  // With no model loaded the header falls back to the app name.
  expect(texts).toContain('Evorez Ai');
  expect(texts).toContain('What can I help with?');
});

test('the conversation drawer is mounted on a phone, not only on a tablet', async () => {
  const labels = collectLabels(await renderApp());

  // The drawer used to be rendered only in the "wide" branch, so the menu
  // button in the header did nothing on a phone. The sidebar is a modal, and
  // its content is only mounted once it is visible — but the button that
  // opens it has to be there and it has to have a label.
  expect(labels).toContain('Open menu');
});
