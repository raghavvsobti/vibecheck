export type Verdict = 'loved' | 'liked' | 'timepass' | 'skip';

export const verdictLabel: Record<Verdict, string> = {
  loved: 'Loved it',
  liked: 'Liked it',
  timepass: 'Timepass',
  skip: 'Skip',
};

export const verdicts: Verdict[] = ['loved', 'liked', 'timepass', 'skip'];

export type Palette = {
  bg: string;
  card: string;
  fill: string;
  thumb: string;
  text: string;
  text2: string;
  muted: string;
  sep: string;
  accent: string;
  onAccent: string;
  link: string;
  chip: string;
  onChip: string;
  okBg: string;
  ok: string;
  loved: string;
  verdictBg: Record<Verdict, string>;
  verdictFg: Record<Verdict, string>;
  verdictSolid: Record<Verdict, string>;
};

// Light: iOS system look.
export const light: Palette = {
  bg: '#F2F2F7',
  card: '#FFFFFF',
  fill: '#E3E3E8',
  thumb: '#FFFFFF',
  text: '#000000',
  text2: '#3A3A3C',
  muted: '#6E6E73',
  sep: '#C6C6C8',
  accent: '#0071E3',
  onAccent: '#FFFFFF',
  link: '#0066CC',
  chip: '#1C1C1E',
  onChip: '#FFFFFF',
  okBg: '#E8F5EC',
  ok: '#1E7B3A',
  loved: '#FF2D55',
  verdictBg: { loved: '#FFE4EA', liked: '#E1EEFF', timepass: '#FFF1D1', skip: '#EDEDF0' },
  verdictFg: { loved: '#C2103B', liked: '#0058B0', timepass: '#8A5A00', skip: '#55555A' },
  verdictSolid: { loved: '#FF2D55', liked: '#0071E3', timepass: '#C77C00', skip: '#6E6E73' },
};

// Dark: cinema black with a red accent. Swap the red for your own brand color before launch.
export const dark: Palette = {
  bg: '#141414',
  card: '#1F1F1F',
  fill: '#2B2B2B',
  thumb: '#4A4A4A',
  text: '#FFFFFF',
  text2: '#D2D2D2',
  muted: '#A3A3A3',
  sep: '#333333',
  accent: '#E50914',
  onAccent: '#FFFFFF',
  link: '#FF5A5F',
  chip: '#FFFFFF',
  onChip: '#000000',
  okBg: '#1E3A27',
  ok: '#5BD47E',
  loved: '#E50914',
  verdictBg: { loved: '#3D1A20', liked: '#14283F', timepass: '#3A2E12', skip: '#2B2B2B' },
  verdictFg: { loved: '#FF7A93', liked: '#6FB1FF', timepass: '#F2C25B', skip: '#B3B3B3' },
  verdictSolid: { loved: '#E50914', liked: '#0071E3', timepass: '#C77C00', skip: '#6E6E73' },
};

export const radius = { sm: 8, md: 12, lg: 16, xl: 22 };
export const spring = { damping: 14, stiffness: 220, mass: 0.6 };
