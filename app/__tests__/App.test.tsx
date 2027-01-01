/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import { BackHandler } from 'react-native';
import App from '../App';
import {
  findByLabel,
  mount,
  press,
  waitFor,
} from '../test-utils/render';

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

function findCloudModal(node: any): any {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findCloudModal(child);
      if (found) return found;
    }
    return null;
  }
  if (
    node.props?.animationType === 'none' &&
    node.props?.statusBarTranslucent &&
    typeof node.props?.onRequestClose === 'function'
  ) {
    return node;
  }
  return findCloudModal(node.children);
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
    collectText(tree.toJSON()).includes(
      'YOUR AI. YOUR MODELS. YOUR RULES.',
    ),
  );

  return tree.toJSON();
}

test('renders the app shell without crashing', async () => {
  const json = await renderApp();
  const texts = collectText(json);

  expect(texts).toContain('YOUR AI. YOUR MODELS. YOUR RULES.');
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
  expect(texts).toContain('YOUR AI. YOUR MODELS. YOUR RULES.');
});

test('the conversation drawer is mounted on a phone, not only on a tablet', async () => {
  const labels = collectLabels(await renderApp());

  // The drawer used to be rendered only in the "wide" branch, so the menu
  // button in the header did nothing on a phone. The sidebar is a modal, and
  // its content is only mounted once it is visible — but the button that
  // opens it has to be there and it has to have a label.
  expect(labels).toContain('Open menu');
});

test('Back moves one step through focused Settings', async () => {
  const tree = await mount(<App />);
  await waitFor(() =>
    collectText(tree.toJSON()).includes(
      'YOUR AI. YOUR MODELS. YOUR RULES.',
    ),
  );

  await press(findByLabel(tree.toJSON(), 'Persona settings')!);
  await waitFor(() =>
    collectLabels(tree.toJSON()).includes('Back to Settings'),
  );

  await press(findByLabel(tree.toJSON(), 'Back to Settings')!);
  await waitFor(() =>
    collectLabels(tree.toJSON()).includes('Back to chat'),
  );
  expect(collectText(tree.toJSON())).toContain('Assistant');

  await press(findByLabel(tree.toJSON(), 'Back to chat')!);
  await waitFor(() =>
    collectText(tree.toJSON()).includes(
      'YOUR AI. YOUR MODELS. YOUR RULES.',
    ),
  );
  expect(collectLabels(tree.toJSON())).not.toContain('Back to chat');
});

test('Back returns from provider detail to the provider list first', async () => {
  const tree = await mount(<App />);
  await waitFor(() =>
    collectText(tree.toJSON()).includes(
      'YOUR AI. YOUR MODELS. YOUR RULES.',
    ),
  );

  // Open Settings home, then the cloud-provider overlay.
  await press(findByLabel(tree.toJSON(), 'Persona settings')!);
  await waitFor(() =>
    collectLabels(tree.toJSON()).includes('Back to Settings'),
  );
  await press(findByLabel(tree.toJSON(), 'Back to Settings')!);
  await waitFor(() =>
    collectLabels(tree.toJSON()).includes('Back to chat'),
  );
  await press(findByLabel(tree.toJSON(), 'API providers')!);
  await waitFor(() =>
    collectLabels(tree.toJSON()).includes('Back to Settings'),
  );

  await press(findByLabel(tree.toJSON(), 'OpenAI')!);
  await waitFor(() =>
    collectLabels(tree.toJSON()).includes('Back to API providers'),
  );
  await press(findByLabel(tree.toJSON(), 'Back to API providers')!);
  await waitFor(() =>
    collectText(tree.toJSON()).includes('Connected providers'),
  );

  // The next Back returns to Settings, not directly to chat.
  await press(findByLabel(tree.toJSON(), 'Back to Settings')!);
  await waitFor(() =>
    collectLabels(tree.toJSON()).includes('Back to chat'),
  );
  expect(collectText(tree.toJSON())).toContain('Assistant');
});

test('Settings search opens the provider editor through the real route stack', async () => {
  const tree = await mount(<App />);
  await waitFor(() =>
    collectText(tree.toJSON()).includes(
      'YOUR AI. YOUR MODELS. YOUR RULES.',
    ),
  );

  await press(findByLabel(tree.toJSON(), 'Open menu')!);
  await press(findByLabel(tree.toJSON(), 'Settings')!);
  await waitFor(() =>
    collectLabels(tree.toJSON()).includes('Search settings'),
  );

  const search = findByLabel(tree.toJSON(), 'Search settings')!;
  await ReactTestRenderer.act(async () => {
    search.props.onChangeText('API providers');
  });
  await waitFor(() =>
    collectLabels(tree.toJSON()).includes('API providers'),
  );
  await press(findByLabel(tree.toJSON(), 'API providers')!);
  await waitFor(() =>
    collectText(tree.toJSON()).includes('Available providers'),
  );

  await press(findByLabel(tree.toJSON(), 'OpenAI')!);
  await waitFor(() =>
    collectLabels(tree.toJSON()).includes('OpenAI API key'),
  );
});

test('native cloud modal Back consumes provider detail and provider list', async () => {
  const tree = await mount(<App />);
  await waitFor(() =>
    collectText(tree.toJSON()).includes(
      'YOUR AI. YOUR MODELS. YOUR RULES.',
    ),
  );

  await press(findByLabel(tree.toJSON(), 'Open menu')!);
  await press(findByLabel(tree.toJSON(), 'Settings')!);
  await waitFor(() =>
    collectLabels(tree.toJSON()).includes('Search settings'),
  );
  await press(findByLabel(tree.toJSON(), 'API providers')!);
  await waitFor(() =>
    collectText(tree.toJSON()).includes('Available providers'),
  );
  await press(findByLabel(tree.toJSON(), 'OpenAI')!);
  await waitFor(() =>
    collectLabels(tree.toJSON()).includes('OpenAI API key'),
  );

  const requestBack = async () => {
    const modal = findCloudModal(tree.toJSON());
    expect(modal).toBeTruthy();
    await ReactTestRenderer.act(async () => {
      modal.props.onRequestClose();
    });
  };

  await requestBack();
  await waitFor(() =>
    collectText(tree.toJSON()).includes('Connected providers'),
  );
  expect(collectLabels(tree.toJSON())).not.toContain(
    'Back to API providers',
  );
  expect(findCloudModal(tree.toJSON())).toBeTruthy();

  await requestBack();
  await waitFor(() => findCloudModal(tree.toJSON()) == null);
  expect(collectLabels(tree.toJSON())).toContain('Search settings');
  expect(collectLabels(tree.toJSON())).toContain('Back to chat');
});

test('Android hardware Back consumes one navigation step', async () => {
  const addListener = jest.spyOn(BackHandler, 'addEventListener');
  const tree = await mount(<App />);
  await waitFor(() =>
    collectText(tree.toJSON()).includes(
      'YOUR AI. YOUR MODELS. YOUR RULES.',
    ),
  );
  await press(findByLabel(tree.toJSON(), 'Persona settings')!);
  await waitFor(() =>
    collectLabels(tree.toJSON()).includes('Back to Settings'),
  );

  const back = addListener.mock.calls
    .filter(call => call[0] === 'hardwareBackPress')
    .at(-1)?.[1] as (() => boolean) | undefined;
  expect(back).toBeDefined();

  await ReactTestRenderer.act(async () => {
    back!();
  });
  await waitFor(() =>
    collectLabels(tree.toJSON()).includes('Back to chat'),
  );
  expect(collectText(tree.toJSON())).toContain('Assistant');

  const nextBack = addListener.mock.calls
    .filter(call => call[0] === 'hardwareBackPress')
    .at(-1)?.[1] as (() => boolean) | undefined;
  await ReactTestRenderer.act(async () => {
    nextBack!();
  });
  await waitFor(() =>
    collectText(tree.toJSON()).includes(
      'YOUR AI. YOUR MODELS. YOUR RULES.',
    ),
  );
  addListener.mockRestore();
});
