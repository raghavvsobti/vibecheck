import { BlurMask, Canvas, Circle, FractalNoise, Group, Rect } from '@shopify/react-native-skia';
import { useEffect, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { Easing, useDerivedValue, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useTheme } from '@/theme';

type Props = {
  /** 0 to 1. How strong the colour glow is. */
  strength?: number;
  /** Film grain on top. */
  grain?: boolean;
  /** Slow drift. Off for small cards and lists. */
  animated?: boolean;
  colors?: [string, string, string];
  style?: StyleProp<ViewStyle>;
};

const TAU = Math.PI * 2;

/** Soft glowing colour orbs with film grain. Sits behind content and never takes touches. */
export function Aurora({ strength = 0.55, grain = true, animated = true, colors, style }: Props) {
  const theme = useTheme();
  const [a, b, c] = colors ?? theme.colors.glow;
  const [size, setSize] = useState({ w: 0, h: 0 });
  const still = useReducedMotion();
  const t = useSharedValue(0);
  const move = animated && !still;

  useEffect(() => {
    if (!move) return;
    t.value = withRepeat(withTiming(1, { duration: 16000, easing: Easing.linear }), -1, false);
    return () => {
      t.value = 0;
    };
  }, [move, t]);

  const { w, h } = size;
  const r = Math.max(w, h) * 0.3;
  const x1 = useDerivedValue(() => w * (0.18 + 0.1 * Math.sin(t.value * TAU)));
  const y1 = useDerivedValue(() => h * (0.16 + 0.08 * Math.cos(t.value * TAU)));
  const x2 = useDerivedValue(() => w * (0.86 + 0.1 * Math.cos(t.value * TAU + 1.2)));
  const y2 = useDerivedValue(() => h * (0.72 + 0.1 * Math.sin(t.value * TAU + 1.2)));
  const x3 = useDerivedValue(() => w * (0.7 + 0.12 * Math.sin(t.value * TAU + 2.6)));
  const y3 = useDerivedValue(() => h * (0.08 + 0.06 * Math.cos(t.value * TAU + 2.6)));

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (Math.abs(width - w) > 1 || Math.abs(height - h) > 1) setSize({ w: width, h: height });
  };

  return (
    <View pointerEvents="none" onLayout={onLayout} style={[StyleSheet.absoluteFill, style]}>
      {w > 0 && h > 0 ? (
        <Canvas style={StyleSheet.absoluteFill}>
          <Group opacity={strength}>
            <Circle cx={x1} cy={y1} r={r} color={a}>
              <BlurMask blur={r * 0.55} style="normal" />
            </Circle>
            <Circle cx={x2} cy={y2} r={r * 0.9} color={b}>
              <BlurMask blur={r * 0.55} style="normal" />
            </Circle>
            <Circle cx={x3} cy={y3} r={r * 0.45} color={c} opacity={0.45}>
              <BlurMask blur={r * 0.4} style="normal" />
            </Circle>
          </Group>
          {grain ? (
            <Rect x={0} y={0} width={w} height={h} opacity={0.16} blendMode="overlay">
              <FractalNoise freqX={0.85} freqY={0.85} octaves={2} seed={7} />
            </Rect>
          ) : null}
        </Canvas>
      ) : null}
    </View>
  );
}
