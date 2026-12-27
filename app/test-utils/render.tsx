import React from 'react';
import ReactTestRenderer from 'react-test-renderer';

/**
 * Helpers for the component tests.
 *
 * Why the JSON tree and not `tree.root`:
 *
 * React 19's test renderer keeps the root fiber in a variable that is
 * swapped while a concurrent render is in flight. Reading `.root` during
 * that window throws
 *
 *     Can't access .root on unmounted test renderer
 *
 * which is exactly the kind of failure that only shows up on a loaded
 * machine — a CI runner under pressure, a phone-grade laptop — and never
 * on a quiet one. `toJSON()` reads the *committed* host tree, so it is
 * always safe.
 *
 * Pressing is done through the host node's `onClick`, which React
 * Native's pressability wires straight to the component's `onPress`.
 * That path is stable and does not depend on the fiber tree at all.
 */

export type Json = any;

/**
 * Every tree made by `render`, so it can be unmounted when the test
 * that made it ends.
 *
 * This is correctness, not tidiness. A screen that debounces its
 * search, and a provider that loads its settings, both have work in
 * flight when the test finishes. Nothing unmounts them, so their
 * effects are never cleaned up: the debounce timer keeps running, its
 * callback fires after the Jest environment has already been torn
 * down, and the suite fails with
 *
 *     You are trying to `import` a file after the Jest environment has
 *     been torn down
 *
 * which says nothing about what actually went wrong. Unmounting runs
 * the cleanups, so the work is cancelled instead of escaping.
 */
const mounted = new Set<ReactTestRenderer.ReactTestRenderer>();

afterEach(() => {
  for (const tree of mounted) {
    try {
      // Deliberately not wrapped in `act()`. `act()` flushes React's
      // work queue until it is empty, and if the app schedules more work
      // as it goes, that loop never ends and the test times out with
      // nothing to show for it. Unmounting is enough: it runs the
      // effect cleanups, which is the point.
      tree.unmount();
    } catch {
      // A tree that was already unmounted has nothing left to clean up.
    }
  }
  mounted.clear();
});

/** Let pending microtasks and timers run. */
export async function flush(rounds = 4): Promise<void> {
  for (let i = 0; i < rounds; i += 1) {
    // eslint-disable-next-line no-await-in-loop
    await new Promise<void>(resolve => setTimeout(resolve, 0));
  }
}

/**
 * Wait until a condition holds.
 *
 * A fixed sleep is a race: on a loaded machine — a CI runner under
 * pressure — the work being waited for may not have finished when the
 * sleep ends, and the test then asserts against a tree that is not
 * ready. Polling for the condition removes the race.
 *
 * @param condition what to wait for
 * @param timeout   how long to wait before giving up
 * @param interval  how long to wait between checks
 */
export async function waitFor(
  condition: () => boolean,
  {
    timeout = 4000,
    interval = 5,
  }: { timeout?: number; interval?: number } = {},
): Promise<void> {
  const deadline = Date.now() + timeout;

  while (Date.now() < deadline) {
    if (condition()) return;
    // eslint-disable-next-line no-await-in-loop
    await new Promise<void>(resolve => setTimeout(resolve, interval));
  }

  if (!condition()) {
    throw new Error('waitFor: the condition was not met in time');
  }
}

/**
 * Wait until the tree shows some text.
 *
 * React only commits work that happened inside `act()`, so a state
 * update that arrives from a promise — a model loading, a download
 * finishing — is not on the tree until the test flushes it. The flush
 * and the check are therefore in the same loop: check, act, check.
 */
export async function waitForText(
  tree: ReactTestRenderer.ReactTestRenderer,
  text: string,
  { timeout = 4000 }: { timeout?: number } = {},
): Promise<void> {
  const deadline = Date.now() + timeout;

  while (Date.now() < deadline) {
    if (collectText(tree.toJSON()).join(' ').includes(text)) return;

    // eslint-disable-next-line no-await-in-loop
    await ReactTestRenderer.act(async () => {
      await flush(1);
    });
  }

  if (!collectText(tree.toJSON()).join(' ').includes(text)) {
    throw new Error(
      `waitForText: "${text}" never appeared. The tree showed: ` +
        collectText(tree.toJSON()).join(' | '),
    );
  }
}

/**
 * A cheap fingerprint of the committed tree.
 *
 * The JSON tree carries React context objects, which are circular, so
 * it cannot be stringified. This walks the shape instead: node types,
 * the text they show and their accessibility state.
 */
function fingerprint(node: Json): string {
  const parts: string[] = [];

  (function walk(current: Json) {
    if (current == null) return;
    if (typeof current === 'string') {
      parts.push(`t:${current}`);
      return;
    }
    if (typeof current === 'number') {
      parts.push(`n:${current}`);
      return;
    }
    if (Array.isArray(current)) {
      current.forEach(walk);
      return;
    }
    if (typeof current !== 'object') return;

    parts.push(String(current.type ?? '?'));
    const state = current.props?.accessibilityState;
    if (state?.selected != null) parts.push(`s:${state.selected}`);
    (current.children ?? []).forEach(walk);
  })(node);

  return parts.join('|');
}

/**
 * Create a tree and register it for cleanup.
 *
 * Tests that need their own settling logic use this and drive the tree
 * themselves; everything else uses `render`.
 */
export async function mount(
  element: React.ReactElement,
): Promise<ReactTestRenderer.ReactTestRenderer> {
  let tree!: ReactTestRenderer.ReactTestRenderer;

  await ReactTestRenderer.act(async () => {
    tree = ReactTestRenderer.create(element);
  });
  mounted.add(tree);

  return tree;
}

/**
 * Render `element` and let the effects settle.
 *
 * Waiting is not a fixed sleep: the tree is polled until React has
 * actually committed it. A fixed delay is a race — on a loaded machine
 * the commit can land after the delay, and the test then asserts
 * against an empty tree. Polling for the commit removes the race.
 *
 * The tree is returned so a test can look at the committed JSON after
 * every interaction.
 */
export async function render(
  element: React.ReactElement,
): Promise<{ tree: ReactTestRenderer.ReactTestRenderer; json: Json }> {
  const tree = await mount(element);

  // Effects run after the first commit and schedule more work, so the
  // tree is polled until it stops changing.
  let previous = '';
  for (let attempt = 0; attempt < 20; attempt += 1) {
    // eslint-disable-next-line no-await-in-loop
    await ReactTestRenderer.act(async () => {
      await flush();
    });

    const json = tree.toJSON();
    const current = fingerprint(json);

    if (json != null && current === previous) break;
    previous = current;
  }

  return { tree, json: tree.toJSON() };
}

/** Every string rendered anywhere in a JSON tree. */
export function collectText(node: Json): string[] {
  if (node == null) return [];
  if (typeof node === 'string') return [node];
  if (typeof node === 'number') return [String(node)];
  if (Array.isArray(node)) return node.flatMap(collectText);
  return collectText(node.children);
}

/** Every accessibility label rendered anywhere in a JSON tree. */
export function collectLabels(node: Json): string[] {
  if (node == null) return [];
  if (Array.isArray(node)) return node.flatMap(collectLabels);
  if (typeof node !== 'object') return [];

  const own = node.props?.accessibilityLabel;
  const here = typeof own === 'string' ? [own] : [];
  return here.concat(collectLabels(node.children));
}

/** The strings rendered *inside* a node, without the node's siblings. */
function ownText(node: Json): string[] {
  if (node == null) return [];
  if (typeof node === 'string') return [node];
  if (typeof node === 'number') return [String(node)];
  if (Array.isArray(node)) return node.flatMap(ownText);
  return ownText(node.children);
}

type Match = { node: Json; depth: number };

/**
 * The pressable whose rendered text is exactly `text`.
 *
 * A pressable is a host node carrying `onClick`. When pressables are
 * nested, the innermost one wins, so the match is the smallest control
 * that shows the label rather than a container around it.
 */
export function findPressableByText(node: Json, text: string): Json | null {
  const matches: Match[] = [];

  (function walk(current: Json, depth: number) {
    if (!current || typeof current !== 'object') return;
    if (Array.isArray(current)) {
      current.forEach(child => walk(child, depth));
      return;
    }
    if (typeof current.props?.onClick === 'function') {
      const strings = ownText(current);
      if (strings.length === 1 && strings[0] === text) {
        matches.push({ node: current, depth });
      }
    }
    ((current.children ?? []) as Json[]).forEach(child =>
      walk(child, depth + 1),
    );
  })(node, 0);

  if (matches.length === 0) return null;
  return matches.reduce((a, b) => (b.depth > a.depth ? b : a)).node;
}

/** The node carrying the given accessibility label. */
export function findByLabel(node: Json, label: string): Json | null {
  if (!node || typeof node !== 'object') return null;
  if (Array.isArray(node)) {
    for (const child of node as Json[]) {
      const found = findByLabel(child, label);
      if (found) return found;
    }
    return null;
  }
  if (node.props?.accessibilityLabel === label) return node;
  return findByLabel(node.children, label);
}

/**
 * Press a node.
 *
 * The event shape is the one React Native's pressability expects: the
 * click handler ignores the event when `currentTarget` and `target`
 * differ, and it skips pointer-sourced clicks.
 */
export async function press(node: Json): Promise<void> {
  const target = {
    measure: () => ({ x: 0, y: 0, width: 10, height: 10 }),
  };
  const event = {
    nativeEvent: {},
    currentTarget: target,
    target,
    persist: () => {},
    stopPropagation: () => {},
  };

  await ReactTestRenderer.act(async () => {
    node.props.onClick(event);
  });
}

/** Whether a pressable reports itself as selected. */
export function isSelected(node: Json): boolean | undefined {
  return node?.props?.accessibilityState?.selected;
}
