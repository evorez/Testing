/**
 * Design tokens — the ChatGPT look: neutral greys, one green accent, and
 * almost no chrome.
 *
 * The model output is the thing on screen, so everything else gets out of
 * the way: a white (or near-black) canvas, a soft grey bubble for what the
 * user said, and no bubble at all for what the model said.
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
  /** The sidebar / conversation drawer. */
  drawer: string;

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

  canvas: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceRaised: '#FFFFFF',
  surfaceSunken: '#F4F4F5',
  drawer: '#F9F9F9',

  ink: '#0D0D0D',
  inkSoft: '#5D5D5D',
  inkFaint: '#8F8F8F',
  onAccent: '#FFFFFF',

  accent: '#10A37F',
  accentWash: 'rgba(16, 163, 127, 0.10)',
  accentBorder: 'rgba(16, 163, 127, 0.35)',

  border: '#E5E5E5',
  borderStrong: '#D0D0D0',

  userBubble: '#F4F4F5',
  assistantBubble: 'transparent',

  success: '#16A34A',
  warning: '#B45309',
  danger: '#DC2626',

  ember: '#B4552F',
  emberWash: 'rgba(180, 85, 47, 0.12)',

  toolSurface: '#F7F7F7',
  toolBorder: '#E5E5E5',

  codeSurface: '#0D0D0D',
  codeText: '#ECECEC',

  shadow: 'rgba(0, 0, 0, 0.10)',
};

export const darkTheme: Theme = {
  mode: 'dark',

  canvas: '#212121',
  surface: '#303030',
  surfaceRaised: '#303030',
  surfaceSunken: '#171717',
  drawer: '#171717',

  ink: '#ECECEC',
  inkSoft: '#B4B4B4',
  inkFaint: '#8F8F8F',
  onAccent: '#FFFFFF',

  accent: '#19C37D',
  accentWash: 'rgba(25, 195, 125, 0.14)',
  accentBorder: 'rgba(25, 195, 125, 0.40)',

  border: '#3D3D3D',
  borderStrong: '#4D4D4D',

  userBubble: '#2F2F2F',
  assistantBubble: 'transparent',

  success: '#4ADE80',
  warning: '#FBBF24',
  danger: '#F87171',

  ember: '#E08A5F',
  emberWash: 'rgba(224, 138, 95, 0.16)',

  toolSurface: '#2A2A2A',
  toolBorder: '#3D3D3D',

  codeSurface: '#0D0D0D',
  codeText: '#ECECEC',

  shadow: 'rgba(0, 0, 0, 0.50)',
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

/** Corner radii. The bubbles are generously rounded, like ChatGPT's. */
export const radius = {
  sm: 6,
  md: 10,
  lg: 14,
  xl: 20,
  xxl: 24,
  xxxl: 28,
  pill: 999,
};

/**
 * Type scale.
 * iOS and Android ship different system faces; we let each platform use its
 * own (SF on iOS, Roboto on Android) rather than bundling a font that would
 * bloat the APK and fight the platform's text rendering.
 */
export const typography = {
  display: { fontSize: 24, lineHeight: 30, fontWeight: '700' as const },
  title: { fontSize: 18, lineHeight: 24, fontWeight: '600' as const },
  heading: { fontSize: 16, lineHeight: 22, fontWeight: '600' as const },
  body: { fontSize: 16, lineHeight: 25, fontWeight: '400' as const },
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
