import { Canvas, Fill, FractalNoise, Group, Path, Rect } from '@shopify/react-native-skia';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import { Easing, useDerivedValue, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { raysPath } from './shapes';
import { ink } from '@/theme';

type Props = {
  /** The wall colour. */
  color?: string;
  /** Ray colour, drawn faintly over the wall. */
  rays?: string;
  rayOpacity?: number;
  /** Where the rays start, as a share of width and height. */
  origin?: { x: number; y: number };
  /** Slow turn. Off for small cards. */
  spin?: boolean;
  grain?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** A flat colour wall with poster sunburst rays and print grain. Sits behind content and never takes touches. */
export function Sunburst({ color = ink.cobalt, rays = '#FFFFFF', rayOpacity = 0.09, origin = { x: 0.5, y: 0.42 }, spin = false, grain = true, style }: Props) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  const still = useReducedMotion();
  const t = useSharedValue(0);
  const move = spin && !still;
  useEffect(() => {
    if (!move) return;
    t.value = withRepeat(withTiming(1, { duration: 60000, easing: Easing.linear }), -1, false);
  }, [move, t]);

  const { w, h } = size;
  const cx = w * origin.x;
  const cy = h * origin.y;
  const path = useMemo(() => raysPath(cx, cy, Math.hypot(w, h)), [cx, cy, w, h]);
  const turn = useDerivedValue(() => [{ rotate: t.value * Math.PI * 2 }]);
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (Math.abs(width - w) > 1 || Math.abs(height - h) > 1) setSize({ w: width, h: height });
  };

  return (
    <View pointerEvents="none" onLayout={onLayout} style={[StyleSheet.absoluteFill, { backgroundColor: color }, style]}>
      {w > 0 && h > 0 ? (
        <Canvas style={StyleSheet.absoluteFill}>
          <Fill color={color} />
          <Group origin={{ x: cx, y: cy }} transform={turn}>
            <Path path={path} color={rays} opacity={rayOpacity} />
          </Group>
          {grain ? (
            <Rect x={0} y={0} width={w} height={h} opacity={0.22} blendMode="overlay">
              <FractalNoise freqX={0.9} freqY={0.9} octaves={2} seed={3} />
            </Rect>
          ) : null}
        </Canvas>
      ) : null}
    </View>
  );
}
