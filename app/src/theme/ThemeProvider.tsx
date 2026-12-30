import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import {
  darkTheme,
  themeFor,
  themeForPreset,
  withThemePreferences,
  type AppearancePreset,
  type Theme,
  type ThemeMaterial,
  type ThemeMode,
} from './index';
import type {
  AccentColorPreference,
  FontScalePreference,
} from '../types';

const ThemeContext = createContext<Theme>(darkTheme);

export function useTheme(): Theme {
  return useContext(ThemeContext);
}

/** Appearance and material are independent, with an opaque performance fallback. */
export function ThemeProvider({
  override,
  material,
  preset,
  lowPerformance = false,
  accentColor = 'indigo',
  fontScale = 'default',
  children,
}: {
  override?: ThemeMode | null;
  material?: ThemeMaterial;
  preset?: AppearancePreset;
  lowPerformance?: boolean;
  accentColor?: AccentColorPreference;
  fontScale?: FontScalePreference;
  children: React.ReactNode;
}) {
  const system = useColorScheme();
  const systemMode: ThemeMode = system === 'light' ? 'light' : 'dark';
  const theme = useMemo(() => {
    // Aurora has a glass default for callers that do not specify a
    // material. Once App passes the persisted choice, that choice wins:
    // selecting Solid must not be overridden by the preset name.
    const effectiveMaterial: ThemeMaterial =
      material ?? (preset === 'aurora' ? 'glass' : 'solid');
    const base = preset
      ? themeForPreset(preset, systemMode, effectiveMaterial, lowPerformance)
      : themeFor(override ?? systemMode, effectiveMaterial);
    return withThemePreferences(base, accentColor, fontScale);
  }, [
    override,
    material,
    preset,
    lowPerformance,
    systemMode,
    accentColor,
    fontScale,
  ]);

  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}
