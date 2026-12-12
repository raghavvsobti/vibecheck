import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useColorScheme } from 'react-native';
import type { Palette } from './colors';
import { themeById, themes, type ThemeId } from './themes';
import { applyVerdictPack, verdictPackById, verdictPacks, type VerdictPackId } from './verdictPacks';

/** 'system' follows the phone: Night Show when it is dark, Matinee when it is light. */
export type ThemeChoice = 'system' | ThemeId;

type ThemeValue = {
  colors: Palette;
  isDark: boolean;
  choice: ThemeChoice;
  setChoice: (c: ThemeChoice) => void;
  /** The verdict style: which words and stickers the four verdicts use on this phone. */
  verdictPack: VerdictPackId;
  setVerdictPack: (id: VerdictPackId) => void;
};

const KEY = 'vibecheck-theme';
const PACK_KEY = 'vibecheck-verdicts';
const ThemeContext = createContext<ThemeValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [choice, setChoiceState] = useState<ThemeChoice>('system');
  const [pack, setPackState] = useState<VerdictPackId>('classic');

  // The pick is saved on the phone and read back on launch.
  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((v) => {
        if (v === 'system' || themeById(v)) setChoiceState(v as ThemeChoice);
      })
      .catch(() => {});
    AsyncStorage.getItem(PACK_KEY)
      .then((v) => {
        const found = verdictPackById(v);
        if (found) {
          applyVerdictPack(found);
          setPackState(found.id);
        }
      })
      .catch(() => {});
  }, []);

  const value = useMemo(() => {
    const theme = (choice === 'system' ? undefined : themeById(choice)) ?? themeById(system === 'light' ? 'matinee' : 'night') ?? themes[0];
    const setChoice = (c: ThemeChoice) => {
      setChoiceState(c);
      AsyncStorage.setItem(KEY, c).catch(() => {});
    };
    const setVerdictPack = (id: VerdictPackId) => {
      // Swap the words and art first, then change state so every screen redraws with them.
      applyVerdictPack(verdictPackById(id) ?? verdictPacks[0]);
      setPackState(id);
      AsyncStorage.setItem(PACK_KEY, id).catch(() => {});
    };
    return { colors: theme.colors, isDark: theme.isDark, choice, setChoice, verdictPack: pack, setVerdictPack };
  }, [choice, system, pack]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const v = useContext(ThemeContext);
  if (!v) throw new Error('useTheme must be used inside ThemeProvider');
  return v;
}

export * from './colors';
export * from './themes';
export * from './verdictPacks';
