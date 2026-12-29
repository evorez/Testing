import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import {
  darkTheme,
  themeFor,
  themeForPreset,
  type AppearancePreset,
  type Theme,
  type ThemeMaterial,
  type ThemeMode,
} from './index';

const ThemeContext = createContext<Theme>(darkTheme);

export function useTheme(): Theme {
  return useContext(ThemeContext);
}

/** Appearance and material are independent, with an opaque performance fallback. */
export function ThemeProvider({
  override,
  material = 'solid',
  preset,
  lowPerformance = false,
  children,
}: {
  override?: ThemeMode | null;
  material?: ThemeMaterial;
  preset?: AppearancePreset;
  lowPerformance?: boolean;
  children: React.ReactNode;
}) {
  const system = useColorScheme();
  const systemMode: ThemeMode = system === 'light' ? 'light' : 'dark';
  const theme = useMemo(() => {
    if (preset) {
      // Aurora is the glass preset; lowPerformance is its explicit opaque
      // fallback. Other named presets are intentionally solid.
      const effectiveMaterial: ThemeMaterial =
        preset === 'aurora' && !lowPerformance ? 'glass' : 'solid';
      return themeForPreset(
        preset,
        systemMode,
        effectiveMaterial,
        lowPerformance,
      );
    }
    const mode = override ?? systemMode;
    return themeFor(mode, material);
  }, [override, material, preset, lowPerformance, systemMode]);

  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}
