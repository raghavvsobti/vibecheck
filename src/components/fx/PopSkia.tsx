import { Canvas, Circle } from '@shopify/react-native-skia';
import { useEffect } from 'react';
import { Easing, useDerivedValue, useSharedValue, withTiming, type SharedValue } from 'react-native-reanimated';

const SIZE = 96;
const DOTS = 8;

function Dot({ i, t, color }: { i: number; t: SharedValue<number>; color: string }) {
  const a = (i / DOTS) * Math.PI * 2 + 0.3;
  const x = useDerivedValue(() => SIZE / 2 + Math.cos(a) * (14 + 26 * t.value));
  const y = useDerivedValue(() => SIZE / 2 + Math.sin(a) * (14 + 26 * t.value));
  const r = useDerivedValue(() => (i % 2 ? 3 : 2) * (1 - t.value * 0.6));
  const o = useDerivedValue(() => 1 - t.value);
  return <Circle cx={x} cy={y} r={r} color={color} opacity={o} />;
}

/**
 * A tiny one-shot spark ring, centred on its parent. Mount it for the moment of a tap and unmount it
 * after, so lists never keep a canvas around.
 */
export function Pop({ colors }: { colors: [string, string] }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.set(withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) }));
  }, [t]);
  const ring = useDerivedValue(() => 10 + 22 * t.value);
  const ringO = useDerivedValue(() => 0.7 * (1 - t.value));
  return (
    <Canvas pointerEvents="none" style={{ position: 'absolute', width: SIZE, height: SIZE, left: '50%', top: '50%', marginLeft: -SIZE / 2, marginTop: -SIZE / 2 }}>
      <Circle cx={SIZE / 2} cy={SIZE / 2} r={ring} style="stroke" strokeWidth={2} color={colors[0]} opacity={ringO} />
      {Array.from({ length: DOTS }, (_, i) => (
        <Dot key={i} i={i} t={t} color={colors[i % 2]} />
      ))}
    </Canvas>
  );
}
