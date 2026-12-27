/**
 * The iOS palette is copied from Apple's system colours, and Apple ships a
 * few of them below the WCAG AA 4.5:1 floor for small text. This app is
 * held to 4.5:1, so the theme raises those opacities. This test locks the
 * floor in place: if someone "corrects" a colour back to Apple's value,
 * this fails rather than quietly shipping unreadable text.
 */

import { darkTheme, lightTheme } from '../src/theme';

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

/** Flattens a possibly translucent colour onto an opaque backdrop. */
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
  const lighter = Math.max(fg, bg);
  const darker = Math.min(fg, bg);
  return (lighter + 0.05) / (darker + 0.05);
}

const AA = 4.5;

describe('theme contrast', () => {
  describe.each([
    ['light', lightTheme],
    ['dark', darkTheme],
  ])('%s theme', (_name, theme) => {
    it('keeps body text above the 4.5:1 floor on every surface', () => {
      const surfaces = [theme.canvas, theme.grouped, theme.surface, theme.surfaceRaised];
      for (const surface of surfaces) {
        expect({ surface, ratio: contrast(theme.ink, surface) }).toMatchObject({
          ratio: expect.any(Number),
        });
        expect(contrast(theme.ink, surface)).toBeGreaterThanOrEqual(AA);
        expect(contrast(theme.inkSoft, surface)).toBeGreaterThanOrEqual(AA);
        expect(contrast(theme.inkFaint, surface)).toBeGreaterThanOrEqual(AA);
      }
    });

    it('keeps text on filled accent surfaces above the 4.5:1 floor', () => {
      expect(contrast(theme.onAccent, theme.accentFill)).toBeGreaterThanOrEqual(AA);
    });

    it('keeps accent text on canvas above the 4.5:1 floor', () => {
      expect(contrast(theme.accent, theme.canvas)).toBeGreaterThanOrEqual(AA);
      expect(contrast(theme.accent, theme.grouped)).toBeGreaterThanOrEqual(AA);
      expect(contrast(theme.accent, theme.surface)).toBeGreaterThanOrEqual(AA);
      expect(contrast(theme.accent, theme.surfaceRaised)).toBeGreaterThanOrEqual(AA);
    });
  });

  it('uses the accent tokens from the Apple design skill', () => {
    // The skill splits the accent in two: `--accent-text` for blue that
    // has to be read, `--accent-fill` for the solid fill under white
    // text. Apple's own #007AFF only reaches 4.0:1 as text on white and
    // 3.7:1 under white text in dark mode, so neither role can use it.
    expect(lightTheme.accent).toBe('#0062CE');
    expect(lightTheme.accentFill).toBe('#0071EC');
    expect(darkTheme.accent).toBe('#3F9EFF');
    expect(darkTheme.accentFill).toBe('#0974DF');
  });

  it('keeps the semantic colours readable as text', () => {
    // danger, warning and ember are painted as text in the app, so they
    // have to clear the same floor as everything else.
    for (const surface of [lightTheme.canvas, lightTheme.grouped, lightTheme.surface]) {
      expect(contrast(lightTheme.danger, surface)).toBeGreaterThanOrEqual(AA);
      expect(contrast(lightTheme.warning, surface)).toBeGreaterThanOrEqual(AA);
      expect(contrast(lightTheme.ember, surface)).toBeGreaterThanOrEqual(AA);
    }
    for (const surface of [darkTheme.canvas, darkTheme.surface]) {
      expect(contrast(darkTheme.danger, surface)).toBeGreaterThanOrEqual(AA);
      expect(contrast(darkTheme.warning, surface)).toBeGreaterThanOrEqual(AA);
      expect(contrast(darkTheme.ember, surface)).toBeGreaterThanOrEqual(AA);
    }
  });
});
