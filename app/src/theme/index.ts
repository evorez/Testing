/**
 * Evorez Ai design tokens.
 *
 * Light mode pairs a cool canvas with a deep indigo accent. Dark mode
 * keeps a true-black AMOLED canvas and lifts cards with indigo-charcoal
 * surfaces. Filled controls use `accentFill` with `onAccent`, while
 * `accent` is reserved for readable accent text and borders.
 *
 * The optional glass material makes only floating chrome translucent;
 * content cards and input fields stay solid. Every text colour is held
 * to the same WCAG AA contrast floor in both materials.
 */

import { StyleSheet } from 'react-native';
import type {
  AccentColorPreference,
  FontScalePreference,
} from '../types';

export type ThemeMode = 'light' | 'dark';

/** Named appearances offered by Settings. */
export type AppearancePreset =
  | 'porcelain'
  | 'amoled'
  | 'midnight'
  | 'aurora';

/** Which material the chrome is made of. */
export type ThemeMaterial = 'solid' | 'glass';

export type Theme = {
  mode: ThemeMode;
  material: ThemeMaterial;
  /** Named appearance, when one was explicitly selected. */
  preset?: AppearancePreset;
  /** True when translucent chrome was disabled for performance/accessibility. */
  lowPerformance?: boolean;
  /** True when the chrome is translucent. */
  glass: boolean;
  /** Multiplier used by reading/settings typography. Defaults to 1. */
  textScale?: number;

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
   * The accent. Evorez Ai has no colour accent: the only emphasis it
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

  /**
   * The green a switch turns.
   *
   * Apple's switches are green when they are on, even in an app that is
   * otherwise entirely grey — the colour is the signal, not the
   * brand. Keeping it means a switch looks like a switch.
   */
  switchOn: string;
  /** The grey a switch rests in when it is off. */
  switchOff: string;
  /**
   * The knob of a switch or a slider: a white disc that lifts off the
   * surface and casts a small shadow.
   */
  knob: string;
  /** The shadow that knob casts. */
  knobShadow: string;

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

  /**
   * The bright edge along the top of a glass panel.
   *
   * Light falling on a curved surface catches on its upper side; this is
   * what makes a flat rectangle read as a piece of glass rather than as
   * a rectangle of a slightly different grey.
   */
  glassEdge: string;
  /** The shadow a glass panel casts. */
  glassShadow: string;
};

export const lightTheme: Theme = {
  mode: 'light',
  material: 'solid',
  glass: false,

  // A cool, light canvas with indigo brand accents. The slightly
  // deeper field colours keep secondary text readable on every surface.
  canvas: '#F4F6FB',
  grouped: '#FFFFFF',
  surface: '#FFFFFF',
  surfaceRaised: '#FFFFFF',
  surfaceSunken: '#EEF1F7',
  drawer: '#F0F2F8',

  ink: '#111827',
  inkSoft: '#4B5563',
  inkFaint: '#5B6474',
  onAccent: '#FFFFFF',

  accent: '#4338CA',
  accentWash: 'rgba(67, 56, 202, 0.10)',
  accentBorder: 'rgba(67, 56, 202, 0.28)',
  accentFill: '#4338CA',

  border: '#E1E5EF',
  borderStrong: '#CBD2E1',

  userBubble: '#E9E7FF',
  assistantBubble: 'transparent',

  success: '#1F7A3D',
  warning: '#B25000',
  danger: '#D9000D',

  switchOn: '#34C759',
  switchOff: 'rgba(120, 120, 128, 0.16)',
  knob: '#FFFFFF',
  knobShadow: 'rgba(0, 0, 0, 0.22)',

  ember: '#B25000',
  emberWash: 'rgba(176, 80, 0, 0.10)',

  toolSurface: '#FFFFFF',
  toolBorder: '#E1E5EF',

  codeSurface: '#111827',
  codeText: '#F8FAFC',

  shadow: 'rgba(30, 41, 59, 0.12)',

  glassEdge: 'rgba(255, 255, 255, 0.85)',
  glassShadow: 'rgba(30, 41, 59, 0.16)',
};

/**
 * The dark theme, and it is AMOLED.
 *
 * The canvas is true black. A phone with an OLED panel draws nothing
 * for a black pixel, so the screen uses no power where it is showing
 * nothing — which on a chat app that is most of the page.
 */
export const darkTheme: Theme = {
  mode: 'dark',
  material: 'solid',
  glass: false,

  // Keep the page truly black for AMOLED, while cards get a subtle
  // indigo-charcoal lift instead of a flat grey stack.
  canvas: '#000000',
  grouped: '#000000',
  surface: '#0B0B12',
  surfaceRaised: '#151525',
  surfaceSunken: '#1B1B2A',
  drawer: '#000000',

  ink: '#F8FAFC',
  inkSoft: '#D1D5DB',
  inkFaint: '#B7B7C7',
  onAccent: '#111827',

  accent: '#C7D2FE',
  accentWash: 'rgba(199, 210, 254, 0.14)',
  accentBorder: 'rgba(199, 210, 254, 0.35)',
  accentFill: '#C7D2FE',

  border: 'rgba(199, 210, 254, 0.16)',
  borderStrong: 'rgba(199, 210, 254, 0.30)',

  userBubble: '#252338',
  assistantBubble: 'transparent',

  success: '#30D158',
  warning: '#FF9F0A',
  danger: '#FF6467',

  switchOn: '#30D158',
  switchOff: 'rgba(120, 120, 128, 0.32)',
  knob: '#FFFFFF',
  knobShadow: 'rgba(0, 0, 0, 0.55)',

  ember: '#FF9F0A',
  emberWash: 'rgba(255, 159, 10, 0.16)',

  toolSurface: '#151525',
  toolBorder: 'rgba(199, 210, 254, 0.16)',

  codeSurface: '#0F172A',
  codeText: '#F8FAFC',

  shadow: 'rgba(0, 0, 0, 0.60)',

  glassEdge: 'rgba(255, 255, 255, 0.22)',
  glassShadow: 'rgba(0, 0, 0, 0.55)',
};

/**
 * The glass material.
 *
 * The chrome — the bar, the sheet, the composer — becomes translucent
 * and picks up a specular edge, while the content stays on a solid
 * card. Apple's rule is that the blur belongs on the floating
 * functional layer and never in the content, so that is exactly where
 * it is applied here.
 *
 * The surfaces are translucent white over the canvas in the light
 * appearance and translucent white over black in the dark one: the same
 * recipe, because a glass panel is white light scattered by the
 * surface whichever way the room is lit.
 */
export function glassTheme(base: Theme): Theme {
  const dark = base.mode === 'dark';

  return {
    ...base,
    material: 'glass',
    glass: true,

    // The page behind the glass stays opaque; only the floating chrome
    // is translucent. Dark glass remains truly black for AMOLED.
    canvas: dark ? '#000000' : '#EEF1F8',
    grouped: dark ? '#000000' : '#EEF1F8',

    // Content cards stay solid so text never sits on a moving blur.
    surface: dark ? '#0B0B12' : '#FFFFFF',

    surfaceRaised: dark
      ? 'rgba(255, 255, 255, 0.13)'
      : 'rgba(255, 255, 255, 0.82)',

    // Recessed fields stay solid inside the translucent chrome.
    surfaceSunken: dark ? '#1B1B2A' : '#E9EDF5',
    drawer: dark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(255, 255, 255, 0.78)',

    border: dark ? 'rgba(199, 210, 254, 0.16)' : 'rgba(67, 56, 202, 0.12)',
    borderStrong: dark ? 'rgba(199, 210, 254, 0.30)' : 'rgba(67, 56, 202, 0.22)',

    userBubble: dark ? '#252338' : '#E9E7FF',
    toolSurface: dark ? '#151525' : '#FFFFFF',
    toolBorder: dark ? 'rgba(199, 210, 254, 0.16)' : 'rgba(67, 56, 202, 0.12)',

    accentWash: dark ? 'rgba(199, 210, 254, 0.14)' : 'rgba(67, 56, 202, 0.10)',

    glassEdge: dark ? 'rgba(255, 255, 255, 0.26)' : 'rgba(255, 255, 255, 0.92)',
    glassShadow: dark ? 'rgba(0, 0, 0, 0.60)' : 'rgba(30, 41, 59, 0.18)',
  };
}

/** The theme for a mode and a material. */
export function themeFor(mode: ThemeMode, material: ThemeMaterial): Theme {
  const base = mode === 'light' ? lightTheme : darkTheme;
  return material === 'glass' ? glassTheme(base) : base;
}

/**
 * Named appearance presets. `systemMode` is used only by Aurora; the
 * other presets have a deliberate fixed appearance. Low-performance
 * mode always returns opaque surfaces, including for Aurora.
 */
/**
 * Apply Material without erasing the selected appearance's content tokens.
 * Only floating chrome becomes translucent; cards, fields and the canvas
 * remain stable and readable.
 */
function withPresetMaterial(
  base: Theme,
  preset: AppearancePreset,
  material: ThemeMaterial,
  lowPerformance: boolean,
): Theme {
  const glass = !lowPerformance && material === 'glass';
  if (!glass) {
    return {
      ...base,
      preset,
      material: 'solid',
      glass: false,
      lowPerformance,
    };
  }

  const chrome = glassTheme(base);
  return {
    ...base,
    surfaceRaised: chrome.surfaceRaised,
    drawer: chrome.drawer,
    border: chrome.border,
    borderStrong: chrome.borderStrong,
    glassEdge: chrome.glassEdge,
    glassShadow: chrome.glassShadow,
    preset,
    material: 'glass',
    glass: true,
    lowPerformance,
  };
}

export function themeForPreset(
  preset: AppearancePreset,
  systemMode: ThemeMode,
  material: ThemeMaterial = 'solid',
  lowPerformance = false,
): Theme {
  if (preset === 'porcelain') {
    return withPresetMaterial(
      {
        ...lightTheme,
        canvas: '#F7F7F9',
        grouped: '#FFFFFF',
        drawer: '#F1F1F4',
      },
      preset,
      material,
      lowPerformance,
    );
  }
  if (preset === 'amoled') {
    return withPresetMaterial(darkTheme, preset, material, lowPerformance);
  }
  if (preset === 'midnight') {
    return withPresetMaterial(
      {
        ...darkTheme,
        canvas: '#0B0D12',
        grouped: '#11141B',
        surface: '#171B24',
        surfaceRaised: '#202631',
        surfaceSunken: '#252B36',
        drawer: '#0B0D12',
        ink: '#F3F4F6',
        inkSoft: '#C4CBD6',
        inkFaint: '#A9B2C1',
        border: 'rgba(196, 203, 214, 0.18)',
        borderStrong: 'rgba(196, 203, 214, 0.32)',
        toolSurface: '#171B24',
        toolBorder: 'rgba(196, 203, 214, 0.18)',
      },
      preset,
      material,
      lowPerformance,
    );
  }

  const base = systemMode === 'light' ? lightTheme : darkTheme;
  const themed = !lowPerformance && material === 'glass' ? glassTheme(base) : base;
  return withPresetMaterial(themed, preset, material, lowPerformance);
}

const ACCENT_PALETTES: Record<
  AccentColorPreference,
  { light: string; dark: string; rgb: string }
> = {
  indigo: { light: '#4338CA', dark: '#C7D2FE', rgb: '67, 56, 202' },
  blue: { light: '#175CD3', dark: '#93C5FD', rgb: '23, 92, 211' },
  violet: { light: '#6941C6', dark: '#D8B4FE', rgb: '105, 65, 198' },
  green: { light: '#067647', dark: '#86EFAC', rgb: '6, 118, 71' },
};

/**
 * Apply persisted appearance choices without mutating the shared palette.
 * Dark accents are light enough for text; light accents remain dark enough
 * for WCAG AA on their light surfaces. Text scaling is bounded by the store.
 */
export function withThemePreferences(
  theme: Theme,
  accentColor: AccentColorPreference = 'indigo',
  fontScale: FontScalePreference = 'default',
): Theme {
  const palette = ACCENT_PALETTES[accentColor] ?? ACCENT_PALETTES.indigo;
  const accent = theme.mode === 'dark' ? palette.dark : palette.light;
  const scale =
    fontScale === 'extra-large' ? 1.3 : fontScale === 'large' ? 1.15 : 1;
  return {
    ...theme,
    textScale: scale,
    accent,
    accentWash: `rgba(${palette.rgb}, ${theme.mode === 'dark' ? 0.18 : 0.10})`,
    accentBorder: `rgba(${palette.rgb}, ${theme.mode === 'dark' ? 0.38 : 0.30})`,
    accentFill: accent,
  };
}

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
 * Corner radii for the refreshed interface: small controls stay crisp,
 * cards and the composer use a softer 20–24dp curve, and actions remain
 * pill-shaped.
 */
export const radius = {
  sm: 8,
  md: 12,
  lg: 20,
  xl: 24,
  xxl: 28,
  xxxl: 32,
  pill: 999,
};

/**
 * The type scale. Display headings use a stronger weight and tighter
 * tracking for a modern app feel; body copy remains comfortable to read
 * in both light and dark appearances.
 */
export const typography = {
  largeTitle: {
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '700' as const,
    letterSpacing: -1.1,
  },
  title1: {
    fontSize: 24,
    lineHeight: 29,
    fontWeight: '700' as const,
    letterSpacing: -0.8,
  },
  title2: {
    fontSize: 20,
    lineHeight: 25,
    fontWeight: '600' as const,
    letterSpacing: -0.5,
  },
  title3: {
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '600' as const,
    letterSpacing: -0.2,
  },
  headline: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '600' as const,
    letterSpacing: -0.2,
  },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400' as const },
  callout: { fontSize: 16, lineHeight: 23, fontWeight: '400' as const },
  subhead: { fontSize: 15, lineHeight: 21, fontWeight: '400' as const },
  footnote: { fontSize: 13, lineHeight: 18, fontWeight: '400' as const },
  caption1: { fontSize: 12, lineHeight: 16, fontWeight: '400' as const },
  caption2: { fontSize: 11, lineHeight: 14, fontWeight: '400' as const },

  mono: { fontSize: 13, lineHeight: 19, fontFamily: 'monospace' as const },
  monoSm: { fontSize: 11.5, lineHeight: 16, fontFamily: 'monospace' as const },

  // Aliases for the names the screens already use.
  display: {
    fontSize: 30,
    lineHeight: 36,
    fontWeight: '700' as const,
    letterSpacing: -1.1,
  },
  title: {
    fontSize: 20,
    lineHeight: 25,
    fontWeight: '600' as const,
    letterSpacing: -0.5,
  },
  heading: {
    fontSize: 16,
    lineHeight: 21,
    fontWeight: '600' as const,
    letterSpacing: -0.2,
  },
  bodySm: { fontSize: 14, lineHeight: 20, fontWeight: '400' as const },
  label: { fontSize: 14, lineHeight: 20, fontWeight: '400' as const },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '400' as const },
};

/** Common animation timings. */
export const motion = {
  fast: 140,
  base: 220,
  slow: 320,
};

/** Central dimensions and elevation tokens for new native controls. */
export const dimensions = {
  touchTarget: 44,
  compactTouchTarget: 36,
  headerHeight: 64,
  composerMinHeight: 52,
  avatarSmall: 32,
  avatarMedium: 40,
  avatarLarge: 48,
};

export const elevation = {
  none: 0,
  card: 2,
  floating: 10,
  modal: 16,
};

export const transparency = {
  opaque: 1,
  glassLight: 0.82,
  glassDark: 0.13,
  scrim: 0.42,
};

/** Icon sizes are tokens too, so controls do not invent competing scales. */
export const iconSizes = {
  small: 16,
  medium: 20,
  large: 24,
  avatar: 22,
};

/**
 * The style of a floating glass panel.
 *
 * A panel is translucent, has a hairline border, and catches the light
 * along its top edge. The shadow is what separates it from whatever it
 * floats over — without it, a translucent rectangle on a similar
 * background disappears.
 */
export function glassPanel(theme: Theme, cornerRadius: number = radius.lg) {
  if (!theme.glass) {
    return {
      backgroundColor: theme.surface,
      borderRadius: cornerRadius,
    };
  }

  return {
    backgroundColor: theme.surfaceRaised,
    borderRadius: cornerRadius,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.border,
    borderTopColor: theme.glassEdge,
    shadowColor: theme.glassShadow,
    shadowOpacity: 1,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 10,
  };
}

/**
 * The style of a full-bleed glass bar — a header or a tab bar.
 *
 * `edge` is the side that faces the content. Light catches the upper
 * side of a rounded edge, so a bar under the content takes its
 * specular line on top, and a bar over the content takes it underneath.
 */
export function glassBar(
  theme: Theme,
  edge: 'top' | 'bottom' = 'bottom',
) {
  const line = {
    borderBottomWidth: edge === 'bottom' ? StyleSheet.hairlineWidth : 0,
    borderTopWidth: edge === 'top' ? StyleSheet.hairlineWidth : 0,
  };

  if (!theme.glass) {
    return {
      backgroundColor: theme.canvas,
      ...line,
      borderBottomColor: theme.border,
      borderTopColor: theme.border,
    };
  }

  return {
    backgroundColor: theme.surfaceRaised,
    ...line,
    borderBottomColor: edge === 'bottom' ? theme.glassEdge : theme.border,
    borderTopColor: edge === 'top' ? theme.glassEdge : theme.border,
    shadowColor: theme.glassShadow,
    shadowOpacity: 1,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: edge === 'top' ? 6 : -6 },
    elevation: 12,
  };
}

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
