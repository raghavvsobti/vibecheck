import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import type { Palette } from './colors';
import { themeById, themes, type ThemeId } from './themes';

/** 'system' follows the phone: Night Show when it is dark, Matinee when it is light. */
export type ThemeChoice = 'system' | ThemeId;

type ThemeValue = {
  colors: Palette;
  isDark: boolean;
  choice: ThemeChoice;
  setChoice: (c: ThemeChoice) => void;
};

const KEY = 'vibecheck-theme';
const ThemeContext = createContext<ThemeValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [choice, setChoiceState] = useState<ThemeChoice>('system');

  // The pick is saved on the phone and read back on launch.
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((v) => {
        if (v === 'system' || themeById(v)) setChoiceState(v as ThemeChoice);
      })
      .catch(() => {});
  }, []);

  const value = useMemo(() => {
    const theme = (choice === 'system' ? undefined : themeById(choice)) ?? themeById(system === 'light' ? 'matinee' : 'night') ?? themes[0];
    const setChoice = (c: ThemeChoice) => {
      setChoiceState(c);
      AsyncStorage.setItem(KEY, c).catch(() => {});
    };
    return { colors: theme.colors, isDark: theme.isDark, choice, setChoice };
  }, [choice, system]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const v = useContext(ThemeContext);
  if (!v) throw new Error('useTheme must be used inside ThemeProvider');
  return v;
}

export * from './colors';
export * from './themes';
