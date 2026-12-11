import { useEffect } from 'react';
import { View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useTheme } from '@/theme';
import { ease } from '@/theme/motion';

/** A grey block that gently pulses while content loads. Still when Reduce Motion is on. */
export function Bone({ w = '100%', h, r = 8, style }: { w?: DimensionValue; h: number; r?: number; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const reduce = useReducedMotion();
  const o = useSharedValue(0.55);
  useEffect(() => {
    if (!reduce) o.set(withRepeat(withTiming(1, { duration: 900, easing: ease }), -1, true));
  }, [o, reduce]);
  const pulse = useAnimatedStyle(() => ({ opacity: o.value }));
  return <Animated.View style={[{ width: w, height: h, borderRadius: r, backgroundColor: colors.fill }, pulse, style]} />;
}

/** Same shape as a feed card: header, picture, title, text and buttons. */
export function FeedCardSkeleton() {
  const { colors } = useTheme();
  return (
    <View accessibilityLabel="Loading" style={{ backgroundColor: colors.card, borderRadius: 22, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, paddingHorizontal: 16 }}>
        <Bone w={38} h={38} r={19} />
        <View style={{ flex: 1, gap: 6 }}>
          <Bone w="62%" h={13} />
          <Bone w="34%" h={10} />
        </View>
        <Bone w={64} h={24} r={12} />
      </View>
      <Bone h={190} r={0} />
      <View style={{ padding: 16, gap: 10 }}>
        <Bone w="55%" h={20} />
        <Bone w="30%" h={12} />
        <Bone w="90%" h={13} />
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 6 }}>
          <Bone w="44%" h={44} r={12} />
          <Bone w={44} h={44} r={12} />
          <Bone w="34%" h={44} r={12} />
        </View>
      </View>
    </View>
  );
}

export function FeedSkeleton({ count = 2 }: { count?: number }) {
  return (
    <View style={{ gap: 16 }}>
      {Array.from({ length: count }, (_, i) => (
        <FeedCardSkeleton key={i} />
      ))}
    </View>
  );
}

/** Rows like Lists, Activity and Search: picture or avatar, two lines of text. */
export function RowsSkeleton({ count = 5, round = false }: { count?: number; round?: boolean }) {
  const { colors } = useTheme();
  return (
    <View accessibilityLabel="Loading" style={{ backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden' }}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, paddingHorizontal: 16, borderBottomWidth: i < count - 1 ? 0.5 : 0, borderBottomColor: colors.sep }}>
          {round ? <Bone w={40} h={40} r={20} /> : <Bone w={40} h={56} r={6} />}
          <View style={{ flex: 1, gap: 7 }}>
            <Bone w={`${58 + ((i * 17) % 30)}%`} h={14} />
            <Bone w={`${28 + ((i * 11) % 20)}%`} h={11} />
          </View>
        </View>
      ))}
    </View>
  );
}

/** Same shape as the home deck: a tall card with a tag, title and faces, then the three buttons. */
export function DeckSkeleton() {
  const { colors } = useTheme();
  return (
    <View accessibilityLabel="Loading" style={{ gap: 14 }}>
      <View style={{ height: 380, borderRadius: 28, backgroundColor: colors.card, padding: 16, justifyContent: 'space-between' }}>
        <Bone w={92} h={28} r={12} />
        <View style={{ gap: 10 }}>
          <Bone w="78%" h={34} r={10} />
          <Bone w="52%" h={34} r={10} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 4 }}>
            <Bone w={30} h={30} r={15} />
            <Bone w={30} h={30} r={15} style={{ marginLeft: -16 }} />
            <Bone w="46%" h={14} />
          </View>
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 }}>
        <Bone w={60} h={60} r={30} />
        <Bone w={150} h={60} r={30} />
        <Bone w={60} h={60} r={30} />
      </View>
    </View>
  );
}
