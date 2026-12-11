import { LinearGradient } from 'expo-linear-gradient';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Platform, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { Extrapolation, interpolate, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { Sticker } from '../fx/Sticker';
import { Poster } from '../Poster';
import { Text } from '../Text';
import { Avatar, PressScale } from '../ui';
import { avatarColor, initials } from '@/lib/format';
import { names, type Group } from '@/lib/home';
import { categoryLabel } from '@/lib/types';
import { display, ink, useTheme } from '@/theme';
import { settle } from '@/theme/motion';

const CARD_H = 380;
const THROW = 110;

/** The face of one deck card: art, the friends' stickers piled on it, the title and who checked it. */
function CardFace({ group }: { group: Group }) {
  const pile = group.entries.slice(0, 3);
  const spots = [
    { right: 6, top: 86, size: 96 },
    { right: 74, top: 22, size: 74 },
    { right: 4, top: 10, size: 66 },
  ];
  return (
    <View style={{ height: CARD_H, borderRadius: 28, overflow: 'hidden', backgroundColor: ink.night }}>
      <Poster item={group.item} height="100%" radius={0} backdrop />
      <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', 'rgba(0,0,0,0.88)']} locations={[0.3, 1]} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
      <View style={{ position: 'absolute', left: 14, top: 14, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.55)' }}>
        <Text style={{ fontSize: 13, fontWeight: '700', color: '#FFFFFF' }}>{[categoryLabel[group.item.category], group.item.genres?.[0]].filter(Boolean).join(', ')}</Text>
      </View>
      {pile.map((e, i) => (
        <View key={e.id} pointerEvents="none" style={{ position: 'absolute', right: spots[i].right, top: spots[i].top }}>
          <Sticker verdict={e.verdict} size={spots[i].size} />
        </View>
      ))}
      <View style={{ position: 'absolute', left: 18, right: 18, bottom: 18, gap: 10 }}>
        <Text numberOfLines={3} style={{ ...display, fontSize: 36, lineHeight: 37, letterSpacing: -1.2, color: '#FFFFFF' }}>{group.item.title}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <View style={{ flexDirection: 'row' }}>
            {pile.map((e, i) => (
              <View key={e.id} style={{ marginLeft: i ? -10 : 0, borderRadius: 18, borderWidth: 2, borderColor: '#000000' }}>
                <Avatar initials={initials(e.user.displayName)} color={avatarColor(e.user.id)} uri={e.user.avatarUrl} size={30} />
              </View>
            ))}
          </View>
          <Text numberOfLines={1} style={{ flex: 1, fontSize: 14, fontWeight: '600', color: '#FFFFFF' }}>{pile.length ? `${names(group.entries)} checked it` : 'Popular right now'}</Text>
        </View>
      </View>
    </View>
  );
}

type Props = { groups: Group[]; onSave: (g: Group) => void; onPass: (g: Group) => void };

/**
 * One card at a time. Swipe right to save, left to pass, or use the buttons.
 * Only sideways drags move the card, so the page still scrolls up and down.
 */
export function Deck({ groups, onSave, onPass }: Props) {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const top = groups[0];
  const next = groups[1];
  const x = useSharedValue(0);
  const topId = top?.item.id;

  // A new top card starts centred.
  useEffect(() => {
    x.set(0);
  }, [topId, x]);

  const act = (dir: 1 | -1) => {
    if (!top) return;
    if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    if (dir === 1) onSave(top);
    else onPass(top);
  };
  const fling = (dir: 1 | -1) => {
    x.set(withTiming(dir * width * 1.3, { duration: 220 }, (done) => {
      if (done) scheduleOnRN(act, dir);
    }));
  };

  const pan = Gesture.Pan()
    .activeOffsetX([-14, 14])
    .failOffsetY([-16, 16])
    .onUpdate((e) => {
      x.set(e.translationX);
    })
    .onEnd((e) => {
      const dir = e.translationX > THROW || e.velocityX > 900 ? 1 : e.translationX < -THROW || e.velocityX < -900 ? -1 : 0;
      if (dir === 0) {
        x.set(withSpring(0, settle));
        return;
      }
      x.set(
        withTiming(dir * width * 1.3, { duration: 200 }, (done) => {
          if (done) scheduleOnRN(act, dir as 1 | -1);
        }),
      );
    });

  const card = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }, { rotate: `${interpolate(x.value, [-width, 0, width], [-14, 0, 14])}deg` }] }));
  const behind = useAnimatedStyle(() => {
    const p = interpolate(Math.abs(x.value), [0, THROW * 1.6], [0, 1], Extrapolation.CLAMP);
    return { transform: [{ scale: 0.92 + 0.08 * p }, { rotate: `${4 - 4 * p}deg` }], opacity: 0.6 + 0.4 * p };
  });
  const saveTag = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [20, THROW], [0, 1], Extrapolation.CLAMP) }));
  const passTag = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [-THROW, -20], [1, 0], Extrapolation.CLAMP) }));

  if (!top) {
    return (
      <View style={{ height: 150, borderRadius: 28, borderWidth: 1.5, borderColor: colors.sep, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24, gap: 4 }}>
        <Text style={{ ...display, fontSize: 20, color: colors.text, textAlign: 'center' }}>Nothing left for this mood</Text>
        <Text style={{ fontSize: 14, color: colors.muted, textAlign: 'center' }}>Try another one, or wait for your friends to check more in.</Text>
      </View>
    );
  }

  const tag = { position: 'absolute' as const, top: 22, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, borderWidth: 3 };
  return (
    <View style={{ gap: 14 }}>
      <View style={{ height: CARD_H }}>
        {next ? (
          <Animated.View key={next.item.id} pointerEvents="none" style={[{ position: 'absolute', left: 0, right: 0, top: 0 }, behind]}>
            <CardFace group={next} />
          </Animated.View>
        ) : null}
        <GestureDetector gesture={pan}>
          <Animated.View key={top.item.id} style={card}>
            <PressScale haptic={false} onPress={() => router.push(`/item/${top.item.id}`)} accessibilityRole="button" accessibilityLabel={`${top.item.title}. Open details`}>
              <CardFace group={top} />
            </PressScale>
            <Animated.View pointerEvents="none" style={[tag, { left: 18, borderColor: ink.mango, backgroundColor: 'rgba(0,0,0,0.6)', transform: [{ rotate: '-10deg' }] }, saveTag]}>
              <Text style={{ ...display, fontSize: 24, color: ink.mango }}>SAVE</Text>
            </Animated.View>
            <Animated.View pointerEvents="none" style={[tag, { right: 18, borderColor: '#FFFFFF', backgroundColor: 'rgba(0,0,0,0.6)', transform: [{ rotate: '10deg' }] }, passTag]}>
              <Text style={{ ...display, fontSize: 24, color: '#FFFFFF' }}>PASS</Text>
            </Animated.View>
          </Animated.View>
        </GestureDetector>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 }}>
        <PressScale onPress={() => fling(-1)} accessibilityRole="button" accessibilityLabel={`Pass on ${top.item.title}`} style={{ width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, borderWidth: 1.5, borderColor: colors.sep }}>
          <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text2 }}>Pass</Text>
        </PressScale>
        <PressScale onPress={() => router.push({ pathname: '/check-in', params: { itemId: top.item.id } })} accessibilityRole="button" style={{ height: 60, paddingHorizontal: 26, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.chip }}>
          <Text style={{ ...display, fontSize: 17, color: colors.onChip }}>I did this</Text>
        </PressScale>
        <PressScale onPress={() => fling(1)} accessibilityRole="button" accessibilityLabel={`Save ${top.item.title}`} style={{ width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent }}>
          <Text style={{ fontSize: 13, fontWeight: '800', color: colors.onAccent }}>Save</Text>
        </PressScale>
      </View>
    </View>
  );
}
