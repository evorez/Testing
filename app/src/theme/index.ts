/**
 * Design tokens — the Atomic Chat look.
 *
 * The brief was "copy the UI from Atomic Chat", so the tokens come from
 * that project rather than from a platform guide. Atomic Chat is a
 * neutral, Swiss-flavoured interface: a greyscale palette with no
 * colour of its own, one ink colour that does double duty as the
 * accent, pill-shaped actions, and a tight type scale.
 *
 * The palette is Atomic Chat's, converted from the OKLCH values its
 * `web-app/src/index.css` declares:
 *
 *   --background   #FFFFFF / #121212   the app background
 *   --home-canvas  #F8F8F8 / #1C1C1E   the page the chat sits on
 *   --card         #FFFFFF / #171717
 *   --popover      #FFFFFF / #171717
 *   --foreground   #0A0A0A / #FAFAFA
 *   --muted-fore   #696969 / #B7B7B7
 *   --primary      #171717 / #E5E5E5   the one ink that acts as accent
 *   --border       #E5E5E5 / white 14%
 *   --sidebar      #F2F2F2 / #1B1B1B
 *
 * Atomic Chat is a web app and this one is React Native, so the
 * components are ports rather than copies, but the tokens are the
 * same ones.
 *
 * Three values are not Atomic Chat's verbatim, because Atomic Chat
 * does not hold its own palette to a contrast floor and this project
 * does. Its destructive red is #E7000B (4.19:1 on a field), its
 * secondary grey is #696969 and its success green #34C759 (2.2:1 on
 * white). Each is moved just far enough to clear 4.5:1 on the
 * lightest and darkest surface it can land on.
 */

export type ThemeMode = 'light' | 'dark';

export type Theme = {
  mode: ThemeMode;

  /** The page the chat and the lists sit on. */
  canvas: string;
  /** The background behind grouped content. */
  grouped: string;
  /** A card. */
  surface: string;
  /** A sheet or popover. */
  surfaceRaised: string;
  /** A field: the composer, a search box, a segmented track. */
  surfaceSunken: string;
  /** The sidebar / conversation drawer. */
  drawer: string;

  /** Primary text. */
  ink: string;
  /** Secondary text. */
  inkSoft: string;
  /** Tertiary text and placeholders. */
  inkFaint: string;
  /** Text on a filled accent surface. */
  onAccent: string;

  /**
   * The accent. Atomic Chat has no colour accent: the only emphasis it
   * uses is its own ink, so a selected tab or a focused control is
   * darker rather than bluer.
   */
  accent: string;
  /** Accent at low opacity, for washes. */
  accentWash: string;
  /** Accent border. */
  accentBorder: string;
  /** The solid fill that carries text. */
  accentFill: string;

  /** Hairline dividers. */
  border: string;
  /** Slightly stronger border. */
  borderStrong: string;

  /** User message bubble. */
  userBubble: string;
  /** Assistant message bubble (plain text on the canvas). */
  assistantBubble: string;

  success: string;
  warning: string;
  danger: string;

  /** The "uncensored" badge. */
  ember: string;
  emberWash: string;

  /** Tool call card. */
  toolSurface: string;
  toolBorder: string;

  /** Code block background + text. */
  codeSurface: string;
  codeText: string;

  shadow: string;
};

export const lightTheme: Theme = {
  mode: 'light',

  canvas: '#F8F8F8',
  grouped: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceRaised: '#FFFFFF',
  // Atomic Chat's field: the foreground at 4% over the home canvas.
  surfaceSunken: '#F0F0F0',
  drawer: '#F2F2F2',

  ink: '#0A0A0A',
  // A shade darker than Atomic Chat's muted foreground, so that the
  // tertiary level below it still clears 4.5:1 on a field.
  inkSoft: '#595959',
  inkFaint: '#696969',
  onAccent: '#FAFAFA',

  accent: '#171717',
  accentWash: 'rgba(10, 10, 10, 0.05)',
  accentBorder: 'rgba(10, 10, 10, 0.16)',
  accentFill: '#171717',

  border: '#E5E5E5',
  borderStrong: '#CFCFCF',

  userBubble: '#F0F0F0',
  assistantBubble: 'transparent',

  success: '#1F7A3D',
  warning: '#B25000',
  danger: '#D9000D',

  ember: '#B25000',
  emberWash: 'rgba(176, 80, 0, 0.10)',

  toolSurface: '#FFFFFF',
  toolBorder: '#E5E5E5',

  codeSurface: '#1C1C1E',
  codeText: '#F2F2F7',

  shadow: 'rgba(0, 0, 0, 0.10)',
};

export const darkTheme: Theme = {
  mode: 'dark',

  canvas: '#1C1C1E',
  grouped: '#121212',
  surface: '#171717',
  surfaceRaised: '#171717',
  surfaceSunken: '#2E2E30',
  drawer: '#1B1B1B',

  ink: '#FAFAFA',
  inkSoft: '#D4D4D4',
  inkFaint: '#B7B7B7',
  onAccent: '#171717',

  accent: '#E5E5E5',
  accentWash: 'rgba(250, 250, 250, 0.08)',
  accentBorder: 'rgba(250, 250, 250, 0.18)',
  accentFill: '#E5E5E5',

  border: 'rgba(255, 255, 255, 0.14)',
  borderStrong: 'rgba(255, 255, 255, 0.24)',

  userBubble: '#2E2E30',
  assistantBubble: 'transparent',

  success: '#30D158',
  warning: '#FF9F0A',
  danger: '#FF6467',

  ember: '#FF9F0A',
  emberWash: 'rgba(255, 159, 10, 0.16)',

  toolSurface: '#171717',
  toolBorder: 'rgba(255, 255, 255, 0.14)',

  codeSurface: '#000000',
  codeText: '#FAFAFA',

  shadow: 'rgba(0, 0, 0, 0.50)',
};

/** Spacing scale (4pt grid). */
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

/**
 * Corner radii, from Atomic Chat's own scale:
 *
 *   --radius-menu-row   6
 *   --radius-control    10   rows, inputs, small buttons
 *   --radius-surface    16   cards, the composer
 *   --radius-popover    20   sheets and menus
 *   --radius-action     999  the primary action and every chip
 */
export const radius = {
  sm: 6,
  md: 10,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 28,
  pill: 999,
};

/**
 * The type scale.
 *
 * Atomic Chat's base size is 16 and its steps are fractions of it:
 * `--text-xs` is 0.75, `--text-sm` is 0.8125, `--text-body` is 0.875
 * and `--text-lg` is 1. That is a much tighter scale than a platform
 * guide would give, and it is the reason the interface reads as
 * "designed" rather than as a list of default labels.
 *
 * The headline is set at weight 500 with -0.038em of tracking, which
 * is what gives Atomic Chat its Swiss character. The names the screens
 * already use are kept as aliases.
 */
export const typography = {
  largeTitle: {
    fontSize: 26,
    lineHeight: 31,
    fontWeight: '500' as const,
    letterSpacing: -0.9,
  },
  title1: {
    fontSize: 22,
    lineHeight: 27,
    fontWeight: '500' as const,
    letterSpacing: -0.6,
  },
  title2: {
    fontSize: 19,
    lineHeight: 24,
    fontWeight: '500' as const,
    letterSpacing: -0.4,
  },
  title3: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '500' as const,
    letterSpacing: -0.2,
  },
  headline: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '500' as const,
    letterSpacing: -0.1,
  },
  body: { fontSize: 14, lineHeight: 21, fontWeight: '400' as const },
  callout: { fontSize: 15, lineHeight: 21, fontWeight: '400' as const },
  subhead: { fontSize: 14, lineHeight: 20, fontWeight: '400' as const },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400' as const },
  caption1: { fontSize: 12, lineHeight: 16, fontWeight: '400' as const },
  caption2: { fontSize: 11, lineHeight: 14, fontWeight: '400' as const },

  mono: { fontSize: 13, lineHeight: 19, fontFamily: 'monospace' as const },
  monoSm: { fontSize: 11.5, lineHeight: 16, fontFamily: 'monospace' as const },

  // Aliases for the names the screens already use.
  // The greeting. Atomic Chat sizes its home headline at 1.5x the base
  // on a phone (24px) and 1.75x on a desktop (28px), weight 500, with
  // -0.038em of tracking.
  display: {
    fontSize: 24,
    lineHeight: 29,
    fontWeight: '500' as const,
    letterSpacing: -0.9,
  },
  title: {
    fontSize: 19,
    lineHeight: 24,
    fontWeight: '500' as const,
    letterSpacing: -0.4,
  },
  heading: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '500' as const,
    letterSpacing: -0.1,
  },
  bodySm: { fontSize: 13, lineHeight: 18, fontWeight: '400' as const },
  label: { fontSize: 13, lineHeight: 18, fontWeight: '400' as const },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '400' as const },
};

/** Common animation timings. */
export const motion = {
  fast: 140,
  base: 220,
  slow: 320,
};

/** Human-readable byte size. */
export function formatBytes(bytes?: number): string {
  if (!bytes || bytes <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value >= 100 || unit === 0 ? 0 : 1)} ${units[unit]}`;
}

/**
 * Runtime RAM needed by a GGUF file.
 *
 * Weights are mmapped (file-backed) so they cost far less resident memory,
 * but the KV cache + activations still need real RAM. 1.5x is the widely
 * used practical rule of thumb.
 */
export function estimateRamMb(sizeBytes?: number): number {
  if (!sizeBytes) return 0;
  return Math.round((sizeBytes / (1024 * 1024)) * 1.5);
}
