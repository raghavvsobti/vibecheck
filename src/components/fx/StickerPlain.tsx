import { Image } from 'expo-image';
import { View } from 'react-native';
import { stickerTilt } from './shapes';
import { ART_PAD, ART_SCALE } from './stickerArt';
import { stickerArt, useTheme, verdictLabel, type Verdict } from '@/theme';

type Props = { verdict: Verdict; size?: number; shine?: boolean; dim?: boolean };

/** A die-cut verdict sticker. On web it is the plain art with no foil sweep. */
export function Sticker({ verdict, size = 84, dim = false }: Props) {
  // Reading the style here makes the sticker redraw when it changes, even inside memo.
  useTheme();
  const box = size * ART_SCALE;
  return (
    <View style={{ width: size, height: size, opacity: dim ? 0.45 : 1, transform: [{ rotate: `${stickerTilt[verdict]}deg` }] }}>
      <Image source={stickerArt[verdict]} accessibilityLabel={verdictLabel[verdict]} style={{ position: 'absolute', width: box, height: box, left: -size * ART_PAD, top: -size * ART_PAD }} contentFit="contain" />
    </View>
  );
}
