import { Canvas, Group, LinearGradient, Rect, vec } from '@shopify/react-native-skia';
import { Image } from 'expo-image';
import { memo, useEffect, useMemo } from 'react';
import { View } from 'react-native';
import { Easing, useDerivedValue, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import { stickerPath, stickerTilt } from './shapes';
import { ART_PAD, ART_SCALE } from './stickerArt';
import { stickerArt, useTheme, verdictLabel, type Verdict } from '@/theme';

type Props = { verdict: Verdict; size?: number; /** A light band sweeps across, like foil. */ shine?: boolean; dim?: boolean };

/** The foil band. Only mounted on the few stickers that shine, so lists never pay for a canvas. */
function Foil({ verdict, size }: { verdict: Verdict; size: number }) {
  const still = useReducedMotion();
  const path = useMemo(() => stickerPath(verdict, size, size / 2), [verdict, size]);
  const sweep = useSharedValue(0);
  useEffect(() => {
    if (still) return;
    sweep.value = withDelay(500, withRepeat(withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.quad) }), -1, false));
  }, [still, sweep]);
  const band = useDerivedValue(() => [{ translateX: -size + sweep.value * size * 2.4 }, { skewX: -0.4 }]);
  return (
    <Canvas pointerEvents="none" style={{ position: 'absolute', width: size, height: size }}>
      <Group clip={path}>
        <Group transform={band}>
          <Rect x={0} y={-size} width={size * 0.34} height={size * 3}>
            <LinearGradient start={vec(0, 0)} end={vec(size * 0.34, 0)} colors={['#FFFFFF00', '#FFFFFF99', '#FFFFFF00']} />
          </Rect>
        </Group>
      </Group>
    </Canvas>
  );
}

/** A die-cut verdict sticker: its own shape per verdict, a chalk edge and a hard shadow. */
export const Sticker = memo(function Sticker({ verdict, size = 84, shine = false, dim = false }: Props) {
  // Reading the style here makes the sticker redraw when it changes, even inside memo.
  useTheme();
  const box = size * ART_SCALE;
  return (
    <View style={{ width: size, height: size, opacity: dim ? 0.45 : 1, transform: [{ rotate: `${stickerTilt[verdict]}deg` }] }}>
      <Image source={stickerArt[verdict]} accessibilityLabel={verdictLabel[verdict]} style={{ position: 'absolute', width: box, height: box, left: -size * ART_PAD, top: -size * ART_PAD }} contentFit="contain" />
      {shine ? <Foil verdict={verdict} size={size} /> : null}
    </View>
  );
});
