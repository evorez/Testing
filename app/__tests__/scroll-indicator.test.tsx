/**
 * The scroll indicator.
 *
 * On a phone this was a real, visible thing: a solid grey bar standing
 * on the edge of the screen, next to the content, in a screenshot that
 * came back from the device. It was the Android framework's own scroll
 * indicator — the same grey, the same shape, the same 55-point height,
 * mirrored to the other side on one screen and not on the next.
 *
 * iOS's indicator is a translucent overlay that fades away a moment
 * after the scroll stops. A solid bar that never fades does not belong
 * in an app that is trying to look like an iPhone, so every scrollable
 * screen turns it off.
 *
 * The modals already did this; these tests make sure the screens do
 * not quietly go back to showing one.
 */

import React from 'react';
import { AppProvider } from '../src/store/AppContext';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { ChatScreen } from '../src/screens/ChatScreen';
import { ModelsScreen } from '../src/screens/ModelsScreen';
import { SettingsScreen } from '../src/screens/SettingsScreen';
import { render, type Json } from '../test-utils/render';

function wrap(element: React.ReactElement) {
  return (
    <AppProvider>
      <ThemeProvider override="dark" material="solid">
        {element}
      </ThemeProvider>
    </AppProvider>
  );
}

/** Every scrollable in the tree, with the indicator setting. */
function scrollers(node: Json): Array<{ indicator: unknown }> {
  const found: Array<{ indicator: unknown }> = [];

  (function walk(current: Json) {
    if (current == null) return;
    if (typeof current !== 'object') return;
    if (Array.isArray(current)) {
      current.forEach(walk);
      return;
    }

    const props = current.props ?? {};
    // A scroll view is anything that says it scrolls.
    const scrolls =
      props.horizontal !== undefined ||
      props.contentContainerStyle !== undefined ||
      props.onContentSizeChange !== undefined ||
      props.refreshControl !== undefined;

    if (scrolls) {
      found.push({ indicator: props.showsVerticalScrollIndicator });
    }

    walk(current.children);
  })(node);

  return found;
}

describe('the scroll indicator', () => {
  it('is off on the chat screen', async () => {
    const { tree } = await render(wrap(<ChatScreen />));

    const list = scrollers(tree.toJSON());
    expect(list.length).toBeGreaterThan(0);
    for (const entry of list) {
      expect(entry.indicator).toBe(false);
    }
  });

  it('is off on the settings screen', async () => {
    const { tree } = await render(wrap(<SettingsScreen />));

    const list = scrollers(tree.toJSON());
    expect(list.length).toBeGreaterThan(0);
    for (const entry of list) {
      expect(entry.indicator).toBe(false);
    }
  });

  it('is off on the models screen', async () => {
    const { tree } = await render(wrap(<ModelsScreen />));

    const list = scrollers(tree.toJSON());
    expect(list.length).toBeGreaterThan(0);
    for (const entry of list) {
      expect(entry.indicator).toBe(false);
    }
  });
});
