/**
 * Design tokens — warm neutral palette in the spirit of Claude's app.
 *
 * Claude's interface is deliberately quiet: a warm off-white canvas, an
 * ink-brown text colour, one terracotta accent, and almost no chrome. The
 * model output is the thing on screen, so everything else gets out of the way.
 *
 * We ship light and dark. The theme is chosen once at startup and the whole
 * app reads from `useTheme()`.
 */

export type ThemeMode = 'light' | 'dark';

export type Theme = {
  mode: ThemeMode;

  /** Canvas behind everything. */
  canvas: string;
  /** Slightly raised surface (cards, bubbles, drawers). */
  surface: string;
  /** Surface one step further up (composer, sheets). */
  surfaceRaised: string;
  /** Sunken surface (code blocks, inputs). */
  surfaceSunken: string;

  /** Primary text. */
  ink: string;
  /** Secondary text. */
  inkSoft: string;
  /** Tertiary / placeholder. */
  inkFaint: string;
  /** Text on a filled accent surface. */
  onAccent: string;

  /** The single accent. */
  accent: string;
  /** Accent at low opacity for washes. */
  accentWash: string;
  /** Accent border. */
  accentBorder: string;

  /** Hairline dividers. */
  border: string;
  /** Slightly stronger border. */
  borderStrong: string;

  /** User message bubble. */
  userBubble: string;
  /** Assistant message bubble (usually transparent). */
  assistantBubble: string;

  success: string;
  warning: string;
  danger: string;

  /** Accent used for the "uncensored" badge. */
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

  canvas: '#F5F4EE',
  surface: '#FFFFFF',
  surfaceRaised: '#FFFFFF',
  surfaceSunken: '#EFEEE8',

  ink: '#1F1E1D',
  inkSoft: '#5F5E5C',
  inkFaint: '#8E8C86',
  onAccent: '#FFFFFF',

  accent: '#C96442',
  accentWash: 'rgba(201, 100, 66, 0.10)',
  accentBorder: 'rgba(201, 100, 66, 0.35)',

  border: 'rgba(31, 30, 29, 0.08)',
  borderStrong: 'rgba(31, 30, 29, 0.16)',

  userBubble: '#E9E7DE',
  assistantBubble: 'transparent',

  success: '#3F7D52',
  warning: '#A66A1F',
  danger: '#B23C3C',

  ember: '#B4552F',
  emberWash: 'rgba(180, 85, 47, 0.12)',

  toolSurface: '#F0EFE7',
  toolBorder: 'rgba(31, 30, 29, 0.10)',

  codeSurface: '#2C2B29',
  codeText: '#E8E6DF',

  shadow: 'rgba(31, 30, 29, 0.10)',
};

export const darkTheme: Theme = {
  mode: 'dark',

  canvas: '#1F1E1D',
  surface: '#262523',
  surfaceRaised: '#2E2D2A',
  surfaceSunken: '#191817',

  ink: '#F0EEE7',
  inkSoft: '#B8B5AD',
  inkFaint: '#8A8780',
  onAccent: '#FFFFFF',

  accent: '#D97757',
  accentWash: 'rgba(217, 119, 87, 0.14)',
  accentBorder: 'rgba(217, 119, 87, 0.40)',

  border: 'rgba(240, 238, 231, 0.10)',
  borderStrong: 'rgba(240, 238, 231, 0.20)',

  userBubble: '#302E2B',
  assistantBubble: 'transparent',

  success: '#6DBE8C',
  warning: '#E0A85C',
  danger: '#E06C6C',

  ember: '#E08A5F',
  emberWash: 'rgba(224, 138, 95, 0.16)',

  toolSurface: '#2A2927',
  toolBorder: 'rgba(240, 238, 231, 0.10)',

  codeSurface: '#141312',
  codeText: '#E8E6DF',

  shadow: 'rgba(0, 0, 0, 0.45)',
};

/** Spacing scale (4pt grid). */
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
  xxxl: 40,
};

/** Corner radii. Claude-style uses generous rounding on bubbles. */
export const radius = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 20,
  xxl: 26,
  xxxl: 34,
  pill: 999,
};

/**
 * Type scale.
 * iOS and Android ship different system faces; we let each platform use its
 * own (SF on iOS, Roboto on Android) rather than bundling a font that would
 * bloat the APK and fight the platform's text rendering.
 */
export const typography = {
  display: { fontSize: 26, lineHeight: 32, fontWeight: '700' as const },
  title: { fontSize: 19, lineHeight: 25, fontWeight: '700' as const },
  heading: { fontSize: 16, lineHeight: 22, fontWeight: '700' as const },
  body: { fontSize: 15.5, lineHeight: 23, fontWeight: '400' as const },
  bodySm: { fontSize: 14, lineHeight: 20, fontWeight: '400' as const },
  label: { fontSize: 13, lineHeight: 17, fontWeight: '600' as const },
  caption: { fontSize: 11.5, lineHeight: 15, fontWeight: '500' as const },
  mono: { fontSize: 13, lineHeight: 19, fontFamily: 'monospace' as const },
  monoSm: { fontSize: 11.5, lineHeight: 16, fontFamily: 'monospace' as const },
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
