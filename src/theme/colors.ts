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
  /** Three brand colours for glow and gradients. */
  glow: [string, string, string];
  verdictBg: Record<Verdict, string>;
  verdictFg: Record<Verdict, string>;
  verdictSolid: Record<Verdict, string>;
};

// Light: clean paper with a violet accent.
export const light: Palette = {
  bg: '#F4F2F8',
  card: '#FFFFFF',
  fill: '#E7E3EF',
  thumb: '#FFFFFF',
  text: '#0C0A12',
  text2: '#3A3644',
  muted: '#6F6A7C',
  sep: '#CFC9DB',
  accent: '#6B3BFF',
  onAccent: '#FFFFFF',
  link: '#5A2BE8',
  chip: '#0C0A12',
  onChip: '#FFFFFF',
  okBg: '#E8F5EC',
  ok: '#1E7B3A',
  loved: '#FF2D78',
  glow: ['#6B3BFF', '#FF2D78', '#9BE000'],
  verdictBg: { loved: '#FFE2EC', liked: '#EAE3FF', timepass: '#FFF1D1', skip: '#EDEBF2' },
  verdictFg: { loved: '#C2104F', liked: '#4A1FD1', timepass: '#8A5A00', skip: '#55515F' },
  verdictSolid: { loved: '#FF2D78', liked: '#6B3BFF', timepass: '#C77C00', skip: '#6F6A7C' },
};

// Dark: ink black with a volt lime accent, hot pink and violet for glow.
export const dark: Palette = {
  bg: '#0C0A12',
  card: '#16131F',
  fill: '#231F2F',
  thumb: '#4A4558',
  text: '#FFFFFF',
  text2: '#D6D2E0',
  muted: '#9A94AB',
  sep: '#2D2839',
  accent: '#C8FF3E',
  onAccent: '#0C0A12',
  link: '#C8FF3E',
  chip: '#FFFFFF',
  onChip: '#0C0A12',
  okBg: '#1E3A27',
  ok: '#5BD47E',
  loved: '#FF3D8B',
  glow: ['#7C4DFF', '#FF3D8B', '#C8FF3E'],
  verdictBg: { loved: '#3A1428', liked: '#221A45', timepass: '#3A2E12', skip: '#231F2F' },
  verdictFg: { loved: '#FF7DB0', liked: '#A98DFF', timepass: '#F2C25B', skip: '#B0AABF' },
  verdictSolid: { loved: '#FF3D8B', liked: '#7C4DFF', timepass: '#D9920A', skip: '#6F6A7C' },
};

export const radius = { sm: 8, md: 12, lg: 16, xl: 22 };
export const spring = { damping: 14, stiffness: 220, mass: 0.6 };
