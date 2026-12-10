import { BlurMask, Canvas, Circle, Path, SweepGradient, vec } from '@shopify/react-native-skia';
import { useEffect, useMemo, type ReactNode } from 'react';
import { View } from 'react-native';
import { useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useTheme } from '@/theme';
import { ease } from '@/theme/motion';

type Props = {
  /** 0 to 1. */
  value: number;
  size?: number;
  stroke?: number;
  colors?: string[];
  delay?: number;
  children?: ReactNode;
};

/** A glowing progress ring that sweeps to its value. Content sits in the middle. */
export function GlowRing({ value, size = 96, stroke = 9, colors, delay = 150, children }: Props) {
  const theme = useTheme();
  const still = useReducedMotion();
  const pad = stroke + 10;
  const box = size + pad * 2;
  const c = box / 2;
  const r = size / 2 - stroke / 2;
  const end = useSharedValue(0);
  const target = Math.max(0, Math.min(1, value));

  useEffect(() => {
    end.value = still ? target : withDelay(delay, withTiming(target, { duration: 900, easing: ease }));
  }, [target, still, delay, end]);

  // A full circle from the top, clockwise, so the trim grows like a clock hand.
  const path = useMemo(() => `M ${c} ${c - r} A ${r} ${r} 0 1 1 ${c} ${c + r} A ${r} ${r} 0 1 1 ${c} ${c - r}`, [c, r]);
  const ring = colors ?? [theme.colors.glow[0], theme.colors.glow[1], theme.colors.glow[2], theme.colors.glow[0]];

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Canvas pointerEvents="none" style={{ position: 'absolute', width: box, height: box, left: -pad, top: -pad }}>
        <Circle cx={c} cy={c} r={r} style="stroke" strokeWidth={stroke} color={theme.colors.fill} />
        <Path path={path} style="stroke" strokeWidth={stroke} strokeCap="round" start={0} end={end} opacity={0.7}>
          <SweepGradient c={vec(c, c)} colors={ring} transform={[{ rotate: -Math.PI / 2 }]} origin={vec(c, c)} />
          <BlurMask blur={7} style="normal" />
        </Path>
        <Path path={path} style="stroke" strokeWidth={stroke} strokeCap="round" start={0} end={end}>
          <SweepGradient c={vec(c, c)} colors={ring} transform={[{ rotate: -Math.PI / 2 }]} origin={vec(c, c)} />
        </Path>
      </Canvas>
      {children}
    </View>
  );
}
