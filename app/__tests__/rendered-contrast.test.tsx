/**
 * Contrast, checked against what actually renders.
 *
 * The token test next door proves the palette is internally consistent.
 * This one proves the screens *use* it consistently: it renders every
 * screen in both appearances and checks that any text painted with the
 * accent-on-accent colour sits on a background it can actually be read
 * against.
 *
 * It exists because the palette has two accent roles. In dark mode
 * Apple's #0A84FF is the right colour for accent *text* on a dark card
 * but the wrong colour to put white text on — only 3.7:1. A filled
 * button therefore has to use the deeper `accentFill`. This test fails
 * if a screen ever pairs `onAccent` text with a raw accent fill.
 */
import React from 'react';
import { AppProvider } from '../src/store/AppContext';
import { ThemeProvider } from '../src/theme/ThemeProvider';
import { darkTheme, lightTheme } from '../src/theme';
import { ChatScreen } from '../src/screens/ChatScreen';
import { DiscoverScreen } from '../src/screens/DiscoverScreen';
import { ModelsScreen } from '../src/screens/ModelsScreen';
import { SettingsScreen } from '../src/screens/SettingsScreen';
import { render } from '../test-utils/render';
import type { Json } from '../test-utils/render';

type Rgb = { r: number; g: number; b: number };

function parse(color: string): Rgb {
  const hex = color.trim();
  const short = /^#([0-9a-f]{3})$/i.exec(hex);
  if (short) {
    const [, rgb] = short;
    return {
      r: parseInt(rgb[0] + rgb[0], 16),
      g: parseInt(rgb[1] + rgb[1], 16),
      b: parseInt(rgb[2] + rgb[2], 16),
    };
  }
  const long = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (long) {
    return {
      r: parseInt(long[1], 16),
      g: parseInt(long[2], 16),
      b: parseInt(long[3], 16),
    };
  }
  const rgba = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(hex);
  if (rgba) {
    return {
      r: Number(rgba[1]),
      g: Number(rgba[2]),
      b: Number(rgba[3]),
      a: rgba[4] === undefined ? 1 : Number(rgba[4]),
    } as Rgb & { a: number };
  }
  throw new Error(`Unsupported colour: ${color}`);
}

function flatten(color: string, backdrop: string): Rgb {
  const fg = parse(color) as Rgb & { a?: number };
  const bg = parse(backdrop);
  const alpha = fg.a === undefined ? 1 : fg.a;
  return {
    r: fg.r * alpha + bg.r * (1 - alpha),
    g: fg.g * alpha + bg.g * (1 - alpha),
    b: fg.b * alpha + bg.b * (1 - alpha),
  };
}

function luminance({ r, g, b }: Rgb): number {
  const channel = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrast(foreground: string, background: string): number {
  const fg = luminance(flatten(foreground, background));
  const bg = luminance(flatten(background, background));
  return (Math.max(fg, bg) + 0.05) / (Math.min(fg, bg) + 0.05);
}

type Style = { color?: string; backgroundColor?: string };

function styleOf(node: Json): Style {
  const style = node.props?.style;
  if (!style || typeof style !== 'object') return {};
  const flat = Array.isArray(style) ? Object.assign({}, ...style.filter(Boolean)) : style;
  return flat as Style;
}

function children(node: Json): Json[] {
  return Array.isArray(node.children) ? (node.children as Json[]) : [];
}

function alphaOf(color: string): number {
  const rgba = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,\s*([\d.]+)\s*\)$/i.exec(color);
  return rgba ? Number(rgba[4]) : 1;
}

/**
 * The colour actually painted behind `node`.
 *
 * Several surfaces are translucent — the sunken search field, the
 * accent wash — so the nearest painted ancestor is not enough: a wash
 * only means something once it is composited over whatever is beneath
 * it. This walks the ancestor chain, starts from the outermost opaque
 * background, and composites each translucent layer over the last.
 */
function effectiveBackground(node: Json, root: Json, fallback: string): string {
  const parents = new Map<Json, Json>();
  const build = (current: Json) => {
    for (const child of children(current)) {
      if (typeof child !== 'object' || child === null) continue;
      parents.set(child, current);
      build(child);
    }
  };
  build(root);

  const layers: string[] = [];
  let current: Json | undefined = node;
  while (current) {
    const bg = styleOf(current).backgroundColor;
    if (bg) layers.push(bg);
    current = parents.get(current);
  }
  if (layers.length === 0) return fallback;

  // Outermost first.
  layers.reverse();

  // The outermost opaque layer is the base; if every layer is
  // translucent, the page canvas sits underneath them all.
  const opaqueIndex = layers.findIndex((layer) => alphaOf(layer) >= 1);
  let result = opaqueIndex >= 0 ? layers[opaqueIndex] : fallback;
  for (let i = opaqueIndex + 1; i < layers.length; i += 1) {
    const { r, g, b } = flatten(layers[i], result);
    result = `rgb(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)})`;
  }
  return result;
}

const SCREENS: Array<[string, () => React.ReactElement]> = [
  ['Chat', () => <ChatScreen />],
  ['Discover', () => <DiscoverScreen />],
  ['Models', () => <ModelsScreen />],
  ['Settings', () => <SettingsScreen />],
];

const MODES = ['light', 'dark'] as const;

describe('rendered accent contrast', () => {
  describe.each(MODES)('%s mode', (mode) => {
    it.each(SCREENS)('%s keeps accent text readable', async (name, screen) => {
      const theme = mode === 'light' ? lightTheme : darkTheme;

      const { json } = await render(
        <AppProvider>
          <ThemeProvider override={mode}>
            {screen()}
          </ThemeProvider>
        </AppProvider>,
      );

      const offenders: string[] = [];

      const walk = (node: Json) => {
        if (typeof node !== 'object' || node === null) return;
        const style = styleOf(node);
        // White text on a filled accent surface is the pattern to police.
        if (style.color && style.color.toUpperCase() === '#FFFFFF') {
          const bg = effectiveBackground(node, json, theme.canvas);
          const ratio = contrast(style.color, bg);
          if (ratio < 4.5) {
            offenders.push(`${name}: white on ${bg} is ${ratio.toFixed(2)}:1`);
          }
        }
        for (const child of children(node)) walk(child);
      };
      walk(json);

      expect(offenders).toEqual([]);
    });
  });
});
