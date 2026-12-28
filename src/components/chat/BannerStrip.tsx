import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform, Pressable, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, SlideInUp, SlideOutUp, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text } from '@/components/Text';
import { Avatar } from '@/components/ui';
import { hideBanner, useBanner, type Banner } from '@/lib/banner';
import { avatarColor, initials } from '@/lib/format';
import { FRAME_MAX } from '@/lib/frame';
import { useTheme } from '@/theme';

export function BannerStrip() {
  const b = useBanner();
  // A new message takes the place of the last one.
  return b ? <Strip key={b.id} b={b} /> : null;
}

/** Tap to open the chat. Slide up or to a side to put it away. */
function Strip({ b }: { b: Banner }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const x = useSharedValue(0);
  const y = useSharedValue(0);
  useEffect(() => {
    if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
    const t = setTimeout(() => hideBanner(b.id), 5000);
    return () => clearTimeout(t);
  }, [b.id]);
  const pan = Gesture.Pan()
    .minDistance(6)
    .onUpdate((e) => {
      x.value = Math.abs(e.translationX) > Math.abs(e.translationY) ? e.translationX : 0;
      y.value = Math.min(0, e.translationY);
    })
    .onEnd((e) => {
      const side = Math.abs(x.value) > 90 || Math.abs(e.velocityX) > 700;
      if (side) x.value = withTiming(Math.sign(x.value || e.velocityX) * 600, { duration: 160 });
      else x.value = withTiming(0);
      const up = y.value < -24 || e.velocityY < -500;
      y.value = withTiming(up ? -200 : 0, { duration: 160 });
      if (side || up) runOnJS(hideBanner)(b.id);
    });
  const move = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { translateY: y.value }], opacity: 1 - Math.min(0.8, Math.abs(x.value) / 400) }));
  const open = () => {
    hideBanner(b.id);
    router.push(`/chats/${b.chatId}`);
  };
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 6, left: 0, right: 0, paddingHorizontal: 10, alignItems: 'center', zIndex: 50 }}>
      <GestureDetector gesture={pan}>
        <Animated.View entering={SlideInUp.duration(260)} exiting={SlideOutUp.duration(180)} style={[{ width: '100%', maxWidth: FRAME_MAX - 20 }, move]}>
          <Pressable onPress={open} accessibilityRole="button" accessibilityLiveRegion="polite" accessibilityLabel={`${b.title}: ${b.text}. Open the chat.`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 22, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.sep, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 12 }}>
            <Avatar initials={initials(b.from?.displayName ?? b.title)} color={avatarColor(b.from?.id ?? b.chatId)} uri={b.photo ?? b.from?.avatarUrl} size={40} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{b.title}</Text>
              <Text numberOfLines={2} style={{ fontSize: 14, lineHeight: 19, color: colors.text2 }}>{b.text}</Text>
            </View>
          </Pressable>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}
