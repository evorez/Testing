/**
 * The iOS palette is copied from Apple's system colours, and Apple ships a
 * few of them below the WCAG AA 4.5:1 floor for small text. This app is
 * held to 4.5:1, so the theme raises those opacities. This test locks the
 * floor in place: if someone "corrects" a colour back to Apple's value,
 * this fails rather than quietly shipping unreadable text.
 */

import {
  darkTheme,
  glassTheme,
  lightTheme,
  type Theme,
} from '../src/theme';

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

function toHex({ r, g, b }: Rgb): string {
  return (
    '#' +
    [r, g, b]
      .map(v => Math.round(v).toString(16).padStart(2, '0'))
      .join('')
  );
}

/**
 * The colour a surface actually reads as.
 *
 * The glass material makes the chrome translucent, so a surface is only
 * a colour once it is on the page: a 74%-opaque white panel over the
 * light canvas is not white, it is whatever the two make together.
 */
function effective(surface: string, canvas: string): string {
  const fg = parse(surface) as Rgb & { a?: number };
  if (fg.a === undefined || fg.a >= 1) return surface;
  return toHex(flatten(surface, canvas));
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
    ['light glass', glassTheme(lightTheme)],
    ['dark glass', glassTheme(darkTheme)],
  ] as Array<[string, Theme]>)('%s theme', (_name, theme) => {
    it('keeps body text above the 4.5:1 floor on every surface', () => {
      const surfaces = [theme.canvas, theme.grouped, theme.surface, theme.surfaceRaised];
      for (const surface of surfaces) {
        // A translucent surface is read against the page it sits on.
        const on = effective(surface, theme.canvas);
        expect({ surface, ratio: contrast(theme.ink, on) }).toMatchObject({
          ratio: expect.any(Number),
        });
        expect(contrast(theme.ink, on)).toBeGreaterThanOrEqual(AA);
        expect(contrast(theme.inkSoft, on)).toBeGreaterThanOrEqual(AA);
        expect(contrast(theme.inkFaint, on)).toBeGreaterThanOrEqual(AA);
      }
    });

    it('keeps the sunken field readable too', () => {
      const on = effective(theme.surfaceSunken, theme.canvas);
      expect(contrast(theme.ink, on)).toBeGreaterThanOrEqual(AA);
      expect(contrast(theme.inkSoft, on)).toBeGreaterThanOrEqual(AA);
      expect(contrast(theme.inkFaint, on)).toBeGreaterThanOrEqual(AA);
    });

    it('keeps text on filled accent surfaces above the 4.5:1 floor', () => {
      expect(contrast(theme.onAccent, theme.accentFill)).toBeGreaterThanOrEqual(AA);
    });

    it('keeps accent text on canvas above the 4.5:1 floor', () => {
      const canvas = theme.canvas;
      expect(contrast(theme.accent, canvas)).toBeGreaterThanOrEqual(AA);
      expect(
        contrast(theme.accent, effective(theme.grouped, canvas)),
      ).toBeGreaterThanOrEqual(AA);
      expect(
        contrast(theme.accent, effective(theme.surface, canvas)),
      ).toBeGreaterThanOrEqual(AA);
      expect(
        contrast(theme.accent, effective(theme.surfaceRaised, canvas)),
      ).toBeGreaterThanOrEqual(AA);
    });
  });

  it('uses the Atomic Chat palette', () => {
    // Atomic Chat has no colour accent: the only emphasis it uses is
    // its own ink, so the accent and the fill are the same ink.
    expect(lightTheme.accent).toBe('#171717');
    expect(lightTheme.accentFill).toBe('#171717');
    expect(darkTheme.accent).toBe('#E5E5E5');
    expect(darkTheme.accentFill).toBe('#E5E5E5');

    // The light surfaces, converted from the OKLCH values in Atomic
    // Chat's own stylesheet.
    expect(lightTheme.canvas).toBe('#F8F8F8');
    expect(lightTheme.grouped).toBe('#FFFFFF');
    expect(lightTheme.drawer).toBe('#F2F2F2');
  });

  it('makes the dark appearance AMOLED', () => {
    // True black: on an OLED panel a black pixel draws no light at all,
    // so the page uses no power where it shows nothing.
    expect(darkTheme.canvas).toBe('#000000');
    expect(darkTheme.grouped).toBe('#000000');
    expect(darkTheme.drawer).toBe('#000000');
  });

  it('makes the glass material translucent, and only the chrome', () => {
    const glass = glassTheme(lightTheme);
    expect(glass.glass).toBe(true);
    expect(glass.material).toBe('glass');

    // Apple's rule: the blur belongs on the floating functional layer and
    // never in the content. The chrome — the bars, the composer, the
    // sheets, the drawer — is translucent; the cards the content sits on
    // are not.
    expect(glass.surfaceRaised).toMatch(/rgba\(/);
    expect(glass.drawer).toMatch(/rgba\(/);
    expect(glass.surface).not.toMatch(/rgba\(/);
    expect(glass.surfaceSunken).not.toMatch(/rgba\(/);

    // The canvas behind it is opaque, so the translucency has something
    // to composite against.
    expect(glass.canvas).not.toMatch(/rgba\(/);
  });

  it('keeps the dark glass appearance AMOLED', () => {
    const glass = glassTheme(darkTheme);
    expect(glass.canvas).toBe('#000000');
    expect(glass.grouped).toBe('#000000');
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

/**
 * 038.5 completion: the audit above covers the solid themes' body
 * text. These cover what it missed — semantic colours on the
 * GLASS variants, the wash chips badges actually paint text on,
 * and translucent chrome over its worst reachable backdrops.
 */
describe('theme contrast — glass, washes and worst cases (038.5)', () => {
  const variants: Array<[string, Theme]> = [
    ['light', lightTheme],
    ['dark', darkTheme],
    ['light glass', glassTheme(lightTheme)],
    ['dark glass', glassTheme(darkTheme)],
  ];

  it('keeps semantic text colours above AA on glass variants too', () => {
    for (const [name, theme] of variants) {
      for (const surface of [
        theme.canvas,
        theme.grouped,
        theme.surface,
        theme.surfaceRaised,
      ]) {
        const on = effective(surface, theme.canvas);
        expect(contrast(theme.danger, on)).toBeGreaterThanOrEqual(AA);
        expect(contrast(theme.warning, on)).toBeGreaterThanOrEqual(AA);
        expect(contrast(theme.ember, on)).toBeGreaterThanOrEqual(AA);
        void name;
      }
    }
  });

  it('keeps wash-chip text readable (badges and composer chips)', () => {
    for (const [, theme] of variants) {
      const onEmber = effective(theme.emberWash, theme.canvas);
      expect(contrast(theme.ember, onEmber)).toBeGreaterThanOrEqual(AA);
      const onAccent = effective(theme.accentWash, theme.canvas);
      expect(contrast(theme.accent, onAccent)).toBeGreaterThanOrEqual(AA);
      expect(contrast(theme.inkSoft, onAccent)).toBeGreaterThanOrEqual(AA);
      expect(contrast(theme.inkSoft, onEmber)).toBeGreaterThanOrEqual(AA);
    }
  });

  it('keeps glass chrome text readable over its worst backdrops', () => {
    // Light glass chrome can sit over the brightest thing in the
    // light thread (white cards); dark glass chrome over the
    // brightest thing in the dark thread (its own bubbles/cards,
    // which are all near-black by design). Black/white photo
    // content behind dark chrome is bounded by the thread's own
    // surfaces — that bound is what is asserted here.
    const lightGlass = glassTheme(lightTheme);
    for (const backdrop of ['#FFFFFF', lightGlass.canvas]) {
      const on = effective(lightGlass.surfaceRaised, backdrop);
      expect(contrast(lightGlass.ink, on)).toBeGreaterThanOrEqual(AA);
      expect(contrast(lightGlass.inkSoft, on)).toBeGreaterThanOrEqual(AA);
      expect(contrast(lightGlass.inkFaint, on)).toBeGreaterThanOrEqual(AA);
    }
    const darkGlass = glassTheme(darkTheme);
    for (const backdrop of [
      '#000000',
      effective(darkGlass.userBubble, darkGlass.canvas),
      effective(darkGlass.surface, darkGlass.canvas),
    ]) {
      const on = effective(darkGlass.surfaceRaised, backdrop);
      expect(contrast(darkGlass.ink, on)).toBeGreaterThanOrEqual(AA);
      expect(contrast(darkGlass.inkSoft, on)).toBeGreaterThanOrEqual(AA);
      expect(contrast(darkGlass.inkFaint, on)).toBeGreaterThanOrEqual(AA);
    }
  });

  it('keeps filled controls separable from the canvas (3:1)', () => {
    for (const [, theme] of variants) {
      expect(contrast(theme.accentFill, theme.canvas)).toBeGreaterThanOrEqual(3);
      expect(contrast(theme.danger, theme.canvas)).toBeGreaterThanOrEqual(3);
    }
  });
});
