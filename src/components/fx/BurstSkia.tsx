import { BlurMask, Canvas, Circle, Group } from '@shopify/react-native-skia';
import { useEffect, useMemo } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import { Easing, useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';
import { useTheme } from '@/theme';

type Dot = { angle: number; dist: number; size: number; color: string };

function Spark({ dot, t, cx, cy }: { dot: Dot; t: SharedValue<number>; cx: number; cy: number }) {
  const x = useDerivedValue(() => cx + Math.cos(dot.angle) * dot.dist * t.value);
  const y = useDerivedValue(() => cy + Math.sin(dot.angle) * dot.dist * t.value + 60 * t.value * t.value);
  const o = useDerivedValue(() => 1 - t.value * t.value);
  return <Circle cx={x} cy={y} r={dot.size} color={dot.color} opacity={o} />;
}

/** One-shot celebration: a glowing ring grows from the centre while sparks fly out and fall. */
export function Burst({ color }: { color?: string }) {
  const { colors } = useTheme();
  const { width, height } = useWindowDimensions();
  const cx = width / 2;
  const cy = height * 0.42;
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withTiming(1, { duration: 1100, easing: Easing.out(Easing.cubic) });
  }, [t]);
  const dots = useMemo<Dot[]>(() => {
    const palette = [color ?? colors.glow[2], colors.glow[0], colors.glow[1], '#FFFFFF'];
    return Array.from({ length: 34 }, (_, i) => ({
      angle: (i / 34) * Math.PI * 2 + (i % 3) * 0.21,
      dist: 110 + ((i * 53) % 150),
      size: 3 + ((i * 7) % 5),
      color: palette[i % palette.length],
    }));
  }, [color, colors.glow]);
  const r = useDerivedValue(() => 40 + 150 * t.value);
  const ringO = useDerivedValue(() => 0.9 * (1 - t.value));
  return (
    <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Circle cx={cx} cy={cy} r={r} style="stroke" strokeWidth={10} color={color ?? colors.glow[2]} opacity={ringO}>
        <BlurMask blur={12} style="solid" />
      </Circle>
      <Group>
        {dots.map((d, i) => <Spark key={i} dot={d} t={t} cx={cx} cy={cy} />)}
      </Group>
    </Canvas>
  );
}
