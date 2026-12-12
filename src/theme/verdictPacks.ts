import type { Verdict } from '@/lib/types';

/**
 * A verdict style: the words (and sticker art) for the same four verdicts.
 * What is saved is always loved, liked, timepass or skip. The style only changes how your phone shows them,
 * so a friend on another style sees their own words for your check-in.
 */
export type VerdictPackId = 'classic' | 'desi' | 'genz' | 'critic' | 'scores';
export type VerdictPack = {
  id: VerdictPackId;
  name: string;
  note: string;
  label: Record<Verdict, string>;
  /** How it reads after a name: "Aisha loved it", "Omar says flop". */
  said: Record<Verdict, string>;
  art: Record<Verdict, number>;
};

const says = (l: Record<Verdict, string>): Record<Verdict, string> => ({
  loved: `says ${l.loved.toLowerCase()}`,
  liked: `says ${l.liked.toLowerCase()}`,
  timepass: `says ${l.timepass.toLowerCase()}`,
  skip: `says ${l.skip.toLowerCase()}`,
});

const classic: Record<Verdict, string> = { loved: 'Loved it', liked: 'Liked it', timepass: 'Timepass', skip: 'Skip' };
const desi: Record<Verdict, string> = { loved: 'Paisa vasool', liked: 'Mast hai', timepass: 'Timepass', skip: 'Bakwaas' };
const genz: Record<Verdict, string> = { loved: 'Slaps', liked: 'Valid', timepass: 'Mid', skip: 'Flop' };
const critic: Record<Verdict, string> = { loved: 'Masterpiece', liked: 'Worth it', timepass: 'Fine', skip: 'Avoid' };
const scores: Record<Verdict, string> = { loved: '10/10', liked: '8/10', timepass: '5/10', skip: '2/10' };

export const verdictPacks: VerdictPack[] = [
  {
    id: 'classic',
    name: 'Classic',
    note: 'Loved it to Skip',
    label: classic,
    said: { loved: 'loved it', liked: 'liked it', timepass: 'says timepass', skip: 'says skip' },
    art: {
      loved: require('../../assets/stickers/loved.png'),
      liked: require('../../assets/stickers/liked.png'),
      timepass: require('../../assets/stickers/timepass.png'),
      skip: require('../../assets/stickers/skip.png'),
    },
  },
  {
    id: 'desi',
    name: 'Desi',
    note: 'Paisa vasool to Bakwaas',
    label: desi,
    said: says(desi),
    art: {
      loved: require('../../assets/stickers/desi/loved.png'),
      liked: require('../../assets/stickers/desi/liked.png'),
      timepass: require('../../assets/stickers/desi/timepass.png'),
      skip: require('../../assets/stickers/desi/skip.png'),
    },
  },
  {
    id: 'genz',
    name: 'Gen Z',
    note: 'Slaps to Flop',
    label: genz,
    said: { loved: 'says it slaps', liked: 'says valid', timepass: 'says mid', skip: 'says flop' },
    art: {
      loved: require('../../assets/stickers/genz/loved.png'),
      liked: require('../../assets/stickers/genz/liked.png'),
      timepass: require('../../assets/stickers/genz/timepass.png'),
      skip: require('../../assets/stickers/genz/skip.png'),
    },
  },
  {
    id: 'critic',
    name: 'Critic',
    note: 'Masterpiece to Avoid',
    label: critic,
    said: { loved: 'calls it a masterpiece', liked: 'says worth it', timepass: 'says fine', skip: 'says avoid' },
    art: {
      loved: require('../../assets/stickers/critic/loved.png'),
      liked: require('../../assets/stickers/critic/liked.png'),
      timepass: require('../../assets/stickers/critic/timepass.png'),
      skip: require('../../assets/stickers/critic/skip.png'),
    },
  },
  {
    id: 'scores',
    name: 'Scores',
    note: '10/10 to 2/10',
    label: scores,
    said: { loved: 'gave 10/10', liked: 'gave 8/10', timepass: 'gave 5/10', skip: 'gave 2/10' },
    art: {
      loved: require('../../assets/stickers/scores/loved.png'),
      liked: require('../../assets/stickers/scores/liked.png'),
      timepass: require('../../assets/stickers/scores/timepass.png'),
      skip: require('../../assets/stickers/scores/skip.png'),
    },
  },
];

export const verdictPackById = (id: string | null | undefined) => verdictPacks.find((p) => p.id === id);

/**
 * The words and art in use right now. These three objects are filled in place when the style changes,
 * and the theme context changes with them, so every screen that reads the theme redraws with the new words.
 */
export const verdictLabel: Record<Verdict, string> = { ...verdictPacks[0].label };
export const verdictSaid: Record<Verdict, string> = { ...verdictPacks[0].said };
export const stickerArt: Record<Verdict, number> = { ...verdictPacks[0].art };

export function applyVerdictPack(pack: VerdictPack) {
  Object.assign(verdictLabel, pack.label);
  Object.assign(verdictSaid, pack.said);
  Object.assign(stickerArt, pack.art);
}
