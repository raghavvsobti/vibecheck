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
  /** The solid colour of hero walls: sign-in, the vibe type card, the recap. White text reads on it. */
  wall: string;
  /** Three brand colours for glow and gradients. */
  glow: [string, string, string];
  verdictBg: Record<Verdict, string>;
  verdictFg: Record<Verdict, string>;
  verdictSolid: Record<Verdict, string>;
};

// The four brand inks. Cobalt is the wall, mango is the action, magenta is love, sky is timepass.
export const ink = { cobalt: '#3346FF', mango: '#FFC83D', magenta: '#FF3D7F', sky: '#5CC8FF', chalk: '#F6F1E4', night: '#0F1226', black: '#14110A' };

// Light: matinee. Pale periwinkle paper with cobalt actions.
export const light: Palette = {
  bg: '#ECEEFF',
  card: '#FFFFFF',
  fill: '#DCE0FA',
  thumb: '#FFFFFF',
  text: '#0F1226',
  text2: '#3A3F63',
  muted: '#6B7096',
  sep: '#C5CAEE',
  accent: ink.cobalt,
  onAccent: '#FFFFFF',
  link: '#2434D9',
  chip: '#0F1226',
  onChip: '#FFFFFF',
  okBg: '#DDF5EA',
  ok: '#0E8A55',
  loved: '#E91E63',
  wall: ink.cobalt,
  glow: [ink.cobalt, ink.magenta, ink.mango],
  verdictBg: { loved: '#FFE0EA', liked: '#FFF1C9', timepass: '#DDF3FF', skip: '#E7E5DE' },
  verdictFg: { loved: '#C2104F', liked: '#8A5A00', timepass: '#0B6A9E', skip: '#5A574E' },
  verdictSolid: { loved: ink.magenta, liked: ink.mango, timepass: ink.sky, skip: '#B9B4A6' },
};

// Dark: night show. Cinema-hall navy, chalk text, mango actions.
export const dark: Palette = {
  bg: ink.night,
  card: '#191D3A',
  fill: '#262B55',
  thumb: '#4A5085',
  text: ink.chalk,
  text2: '#C9C8DA',
  muted: '#8D90B3',
  sep: '#2F3566',
  accent: ink.mango,
  onAccent: ink.black,
  link: ink.mango,
  chip: ink.chalk,
  onChip: ink.night,
  okBg: '#143A2C',
  ok: '#3DDC97',
  loved: ink.magenta,
  wall: ink.cobalt,
  glow: [ink.cobalt, ink.magenta, ink.mango],
  verdictBg: { loved: '#4A1530', liked: '#4A3A0F', timepass: '#12384F', skip: '#2B2F4F' },
  verdictFg: { loved: '#FF7FAB', liked: ink.mango, timepass: ink.sky, skip: '#B9B4A6' },
  verdictSolid: { loved: ink.magenta, liked: ink.mango, timepass: ink.sky, skip: '#B9B4A6' },
};

/** Text colour that reads on each solid verdict colour. */
export const onVerdict: Record<Verdict, string> = { loved: '#FFFFFF', liked: ink.black, timepass: ink.black, skip: ink.black };

/** Display face for titles, numbers and stickers. Weight lives in the family, so fontWeight stays normal. */
export const display = { fontFamily: 'Bricolage', fontWeight: 'normal' as const };

export const radius = { sm: 8, md: 12, lg: 16, xl: 22 };
export const spring = { damping: 14, stiffness: 220, mass: 0.6 };
