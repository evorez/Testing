import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';
import { darkTheme, lightTheme, type Theme, type ThemeMode } from './index';

const ThemeContext = createContext<Theme>(darkTheme);

export function useTheme(): Theme {
  return useContext(ThemeContext);
}

/**
 * Follows the system appearance, but the user can force a mode from Settings.
 * `override` of null means "follow the system".
 */
export function ThemeProvider({
  override,
  children,
}: {
  override?: ThemeMode | null;
  children: React.ReactNode;
}) {
  const system = useColorScheme();
  const theme = useMemo(() => {
    const mode = override ?? (system === 'light' ? 'light' : 'dark');
    return mode === 'light' ? lightTheme : darkTheme;
  }, [override, system]);

  return <ThemeContext.Provider value={theme}>{children}</ThemeContext.Provider>;
}
