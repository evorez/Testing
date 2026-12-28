import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import {
  darkTheme,
  themeFor,
  type Theme,
  type ThemeMaterial,
  type ThemeMode,
} from './index';

const ThemeContext = createContext<Theme>(darkTheme);

export function useTheme(): Theme {
  return useContext(ThemeContext);
}

/**
 * Follows the system appearance, but the user can force a mode from
 * Settings. `override` of null means "follow the system".
 *
 * The material is separate from the mode: iOS treats appearance and
 * material as two axes, and so does this — a user can want the dark
 * AMOLED appearance with the glass material, or the light one with
 * either.
 */
export function ThemeProvider({
  override,
  material = 'solid',
  children,
}: {
  override?: ThemeMode | null;
  material?: ThemeMaterial;
  children: React.ReactNode;
}) {
  const system = useColorScheme();
  const theme = useMemo(() => {
    const mode = override ?? (system === 'light' ? 'light' : 'dark');
    return themeFor(mode, material);
  }, [override, material, system]);

  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}
