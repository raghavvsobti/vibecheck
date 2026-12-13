import { useEffect, useState, type ReactNode } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type LayoutChangeEvent,
  type PressableProps,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { Text } from '@/components/Text';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { display, ink, onVerdict, useTheme, verdictLabel, type Verdict } from '@/theme';
import { DUR, ease, enter, settle } from '@/theme/motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Pressable that shrinks on touch and springs back, with a light haptic tap. */
export function PressScale({
  style,
  children,
  onPress,
  haptic = true,
  ...rest
}: Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle>; haptic?: boolean; children?: ReactNode }) {
  const scale = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <AnimatedPressable
      {...rest}
      onPressIn={() => scale.set(withTiming(0.97, { duration: DUR.fast, easing: ease }))}
      onPressOut={() => scale.set(withTiming(1, { duration: DUR.base, easing: ease }))}
      onPress={(e) => {
        if (haptic) Haptics.selectionAsync().catch(() => {});
        onPress?.(e);
      }}
      style={[style, anim]}
    >
      {children}
    </AnimatedPressable>
  );
}

/** A small, quick swell when `trigger` changes. Confirms a tap without bouncing. */
export function usePop(trigger: unknown) {
  const s = useSharedValue(1);
  useEffect(() => {
    s.set(withSequence(withTiming(1.06, { duration: 110, easing: ease }), withTiming(1, { duration: 180, easing: ease })));
  }, [trigger, s]);
  return useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
}

/** Gentle fade-in for screen sections. */
export function Rise({ index = 0, children, style }: { index?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Animated.View entering={enter(index)} style={style}>
      {children}
    </Animated.View>
  );
}

/** Profile photo when there is one, initials on a colour otherwise. */
export function Avatar({ initials, color, size = 38, uri }: { initials: string; color: string; size?: number; uri?: string }) {
  const [failedUri, setFailedUri] = useState<string | null>(null);
  const failed = !!uri && failedUri === uri;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: color, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      {uri && !failed ? (
        <Image source={{ uri }} style={{ width: size, height: size }} contentFit="cover" transition={150} onError={() => setFailedUri(uri)} accessibilityIgnoresInvertColors />
      ) : (
        <Text style={{ color: '#FFFFFF', fontWeight: '600', fontSize: size * 0.37 }}>{initials}</Text>
      )}
    </View>
  );
}

/** A small solid verdict tag, tilted like a price sticker. */
export function VerdictPill({ verdict }: { verdict: Verdict }) {
  const { colors } = useTheme();
  return (
    <View style={{ paddingHorizontal: 9, paddingVertical: 4, borderRadius: 7, backgroundColor: colors.verdictSolid[verdict], borderWidth: 1.5, borderColor: ink.chalk, transform: [{ rotate: '-3deg' }] }}>
      <Text style={{ ...display, fontSize: 12, color: onVerdict[verdict] }}>{verdictLabel[verdict]}</Text>
    </View>
  );
}

/** iOS-style segmented control with a sliding thumb. */
/** `value` -1 means nothing picked yet: no thumb shows. */
export function Segmented({ options, value, onChange }: { options: string[]; value: number; onChange: (i: number) => void }) {
  const { colors } = useTheme();
  const [width, setWidth] = useState(0);
  const x = useSharedValue(0);
  const seg = width > 0 ? (width - 4) / options.length : 0;
  useEffect(() => {
    if (value >= 0) x.set(withSpring(value * seg, settle));
  }, [value, seg, x]);
  const thumb = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  return (
    <View
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
      style={{ flexDirection: 'row', backgroundColor: colors.fill, borderRadius: 9, padding: 2 }}
      accessibilityRole="tablist"
    >
      {seg > 0 && value >= 0 && (
        <Animated.View
          style={[
            { position: 'absolute', top: 2, bottom: 2, left: 2, width: seg, borderRadius: 7, backgroundColor: colors.thumb },
            styles.thumbShadow,
            thumb,
          ]}
        />
      )}
      {options.map((o, i) => (
        <Pressable
          key={o}
          onPress={() => {
            Haptics.selectionAsync().catch(() => {});
            onChange(i);
          }}
          accessibilityRole="tab"
          accessibilityState={{ selected: i === value }}
          style={{ flex: 1, minHeight: 32, alignItems: 'center', justifyContent: 'center' }}
        >
          <Text style={{ fontSize: 13, fontWeight: i === value ? '600' : '500', color: colors.text }}>{o}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Filter chip. The picked one turns solid chalk, the rest stay outlined. */
export function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <PressScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={{ minHeight: 40, paddingHorizontal: 16, borderRadius: 20, justifyContent: 'center', borderWidth: 1.5, borderColor: active ? colors.chip : colors.sep, backgroundColor: active ? colors.chip : 'transparent' }}
    >
      <Text style={{ fontSize: 15, fontWeight: '700', color: active ? colors.onChip : colors.text2 }}>{label}</Text>
    </PressScale>
  );
}

export function SectionLabel({ children }: { children: string }) {
  const { colors } = useTheme();
  return <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text2, paddingHorizontal: 16, paddingBottom: 8 }}>{children}</Text>;
}

export function LargeTitle({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  const { colors } = useTheme();
  return <Text style={[{ ...display, fontSize: 34, letterSpacing: -0.8, color: colors.text, paddingHorizontal: 4 }, style]}>{children}</Text>;
}

export function Separator() {
  const { colors } = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.sep, marginLeft: 16 }} />;
}

/** Colored block that stands in for a poster, cover or photo until real images load. */
export function MediaBlock({ color, width, height, radius = 8, label }: { color: string; width?: number | `${number}%`; height: number; radius?: number; label?: string }) {
  return (
    <View style={{ width, height, borderRadius: radius, backgroundColor: color, justifyContent: 'flex-end', padding: label ? 10 : 0 }}>
      {label ? <Text style={{ fontSize: 11, fontWeight: '500', color: 'rgba(255,255,255,0.9)' }}>{label}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  thumbShadow: { shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
});

/** "Try again" under an error. A button, since browsers have no pull-to-refresh. */
export function RetryButton({ onPress }: { onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <PressScale onPress={onPress} accessibilityRole="button" style={{ minHeight: 46, paddingHorizontal: 22, borderRadius: 23, justifyContent: 'center', backgroundColor: colors.accent, marginTop: 8 }}>
      <Text style={{ fontSize: 16, fontWeight: '800', color: colors.onAccent }}>Try again</Text>
    </PressScale>
  );
}

export function EmptyState({ title, body, action }: { title: string; body?: string; action?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ alignItems: 'center', paddingVertical: 48, paddingHorizontal: 24, gap: 8 }}>
      <Text style={{ ...display, fontSize: 22, letterSpacing: -0.3, color: colors.text, textAlign: 'center' }}>{title}</Text>
      {body ? <Text style={{ fontSize: 15, lineHeight: 21, color: colors.muted, textAlign: 'center' }}>{body}</Text> : null}
      {action}
    </View>
  );
}
