/**
 * Design tokens — the Atomic Chat look, with an iOS material on top.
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
 * Two things are layered on top of that palette:
 *
 *   **Dark is AMOLED.** The dark canvas is true black, so the pixels
 *   that are off really are off. It costs the soft greys Atomic Chat
 *   uses in the dark, and buys the battery.
 *
 *   **Glass is the iOS 26/27 material.** Apple's guidance is that the
 *   blur belongs on the *floating functional layer* — the bar, the
 *   sheet, the control that sits over the content — and never in the
 *   content itself. So `material: 'glass'` makes the chrome translucent
 *   and leaves the content on a solid card.
 *
 *   A real backdrop blur needs a native module, and this repository
 *   cannot build an APK to prove a new one compiles. So the glass is
 *   built from translucency, a specular edge that catches the light on
 *   its top side, and a soft shadow: the same cues, in plain React
 *   Native.
 *
 * Three values are not Atomic Chat's verbatim, because Atomic Chat does
 * not hold its own palette to a contrast floor and this project does.
 * Its destructive red is #E7000B (4.19:1 on a field), its secondary
 * grey is #696969 and its success green #34C759 (2.2:1 on white). Each
 * is moved just far enough to clear 4.5:1 on the lightest and darkest
 * surface it can land on.
 */

import { StyleSheet } from 'react-native';

export type ThemeMode = 'light' | 'dark';

/** Which material the chrome is made of. */
export type ThemeMaterial = 'solid' | 'glass';

export type Theme = {
  mode: ThemeMode;
  material: ThemeMaterial;
  /** True when the chrome is translucent. */
  glass: boolean;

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
  warning: '#A64A00', // darkened: AA on glass grouped + ember wash (038.5 audit)
  danger: '#C8000C', // darkened: AA on glass grouped (038.5 audit)

  // iOS's own green for a switch that is on. It is the one place the
  // app uses a colour that is not ink, because it is a state, not a
  // brand.
  switchOn: '#34C759',
  switchOff: 'rgba(120, 120, 128, 0.16)',
  knob: '#FFFFFF',
  knobShadow: 'rgba(0, 0, 0, 0.22)',

  ember: '#9C4400', // darkened: AA on ember wash incl. glass canvas (038.5 audit)
  emberWash: 'rgba(176, 80, 0, 0.10)',

  toolSurface: '#FFFFFF',
  toolBorder: '#E5E5E5',

  codeSurface: '#1C1C1E',
  codeText: '#F2F2F7',

  shadow: 'rgba(0, 0, 0, 0.10)',

  glassEdge: 'rgba(255, 255, 255, 0.85)',
  glassShadow: 'rgba(15, 20, 40, 0.16)',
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

  canvas: '#000000',
  grouped: '#000000',
  surface: '#0A0A0A',
  surfaceRaised: '#141414',
  surfaceSunken: '#1C1C1C',
  drawer: '#000000',

  ink: '#FAFAFA',
  inkSoft: '#D4D4D4',
  inkFaint: '#B7B7B7',
  onAccent: '#171717',

  accent: '#E5E5E5',
  accentWash: 'rgba(250, 250, 250, 0.08)',
  accentBorder: 'rgba(250, 250, 250, 0.18)',
  accentFill: '#E5E5E5',

  border: 'rgba(255, 255, 255, 0.14)',
  borderStrong: 'rgba(255, 255, 255, 0.26)',

  userBubble: '#1C1C1C',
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

  toolSurface: '#141414',
  toolBorder: 'rgba(255, 255, 255, 0.14)',

  codeSurface: '#000000',
  codeText: '#FAFAFA',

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

    // The page behind the glass. In the light appearance it is a soft
    // blue-grey, so the white panels have something to sit on; in the
    // dark one it stays true black for the AMOLED panel.
    canvas: dark ? '#000000' : '#E9ECF3',
    grouped: dark ? '#000000' : '#E9ECF3',

    // The content stays on a *solid* card. Apple's rule is that the blur
    // belongs on the floating functional layer and never in the content,
    // and a card you cannot read is a worse problem than a card that is
    // not quite glass.
    surface: dark ? '#0A0A0A' : '#FFFFFF',

    // The chrome is what is made of glass: the tab bar, the header bars,
    // the composer, the sheets and the drawer. They are translucent, so
    // the thread behind them shows through.
    surfaceRaised: dark
      ? 'rgba(255, 255, 255, 0.13)'
      : 'rgba(255, 255, 255, 0.78)',

    // A recessed field — the composer's text box, the search box. It
    // stays a solid fill: it is a hole in the surface, not a pane of
    // glass, and a translucent hole on a translucent bar is mud.
    surfaceSunken: dark ? '#141414' : '#F0F0F0',
    drawer: dark ? 'rgba(255, 255, 255, 0.09)' : 'rgba(255, 255, 255, 0.72)',

    border: dark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(10, 10, 10, 0.10)',
    borderStrong: dark ? 'rgba(255, 255, 255, 0.28)' : 'rgba(10, 10, 10, 0.20)',

    userBubble: dark ? 'rgba(255, 255, 255, 0.12)' : 'rgba(10, 10, 10, 0.06)',
    toolSurface: dark ? '#141414' : '#FFFFFF',
    toolBorder: dark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(10, 10, 10, 0.10)',

    accentWash: dark ? 'rgba(250, 250, 250, 0.12)' : 'rgba(10, 10, 10, 0.06)',

    glassEdge: dark ? 'rgba(255, 255, 255, 0.26)' : 'rgba(255, 255, 255, 0.92)',
    glassShadow: dark ? 'rgba(0, 0, 0, 0.60)' : 'rgba(15, 20, 40, 0.18)',
  };
}

/** The theme for a mode and a material. */
export function themeFor(mode: ThemeMode, material: ThemeMaterial): Theme {
  const base = mode === 'light' ? lightTheme : darkTheme;
  return material === 'glass' ? glassTheme(base) : base;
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
