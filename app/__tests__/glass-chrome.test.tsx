/**
 * The glass material, on the chrome that actually floats.
 *
 * Apple's rule for the iOS 26/27 material is that the blur belongs on
 * the *floating functional layer* — the tab bar, the header, the
 * composer, the sheets — and never in the content itself. A card you
 * cannot read is a worse problem than a card that is not quite glass.
 *
 * So this test checks two things: that the chrome goes translucent when
 * the glass material is chosen, and that it goes back to being opaque
 * when it is not.
 */
import React from 'react';
import { TabBar } from '../src/components/TabBar';
import { Composer } from '../src/components/Composer';
import { ChatScreen } from '../src/screens/ChatScreen';
import { AppProvider } from '../src/store/AppContext';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { render, type Json } from '../test-utils/render';

/** Every background colour painted anywhere in the tree. */
function backgrounds(node: Json): string[] {
  const found: string[] = [];

  (function walk(current: Json) {
    if (current == null) return;
    if (typeof current !== 'object') return;
    if (Array.isArray(current)) {
      current.forEach(walk);
      return;
    }
    const style = current.props?.style;
    const flat = Array.isArray(style)
      ? Object.assign({}, ...style.filter(Boolean))
      : style;
    const colour = flat?.backgroundColor;
    if (typeof colour === 'string') found.push(colour);
    ((current.children ?? []) as Json[]).forEach(child => walk(child));
  })(node);

  return found;
}

const TABS = [
  { key: 'chat', label: 'Chat', icon: 'chat' as const, accessibility: 'Chat' },
];

describe('the glass material', () => {
  it('makes the tab bar translucent', async () => {
    const { json } = await render(
      <ThemeProvider override="light" material="glass">
        <TabBar tabs={TABS} value="chat" onChange={() => {}} />
      </ThemeProvider>,
    );

    expect(backgrounds(json).some(c => c.startsWith('rgba('))).toBe(true);
  });

  it('makes the composer translucent', async () => {
    const { json } = await render(
      <ThemeProvider override="light" material="glass">
        <Composer
          value=""
          onChangeText={() => {}}
          onSend={() => {}}
          busy={false}
          placeholder="Ask anything…"
        />
      </ThemeProvider>,
    );

    expect(backgrounds(json).some(c => c.startsWith('rgba('))).toBe(true);
  });

  it('leaves the chrome opaque in the solid material', async () => {
    const { json } = await render(
      <ThemeProvider override="light" material="solid">
        <TabBar tabs={TABS} value="chat" onChange={() => {}} />
      </ThemeProvider>,
    );

    expect(backgrounds(json).some(c => c.startsWith('rgba('))).toBe(false);
  });

  it('keeps the dark appearance AMOLED under glass', async () => {
    const { json } = await render(
      <AppProvider>
        <ThemeProvider override="dark" material="glass">
          <ChatScreen />
        </ThemeProvider>
      </AppProvider>,
    );

    // The page behind the glass is still true black: the material makes
    // the chrome translucent, it does not make the panel glow.
    expect(backgrounds(json)).toContain('#000000');
  });
});
