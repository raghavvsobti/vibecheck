import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import { ink } from '@/theme';

/**
 * Two eyes giving the side-eye: the "vibe check" look. `size` is the width of the pair.
 * With `blink`, they blink every few seconds.
 */
export function Eyes({ size, blink }: { size: number; blink?: boolean }) {
  const still = useReducedMotion();
  const lid = useSharedValue(1);
  useEffect(() => {
    if (!blink || still) return;
    lid.set(withRepeat(withSequence(withDelay(3200, withTiming(0.1, { duration: 80 })), withTiming(1, { duration: 110 })), -1, false));
  }, [blink, still, lid]);
  const lids = useAnimatedStyle(() => ({ transform: [{ scaleY: lid.value }] }));
  const w = size * 0.46;
  const h = w * 1.36;
  const line = Math.max(1.5, size * 0.055);
  const pupil = w * 0.54;
  const eye = (
    <View style={{ width: w, height: h, borderRadius: w, backgroundColor: '#FFFFFF', borderWidth: line, borderColor: ink.black, overflow: 'hidden' }}>
      <View style={{ position: 'absolute', right: -line * 0.2, bottom: h * 0.12, width: pupil, height: pupil * 1.3, borderRadius: pupil, backgroundColor: ink.black }} />
    </View>
  );
  return (
    <Animated.View style={[{ flexDirection: 'row', gap: size * 0.08 }, lids]}>
      {eye}
      {eye}
    </Animated.View>
  );
}

/** The VibeCheck mark: a mango seal giving you the side-eye. Two turned squares make the eight points. */
export function AppMark({ size = 34, blink }: { size?: number; blink?: boolean }) {
  const sq = size * 0.8;
  const block = { position: 'absolute' as const, width: sq, height: sq, borderRadius: size * 0.12, backgroundColor: ink.mango };
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-8deg' }] }}>
      <View style={block} />
      <View style={[block, { transform: [{ rotate: '45deg' }] }]} />
      <Eyes size={size * 0.56} blink={blink} />
    </View>
  );
}
