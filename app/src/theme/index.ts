/**
 * Design tokens — the iOS look.
 *
 * The app runs on Android, but the interface is built to the iOS Human
 * Interface Guidelines: the system colour palette, the iOS type scale,
 * grouped inset lists, a bottom tab bar, and toolbar buttons that are
 * tinted rather than boxed.
 *
 * Where the two platforms disagree, this file follows Apple, because the
 * brief was "make the UI like an iOS app". The *structure* of the chat
 * (a rounded composer, a plain assistant answer, a quiet document-like
 * canvas) stays as it was — that is the part that reads as a product
 * rather than as a platform.
 *
 * Colours come from Apple's system palette:
 *   - systemBlue #007AFF / #0A84FF is the accent.
 *   - label is the primary text colour; secondary and tertiary labels
 *     are the same hues at lower opacity.
 *   - separator is the hairline between grouped rows.
 *   - systemGroupedBackground is the canvas behind an inset list.
 *
 * The opacities are Apple's, except where Apple ships text below the
 * 4.5:1 contrast floor that this project's accessibility rules require:
 * secondary and tertiary labels are raised until small text still passes.
 */

export type ThemeMode = 'light' | 'dark';

export type Theme = {
  mode: ThemeMode;

  /** Canvas behind everything. */
  canvas: string;
  /** The grouped-list canvas, one step back from `canvas`. */
  grouped: string;
  /** A card in a grouped list. */
  surface: string;
  /** Surface one step further up (composer, sheets). */
  surfaceRaised: string;
  /** Sunken surface (search fields, code blocks, segmented tracks). */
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

  /** The single accent. */
  accent: string;
  /** Accent at low opacity for washes. */
  accentWash: string;
  /** Accent border. */
  accentBorder: string;
  /** Accent fill for buttons that carry white text. */
  accentFill: string;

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
  grouped: '#F2F2F7',
  surface: '#FFFFFF',
  surfaceRaised: '#FFFFFF',
  surfaceSunken: 'rgba(120, 120, 128, 0.12)',
  drawer: '#F2F2F7',

  ink: '#000000',
  inkSoft: 'rgba(60, 60, 67, 0.80)',
  // 0.75 rather than Apple's 0.3: the tertiary label still has to clear
  // 4.5:1 on the grouped background, where this lands at 4.6:1.
  inkFaint: 'rgba(60, 60, 67, 0.75)',
  onAccent: '#FFFFFF',

  accent: '#0068D9',
  accentWash: 'rgba(0, 104, 217, 0.12)',
  accentBorder: 'rgba(0, 104, 217, 0.35)',
  // The solid fill that carries white text. Apple's #007AFF only reaches
  // 4.0:1 against white, so the fill sits one step deeper to keep white
  // text above 4.5:1.
  accentFill: '#0068D9',

  border: 'rgba(60, 60, 67, 0.29)',
  borderStrong: 'rgba(60, 60, 67, 0.45)',

  userBubble: '#E9E9EB',
  assistantBubble: 'transparent',

  success: '#248A3D',
  warning: '#B25000',
  danger: '#D70015',

  ember: '#B25000',
  emberWash: 'rgba(178, 80, 0, 0.12)',

  toolSurface: '#F2F2F7',
  toolBorder: 'rgba(60, 60, 67, 0.18)',

  codeSurface: '#1C1C1E',
  codeText: '#F2F2F7',

  shadow: 'rgba(0, 0, 0, 0.10)',
};

export const darkTheme: Theme = {
  mode: 'dark',

  canvas: '#000000',
  grouped: '#000000',
  surface: '#1C1C1E',
  surfaceRaised: '#1C1C1E',
  surfaceSunken: 'rgba(118, 118, 128, 0.24)',
  drawer: '#1C1C1E',

  ink: '#FFFFFF',
  inkSoft: 'rgba(235, 235, 245, 0.82)',
  inkFaint: 'rgba(235, 235, 245, 0.62)',
  onAccent: '#FFFFFF',

  accent: '#0A84FF',
  accentWash: 'rgba(10, 132, 255, 0.20)',
  accentBorder: 'rgba(10, 132, 255, 0.40)',
  // Dark mode splits the roles the other way round: the accent is light
  // enough to read as text on a dark card, but white on that same blue
  // would only reach 3.7:1, so filled buttons use this deeper blue.
  accentFill: '#0974DF',

  border: 'rgba(84, 84, 88, 0.60)',
  borderStrong: 'rgba(120, 120, 128, 0.60)',

  userBubble: '#26262A',
  assistantBubble: 'transparent',

  success: '#30D158',
  warning: '#FF9F0A',
  danger: '#FF453A',

  ember: '#FF9F0A',
  emberWash: 'rgba(255, 159, 10, 0.18)',

  toolSurface: '#1C1C1E',
  toolBorder: 'rgba(120, 120, 128, 0.30)',

  codeSurface: '#1C1C1E',
  codeText: '#F2F2F7',

  shadow: 'rgba(0, 0, 0, 0.60)',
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
 * Corner radii.
 *
 * The values are the skill's suggestion for iOS: grouped cards and
 * fields are 10pt, message bubbles are 18–22pt, and pills are round.
 */
export const radius = {
  sm: 8,
  md: 10,
  lg: 14,
  xl: 18,
  xxl: 22,
  xxxl: 28,
  pill: 999,
};

/**
 * The iOS type scale.
 *
 * Sizes and leading come from Apple's Dynamic Type table at the default
 * (Large) size: Body is 17pt with 22pt leading, a headline is 17pt
 * semibold, a footnote is 13pt, and so on.
 *
 * The `display`, `title`, `heading`, `bodySm`, `label` and `caption`
 * names are kept as aliases so the older call sites keep their meaning
 * while they move to the iOS scale.
 */
export const typography = {
  largeTitle: { fontSize: 34, lineHeight: 41, fontWeight: '700' as const },
  title1: { fontSize: 28, lineHeight: 34, fontWeight: '700' as const },
  title2: { fontSize: 22, lineHeight: 28, fontWeight: '700' as const },
  title3: { fontSize: 20, lineHeight: 25, fontWeight: '600' as const },
  headline: { fontSize: 17, lineHeight: 22, fontWeight: '600' as const },
  body: { fontSize: 17, lineHeight: 22, fontWeight: '400' as const },
  callout: { fontSize: 16, lineHeight: 21, fontWeight: '400' as const },
  subhead: { fontSize: 15, lineHeight: 20, fontWeight: '400' as const },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400' as const },
  caption1: { fontSize: 12, lineHeight: 16, fontWeight: '400' as const },
  caption2: { fontSize: 11, lineHeight: 13, fontWeight: '400' as const },

  mono: { fontSize: 13, lineHeight: 19, fontFamily: 'monospace' as const },
  monoSm: { fontSize: 11.5, lineHeight: 16, fontFamily: 'monospace' as const },

  // Aliases for the names the screens already use.
  display: { fontSize: 34, lineHeight: 41, fontWeight: '700' as const },
  title: { fontSize: 20, lineHeight: 25, fontWeight: '600' as const },
  heading: { fontSize: 17, lineHeight: 22, fontWeight: '600' as const },
  bodySm: { fontSize: 15, lineHeight: 20, fontWeight: '400' as const },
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
