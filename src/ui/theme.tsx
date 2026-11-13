import React, { createContext, useContext, useMemo } from 'react';
import { useColorScheme } from 'react-native';

export type ThemeMode = 'system' | 'light' | 'dark';

export interface Palette {
  dark: boolean;
  today: string;
  next: string;
  someday: string;
  ink: string;
  muted: string;
  background: string;
  divider: string;
  highlight: string;
  error: string;
}

export const light: Palette = {
  dark: false,
  today: '#FAF8F3',
  next: '#F3E9C9',
  someday: '#D9C4A0',
  ink: '#2B2B2B',
  muted: '#8A8A8A',
  background: '#ECEAE4',
  divider: '#C8C2B4',
  highlight: 'rgba(0,0,0,0.06)',
  error: '#B3261E',
};

export const dark: Palette = {
  dark: true,
  today: '#2A2722',
  next: '#332D1E',
  someday: '#3A3022',
  ink: '#EDE6D6',
  muted: '#9A9284',
  background: '#141312',
  divider: '#45403A',
  highlight: 'rgba(255,255,255,0.08)',
  error: '#F2B8B5',
};

export function isThemeMode(v: unknown): v is ThemeMode {
  return v === 'system' || v === 'light' || v === 'dark';
}

const ThemeContext = createContext<Palette>(light);

export function ThemeProvider({
  mode,
  children,
}: {
  mode: ThemeMode;
  children: React.ReactNode;
}) {
  const scheme = useColorScheme();
  const palette =
    mode === 'dark' || (mode === 'system' && scheme === 'dark') ? dark : light;
  return (
    <ThemeContext.Provider value={palette}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): Palette {
  return useContext(ThemeContext);
}

export function useStyles<T>(make: (c: Palette) => T): T {
  const c = useTheme();
  return useMemo(() => make(c), [make, c]);
}

export interface ThemeModeControl {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
}

const ThemeModeContext = createContext<ThemeModeControl>({
  mode: 'system',
  setMode: () => {},
});

export const ThemeModeProvider = ThemeModeContext.Provider;

export function useThemeMode(): ThemeModeControl {
  return useContext(ThemeModeContext);
}
