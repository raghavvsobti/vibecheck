import { useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Text, View } from 'react-native';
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
import { Poster } from '@/components/Poster';
import { TrailerPlayer } from '@/components/TrailerPlayer';
import { Avatar, PressScale, Separator, usePop } from '@/components/ui';
import { useItemDetails, useSavedIds, useToggleSave } from '@/hooks/data';
import { avatarColor, deviceRegion, initials } from '@/lib/format';
import { categoryLabel, type Provider } from '@/lib/types';
import { useTheme, verdictLabel, verdicts, type Verdict } from '@/theme';

const HERO = 420;

export default function ItemDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { data, isLoading } = useItemDetails(id);
  const { data: savedMap } = useSavedIds();
  const toggle = useToggleSave();
  const [playing, setPlaying] = useState(false);
  const item = data?.item;
  const on = !!(item && savedMap?.[item.id]);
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

  const back = (
    <PressScale onPress={() => router.back()} accessibilityLabel="Back" style={{ position: 'absolute', top: insets.top + 6, left: 16, width: 40, height: 40, borderRadius: 20, overflow: 'hidden' }}>
      <BlurView intensity={40} tint="dark" style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="chevron-back" size={20} color="#FFFFFF" />
      </BlurView>
    </PressScale>
  );

  if (!item || !data) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        {isLoading ? <ActivityIndicator color={colors.muted} /> : <Text style={{ color: colors.muted }}>Could not load this item.</Text>}
        {back}
      </View>
    );
  }

  const total = verdicts.reduce((n, v) => n + data.counts[v], 0);
  const score = total > 0 ? Math.round(((data.counts.loved + data.counts.liked) / total) * 100) : null;
  const isPlace = item.category === 'place' || item.category === 'experience';
  const hasProviders = data.providers.length > 0;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Animated.ScrollView onScroll={onScroll} scrollEventThrottle={16} showsVerticalScrollIndicator={false}>
        <View style={{ height: HERO, overflow: 'hidden' }}>
          <Animated.View style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }, heroStyle]}>
            <Poster item={item} height={HERO} radius={0} backdrop />
          </Animated.View>
          <LinearGradient colors={['transparent', colors.bg]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 240 }} />
          <Animated.View entering={FadeInDown.delay(200).springify().damping(18)} style={{ position: 'absolute', left: 20, right: 20, bottom: 16, gap: 6 }}>
            <Text style={{ fontSize: 12, fontWeight: '700', letterSpacing: 1, color: colors.muted }}>{categoryLabel[item.category].toUpperCase()}</Text>
            <Text style={{ fontSize: 40, fontWeight: '800', letterSpacing: -1.2, color: colors.text }}>{item.title}</Text>
            {item.subtitle ? <Text style={{ fontSize: 14, color: colors.text2 }}>{item.subtitle}</Text> : null}
          </Animated.View>
        </View>

        <View style={{ padding: 16, paddingTop: 8, paddingBottom: insets.bottom + 40, gap: 16 }}>
          <Animated.View entering={FadeInDown.delay(300).springify()} style={{ flexDirection: 'row', gap: 10 }}>
            {item.trailerKey ? (
              <PressScale onPress={() => setPlaying((p) => !p)} accessibilityRole="button" style={{ flex: 1, minHeight: 50, borderRadius: 8, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.chip }}>
                <Ionicons name={playing ? 'close' : 'play'} size={18} color={colors.onChip} />
                <Text style={{ fontSize: 17, fontWeight: '700', color: colors.onChip }}>{playing ? 'Close' : 'Play Trailer'}</Text>
              </PressScale>
            ) : isPlace ? (
              <PressScale onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${item.title} ${item.subtitle ?? ''}`)}`)} accessibilityRole="button" style={{ flex: 1, minHeight: 50, borderRadius: 8, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.chip }}>
                <Ionicons name="map" size={18} color={colors.onChip} />
                <Text style={{ fontSize: 17, fontWeight: '700', color: colors.onChip }}>Open in Maps</Text>
              </PressScale>
            ) : (
              <PressScale onPress={() => router.push({ pathname: '/check-in', params: { itemId: item.id } })} accessibilityRole="button" style={{ flex: 1, minHeight: 50, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.chip }}>
                <Text style={{ fontSize: 17, fontWeight: '700', color: colors.onChip }}>Check in</Text>
              </PressScale>
            )}
            <Animated.View style={[{ flex: 1 }, pop]}>
              <PressScale onPress={() => toggle.mutate({ item, saved: on })} accessibilityRole="button" style={{ minHeight: 50, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.okBg : colors.fill }}>
                <Text style={{ fontSize: 17, fontWeight: '700', color: on ? colors.ok : colors.text }}>{on ? 'Saved' : '+ My List'}</Text>
              </PressScale>
            </Animated.View>
          </Animated.View>

          {playing && item.trailerKey ? (
            <Animated.View entering={FadeIn.springify()}>
              <TrailerPlayer videoKey={item.trailerKey} />
            </Animated.View>
          ) : null}

          {item.trailerKey || isPlace ? (
            <PressScale onPress={() => router.push({ pathname: '/check-in', params: { itemId: item.id } })} accessibilityRole="button" style={{ minHeight: 44, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill }}>
              <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{isPlace ? 'I visited, rate it' : 'Check in and rate it'}</Text>
            </PressScale>
          ) : null}

          {hasProviders ? (
            <Animated.View entering={FadeInDown.delay(380).springify()} style={{ backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden' }}>
              <Text style={{ fontSize: 13, fontWeight: '600', color: colors.muted, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 4 }}>{`WHERE TO WATCH IN ${deviceRegion()}`}</Text>
              {data.providers.map((p, i) => (
                <View key={`${p.name}-${p.type}`}>
                  {i > 0 ? <Separator /> : null}
                  <ProviderRow provider={p} />
                </View>
              ))}
            </Animated.View>
          ) : null}

          <Animated.View entering={FadeInDown.delay(500).springify()} style={{ backgroundColor: colors.card, borderRadius: 16, padding: 16, gap: 12 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <Text style={{ fontSize: 20, fontWeight: '700', color: colors.text }}>{"Friends' Verdict"}</Text>
              {score !== null ? <Text style={{ fontSize: 15, fontWeight: '600', color: colors.link }}>{`${score}% liked`}</Text> : null}
            </View>
            {total === 0 ? (
              <Text style={{ fontSize: 15, color: colors.muted }}>No one in your circle has rated this yet.</Text>
            ) : (
              verdicts.map((v, i) => <Bar key={v} v={v} index={i} count={data.counts[v]} total={total} />)
            )}
            {data.notes.map((n) => (
              <View key={n.id} style={{ gap: 12 }}>
                <View style={{ height: 0.5, backgroundColor: colors.sep }} />
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Avatar initials={initials(n.user.displayName)} color={avatarColor(n.user.id)} size={34} />
                  <Text style={{ flex: 1, fontSize: 15, lineHeight: 22, color: colors.text2 }}>
                    <Text style={{ fontWeight: '600', color: colors.text }}>{n.user.displayName.split(' ')[0]}</Text>
                    {` · ${verdictLabel[n.verdict]}\n${n.note ?? ''}`}
                  </Text>
                </View>
              </View>
            ))}
          </Animated.View>
          {data.myVerdict ? <Text style={{ fontSize: 13, color: colors.muted, textAlign: 'center' }}>{`You rated this: ${verdictLabel[data.myVerdict]}`}</Text> : null}
        </View>
      </Animated.ScrollView>
      {back}
    </View>
  );
}

const kindLabel: Record<Provider['type'], string> = { flatrate: 'Included', rent: 'Rent', buy: 'Buy' };

function ProviderRow({ provider }: { provider: Provider }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16, minHeight: 44 }}>
      <Text style={{ fontSize: 17, color: colors.text }}>{provider.name}</Text>
      <Text style={{ fontSize: 15, color: colors.muted }}>{kindLabel[provider.type]}</Text>
    </View>
  );
}

function Bar({ v, index, count, total }: { v: Verdict; index: number; count: number; total: number }) {
  const { colors } = useTheme();
  const w = useSharedValue(0);
  useEffect(() => {
    w.set(withDelay(500 + index * 90, withSpring(count / total, { damping: 18 })));
  }, [w, count, total, index]);
  const fill = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Text style={{ width: 70, fontSize: 14, color: colors.text2 }}>{verdictLabel[v]}</Text>
      <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.fill, overflow: 'hidden' }}>
        <Animated.View style={[{ height: '100%', borderRadius: 4, backgroundColor: colors.verdictSolid[v] }, fill]} />
      </View>
      <Text style={{ width: 16, textAlign: 'right', fontSize: 14, color: colors.muted }}>{count}</Text>
    </View>
  );
}
