import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { Platform, Pressable } from 'react-native';
import Animated, { interpolateColor, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTheme } from '@/theme';

type Props = {
  value: boolean;
  onValueChange?: (v: boolean) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
  /** Accepted for drop-in use where a Switch was. The colour always comes from the theme. */
  trackColor?: unknown;
  thumbColor?: unknown;
};

const W = 52;
const H = 32;
const KNOB = 24;

/** On and off, drawn the same on Android, iPhone and the web (the system switch looks different on each). */
export function Toggle({ value, onValueChange, disabled, accessibilityLabel }: Props) {
  const { colors } = useTheme();
  const t = useSharedValue(value ? 1 : 0);
  useEffect(() => {
    t.set(withTiming(value ? 1 : 0, { duration: 180 }));
  }, [value, t]);
  const track = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(t.value, [0, 1], [colors.fill, colors.accent]) }));
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: 4 + t.value * (W - KNOB - 8) }] }));
  return (
    <Pressable
      onPress={() => {
        if (disabled) return;
        if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
        onValueChange?.(!value);
      }}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled: !!disabled }}
      accessibilityLabel={accessibilityLabel}
      hitSlop={8}
      style={{ opacity: disabled ? 0.45 : 1 }}
    >
      <Animated.View style={[{ width: W, height: H, borderRadius: H / 2, justifyContent: 'center' }, track]}>
        <Animated.View style={[{ width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: '#FFFFFF', shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 2 }, knob]} />
      </Animated.View>
    </Pressable>
  );
}
