import { dark, ink, light, type Palette } from './colors';

export type ThemeId = 'night' | 'matinee' | 'chai' | 'monsoon' | 'gulabi' | 'blackout';
export type Theme = { id: ThemeId; name: string; note: string; isDark: boolean; colors: Palette };

/** Builds a dark palette from its surfaces, wall and action colour. Verdict colours stay the same in every theme. */
function night(p: { bg: string; card: string; fill: string; sep: string; thumb: string; text2: string; muted: string; accent: string; onAccent: string; wall: string }): Palette {
  return { ...dark, ...p, link: p.accent, onChip: p.bg, glow: [p.wall, ink.magenta, p.accent], verdictBg: { ...dark.verdictBg, skip: p.fill } };
}

/** Builds a light palette the same way. */
function day(p: { bg: string; fill: string; sep: string; text: string; text2: string; muted: string; accent: string; onAccent: string; link: string; wall: string }): Palette {
  return { ...light, ...p, chip: p.text, glow: [p.wall, ink.magenta, ink.mango] };
}

export const themes: Theme[] = [
  { id: 'night', name: 'Night Show', note: 'Navy, cobalt and mango', isDark: true, colors: dark },
  { id: 'matinee', name: 'Matinee', note: 'Light, with cobalt', isDark: false, colors: light },
  {
    id: 'chai',
    name: 'Chai Tapri',
    note: 'Warm brown and brick',
    isDark: true,
    colors: night({ bg: '#1A110D', card: '#281A14', fill: '#3A261D', sep: '#4A3226', thumb: '#6B4A3A', text2: '#DDCFC3', muted: '#A38D7E', accent: '#FFD166', onAccent: ink.black, wall: '#D94F2B' }),
  },
  {
    id: 'monsoon',
    name: 'Monsoon',
    note: 'Deep teal and coral',
    isDark: true,
    colors: night({ bg: '#07191B', card: '#0F2629', fill: '#17363A', sep: '#1F464B', thumb: '#33666C', text2: '#C5D9D8', muted: '#7FA19F', accent: '#FF8A66', onAccent: ink.black, wall: '#0B8F80' }),
  },
  {
    id: 'gulabi',
    name: 'Gulabi',
    note: 'Light, with hot pink',
    isDark: false,
    colors: day({ bg: '#FFEFF3', fill: '#FAD7E0', sep: '#F0BCCB', text: '#2A0A16', text2: '#5C2C3B', muted: '#946473', accent: '#D81B60', onAccent: '#FFFFFF', link: '#B3124C', wall: '#D81B60' }),
  },
  {
    id: 'blackout',
    name: 'Blackout',
    note: 'True black, saves battery',
    isDark: true,
    colors: night({ bg: '#000000', card: '#121212', fill: '#1F1F1F', sep: '#2B2B2B', thumb: '#4A4A4A', text2: '#CFCFCF', muted: '#8C8C8C', accent: ink.chalk, onAccent: ink.black, wall: '#262626' }),
  },
];

export const themeById = (id: string | null | undefined) => themes.find((t) => t.id === id);
