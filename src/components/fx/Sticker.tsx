import { Canvas, Group, LinearGradient, Path, Rect, vec } from '@shopify/react-native-skia';
import { useEffect, useMemo } from 'react';
import { Text, View } from 'react-native';
import { Easing, useDerivedValue, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import { stickerPath, stickerTilt, stickerWords } from './shapes';
import { display, ink, onVerdict, useTheme, type Verdict } from '@/theme';

type Props = { verdict: Verdict; size?: number; /** A light band sweeps across, like foil. */ shine?: boolean; dim?: boolean };

/** A die-cut verdict sticker: its own shape per verdict, a chalk edge and a hard shadow. */
export function Sticker({ verdict, size = 84, shine = false, dim = false }: Props) {
  const { colors } = useTheme();
  const still = useReducedMotion();
  const edge = Math.max(3, size * 0.05);
  const pad = edge + 5;
  const box = size + pad * 2;
  const path = useMemo(() => stickerPath(verdict, box, size / 2), [verdict, box, size]);
  const sweep = useSharedValue(0);
  const on = shine && !still;
  useEffect(() => {
    if (!on) return;
    sweep.value = withDelay(500, withRepeat(withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.quad) }), -1, false));
  }, [on, sweep]);
  const band = useDerivedValue(() => [{ translateX: -box + sweep.value * box * 2.4 }, { skewX: -0.4 }]);
  const [top, bottom] = stickerWords[verdict];
  const fs = size * (verdict === 'skip' ? 0.25 : 0.2);

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', opacity: dim ? 0.45 : 1, transform: [{ rotate: `${stickerTilt[verdict]}deg` }] }}>
      <Canvas pointerEvents="none" style={{ position: 'absolute', width: box, height: box, left: -pad, top: -pad }}>
        <Group transform={[{ translateX: 2.5 }, { translateY: 4 }]}>
          <Path path={path} color="#000000" opacity={0.4} style="stroke" strokeWidth={edge * 2} strokeJoin="round" />
          <Path path={path} color="#000000" opacity={0.4} />
        </Group>
        <Path path={path} color={ink.chalk} style="stroke" strokeWidth={edge * 2} strokeJoin="round" />
        <Path path={path} color={colors.verdictSolid[verdict]} />
        {shine ? (
          <Group clip={path}>
            <Group transform={band}>
              <Rect x={0} y={-box} width={box * 0.34} height={box * 3}>
                <LinearGradient start={vec(0, 0)} end={vec(box * 0.34, 0)} colors={['#FFFFFF00', '#FFFFFF99', '#FFFFFF00']} />
              </Rect>
            </Group>
          </Group>
        ) : null}
      </Canvas>
      <Text style={{ ...display, fontSize: fs, lineHeight: fs * 0.98, textAlign: 'center', color: onVerdict[verdict], letterSpacing: 0.3 }}>{bottom ? `${top}\n${bottom}` : top}</Text>
    </View>
  );
}
