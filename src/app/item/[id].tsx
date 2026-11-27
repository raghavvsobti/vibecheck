import { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { BlurView } from 'expo-blur';
import Animated, {
  FadeIn,
  FadeInDown,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Avatar, MediaBlock, PressScale, Separator, usePop } from '@/components/ui';
import { categoryLabel, itemById } from '@/data/mock';
import { useSaved } from '@/state/saved';
import { useTheme, verdictLabel, verdicts, type Verdict } from '@/theme';

const HERO = 420;
const COUNTS: Record<Verdict, number> = { loved: 5, liked: 2, timepass: 1, skip: 0 };

export default function ItemDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const item = itemById(id);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { saved, toggleSaved } = useSaved();
  const [playing, setPlaying] = useState(false);
  const on = saved.has(item.id);
  const pop = usePop(on);

  // Hero zooms in on open, then stretches on pull-down and parallaxes on scroll.
  const y = useSharedValue(0);
  const zoom = useSharedValue(1.15);
  useEffect(() => {
    zoom.set(withTiming(1, { duration: 1400 }));
  }, [zoom]);
  const onScroll = useAnimatedScrollHandler((e) => {
    y.value = e.contentOffset.y;
  });
  const heroStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: interpolate(y.value, [-200, 0, HERO], [-100, 0, HERO * 0.4]) },
      { scale: zoom.value * interpolate(y.value, [-200, 0], [1.5, 1], 'clamp') },
    ],
  }));

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} showsVerticalScrollIndicator={false}>
        <View style={{ height: HERO, overflow: 'hidden' }}>
          <Animated.View style={[{ position: 'absolute', inset: 0, backgroundColor: item.color }, heroStyle]} />
          <LinearGradient colors={['transparent', colors.bg]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 240 }} />
          <Animated.View entering={FadeInDown.delay(200).springify().damping(18)} style={{ position: 'absolute', left: 20, right: 20, bottom: 16, gap: 6 }}>
            <Text style={{ fontSize: 12, fontWeight: '700', letterSpacing: 1, color: colors.muted }}>{categoryLabel[item.category].toUpperCase()}</Text>
            <Text style={{ fontSize: 40, fontWeight: '800', letterSpacing: -1.2, color: colors.text }}>{item.title}</Text>
            <Text style={{ fontSize: 14, color: colors.text2 }}>{item.meta}</Text>
          </Animated.View>
          <Text style={{ position: 'absolute', right: 16, top: insets.top + 56, fontSize: 10, color: 'rgba(255,255,255,0.8)' }}>{item.source}</Text>
        </View>

        <View style={{ padding: 16, paddingTop: 8, paddingBottom: insets.bottom + 40, gap: 16 }}>
          <Animated.View entering={FadeInDown.delay(300).springify()} style={{ flexDirection: 'row', gap: 10 }}>
            <PressScale onPress={() => setPlaying((p) => !p)} accessibilityRole="button" style={{ flex: 1, minHeight: 50, borderRadius: 8, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.chip }}>
              <Ionicons name={playing ? 'close' : 'play'} size={18} color={colors.onChip} />
              <Text style={{ fontSize: 17, fontWeight: '700', color: colors.onChip }}>{playing ? 'Close' : 'Play Trailer'}</Text>
            </PressScale>
            <Animated.View style={[{ flex: 1 }, pop]}>
              <PressScale onPress={() => toggleSaved(item.id)} accessibilityRole="button" style={{ minHeight: 50, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.okBg : colors.fill }}>
                <Text style={{ fontSize: 17, fontWeight: '700', color: on ? colors.ok : colors.text }}>{on ? 'Saved' : '+ My List'}</Text>
              </PressScale>
            </Animated.View>
          </Animated.View>

          {playing && (
            <Animated.View entering={FadeIn.springify()} style={{ height: 190, borderRadius: 14, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' }}>
              {/* TODO: render the TMDB trailer key with a YouTube player. */}
              <Text style={{ color: 'rgba(255,255,255,0.75)', fontSize: 13 }}>Trailer via YouTube (TMDB videos)</Text>
            </Animated.View>
          )}

          <Animated.View entering={FadeInDown.delay(380).springify()} style={{ backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden' }}>
            <Text style={{ fontSize: 13, fontWeight: '600', color: colors.muted, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 }}>WHERE TO WATCH IN UAE</Text>
            <ProviderRow name="[Streaming service]" kind="Included" />
            <Separator />
            <ProviderRow name="[Store]" kind="Buy" />
          </Animated.View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
            {['#6E3B22', '#8E5A34', '#4F2E1C'].map((c) => <MediaBlock key={c} color={c} width={200} height={112} />)}
          </ScrollView>

          <Animated.View entering={FadeInDown.delay(500).springify()} style={{ backgroundColor: colors.card, borderRadius: 16, padding: 16, gap: 12 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Text style={{ fontSize: 20, fontWeight: '700', color: colors.text }}>{"Friends' Verdict"}</Text>
              <Text style={{ fontSize: 15, fontWeight: '600', color: colors.link }}>91% match</Text>
            </View>
            {verdicts.map((v, i) => <Bar key={v} v={v} index={i} />)}
            <View style={{ height: 0.5, backgroundColor: colors.sep }} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Avatar initials="AK" color="#5E9CFF" size={34} />
              <Text style={{ flex: 1, fontSize: 15, lineHeight: 22, color: colors.text2 }}>
                <Text style={{ fontWeight: '600', color: colors.text }}>Aisha</Text> · Loved it{'\n'}Watched it again with my parents. Start from episode 1.
              </Text>
            </View>
          </Animated.View>
        </View>
      </Animated.ScrollView>

      <PressScale onPress={() => router.back()} accessibilityLabel="Back" style={{ position: 'absolute', top: insets.top + 6, left: 16, width: 40, height: 40, borderRadius: 20, overflow: 'hidden' }}>
        <BlurView intensity={40} tint="dark" style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="chevron-back" size={20} color="#FFFFFF" />
        </BlurView>
      </PressScale>
    </View>
  );
}

function ProviderRow({ name, kind }: { name: string; kind: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, minHeight: 44 }}>
      <Text style={{ fontSize: 17, color: colors.text }}>{name}</Text>
      <Text style={{ fontSize: 15, color: colors.muted }}>{kind}</Text>
    </View>
  );
}

function Bar({ v, index }: { v: Verdict; index: number }) {
  const { colors } = useTheme();
  const w = useSharedValue(0);
  useEffect(() => {
    w.set(withDelay(500 + index * 90, withSpring(COUNTS[v] / 8, { damping: 18 })));
  }, [w, v, index]);
  const fill = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Text style={{ width: 70, fontSize: 14, color: colors.text2 }}>{verdictLabel[v]}</Text>
      <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.fill, overflow: 'hidden' }}>
        <Animated.View style={[{ height: '100%', borderRadius: 4, backgroundColor: colors.verdictSolid[v] }, fill]} />
      </View>
      <Text style={{ width: 16, textAlign: 'right', fontSize: 14, color: colors.muted }}>{COUNTS[v]}</Text>
    </View>
  );
}
