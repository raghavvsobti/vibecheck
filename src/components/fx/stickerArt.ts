import type { Verdict } from '@/theme';

/** Pre-drawn sticker art, 512 px with a 36 px margin around a 440 px sticker for the edge and shadow. */
export const stickerArt: Record<Verdict, number> = {
  loved: require('../../../assets/stickers/loved.png'),
  liked: require('../../../assets/stickers/liked.png'),
  timepass: require('../../../assets/stickers/timepass.png'),
  skip: require('../../../assets/stickers/skip.png'),
};
export const ART_SCALE = 512 / 440;
export const ART_PAD = 36 / 440;
