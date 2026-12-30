import { ReportButton } from '@/components/ReportButton';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Sticker } from '@/components/fx/Sticker';
import { Sunburst } from '@/components/fx/Sunburst';
import { Poster } from '@/components/Poster';
import { Text } from '@/components/Text';
import { Avatar, PressScale } from '@/components/ui';
import { useFeed, useSavedIds, useToggleSave } from '@/hooks/data';
import { avatarColor, initials, timeAgo } from '@/lib/format';
import { howLabel, saveLabel, verbFor, withLabel } from '@/lib/types';
import { display, ink, onVerdict, useTheme } from '@/theme';

/** A friend's latest check-ins, one per tap. The whole screen takes the colour of their verdict. */
export default function StoryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const feed = useFeed().data ?? [];
  const list = feed.filter((c) => c.user.id === id).slice(0, 8);
  const [i, setI] = useState(0);
  const { data: savedMap } = useSavedIds();
  const toggle = useToggleSave();
  const c = list[Math.min(i, list.length - 1)];

  if (!c) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: 12 }}>
        <Text style={{ fontSize: 16, color: colors.muted }}>Nothing new here.</Text>
        <PressScale onPress={() => router.back()} style={{ minHeight: 44, paddingHorizontal: 20, borderRadius: 22, justifyContent: 'center', backgroundColor: colors.fill }}>
          <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>Back</Text>
        </PressScale>
      </View>
    );
  }

  const wall = colors.verdictSolid[c.verdict];
  const fg = onVerdict[c.verdict];
  const dark = fg !== '#FFFFFF';
  const on = !!savedMap?.[c.item.id];
  const last = i >= list.length - 1;
  const extra = [howLabel(c), withLabel(c)].filter(Boolean).join(', ');
  const soft = dark ? 'rgba(0,0,0,0.14)' : 'rgba(0,0,0,0.22)';

  return (
    <View style={{ flex: 1, backgroundColor: wall }}>
      <Sunburst key={c.id} color={wall} rays={dark ? '#000000' : '#FFFFFF'} rayOpacity={0.08} origin={{ x: 0.8, y: 0.38 }} spin />

      <Animated.View key={c.id} entering={FadeIn.duration(220)} style={{ flex: 1, paddingTop: insets.top + 86, paddingHorizontal: 22, gap: 18 }}>
        <View style={{ height: 320 }}>
          <View style={{ position: 'absolute', left: 8, top: 0, width: 220, height: 310, borderRadius: 20, overflow: 'hidden', backgroundColor: ink.black, transform: [{ rotate: '-4deg' }] }}>
            <Poster item={c.item} height="100%" radius={0} />
          </View>
          <Animated.View entering={ZoomIn.delay(120).springify().damping(9).stiffness(170)} style={{ position: 'absolute', right: -4, top: 120 }}>
            <Sticker verdict={c.verdict} size={170} shine />
          </Animated.View>
        </View>
        <Text numberOfLines={2} style={{ ...display, fontSize: 30, lineHeight: 32, letterSpacing: -0.9, color: fg }}>{c.item.title}</Text>
        {c.note ? <Text numberOfLines={5} style={{ fontSize: 20, lineHeight: 27, fontWeight: '600', color: fg }}>{`"${c.note}"`}</Text> : null}
        {extra ? <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: '600', color: fg, opacity: 0.8 }}>{extra}</Text> : null}
      </Animated.View>

      {/* Tap the left third to go back, the rest to go on. */}
      <Pressable accessibilityLabel="Previous" onPress={() => setI((n) => Math.max(0, n - 1))} style={{ position: 'absolute', left: 0, top: insets.top + 80, bottom: 130, width: '32%' }} />
      <Pressable accessibilityLabel="Next" onPress={() => (last ? router.back() : setI((n) => n + 1))} style={{ position: 'absolute', right: 0, top: insets.top + 80, bottom: 130, width: '68%' }} />

      <View style={{ position: 'absolute', top: insets.top + 10, left: 16, right: 16, gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 5 }}>
          {list.map((x, k) => <View key={x.id} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: fg, opacity: k <= i ? 1 : 0.3 }} />)}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <PressScale haptic={false} onPress={() => router.replace(`/friend/${c.user.id}`)} accessibilityLabel={`Open ${c.user.displayName}'s profile`} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Avatar initials={initials(c.user.displayName)} color={avatarColor(c.user.id)} uri={c.user.avatarUrl} size={40} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '700', color: fg }}>{c.user.displayName.split(' ')[0]}</Text>
              <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: '600', color: fg, opacity: 0.8 }}>{`${verbFor[c.item.category]}, ${timeAgo(c.createdAt)}`}</Text>
            </View>
          </PressScale>
          <ReportButton kind="checkin" id={c.id} owner={c.user.id} compact color={fg} />
          <PressScale onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Close" style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: soft }}>
            <Ionicons name="close" size={22} color={fg} />
          </PressScale>
        </View>
      </View>

      <View style={{ position: 'absolute', left: 18, right: 18, bottom: insets.bottom + 22, flexDirection: 'row', gap: 10 }}>
        <PressScale onPress={() => router.push({ pathname: '/check-in', params: { itemId: c.item.id } })} accessibilityRole="button" style={{ flex: 1, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: ink.black }}>
          <Text style={{ fontSize: 16, fontWeight: '700', color: '#FFFFFF' }}>I did this</Text>
        </PressScale>
        <PressScale onPress={() => toggle.mutate({ item: c.item, saved: on, recommendedBy: c.user.id })} accessibilityRole="button" style={{ flex: 1, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: ink.chalk }}>
          <Text style={{ fontSize: 16, fontWeight: '700', color: ink.black }}>{on ? 'Saved' : saveLabel[c.item.category].replace('Add to ', '')}</Text>
        </PressScale>
        <PressScale onPress={() => router.push(`/item/${c.item.id}`)} accessibilityRole="button" accessibilityLabel="Open details" style={{ width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: soft }}>
          <Ionicons name="arrow-forward" size={22} color={fg} />
        </PressScale>
      </View>
    </View>
  );
}
