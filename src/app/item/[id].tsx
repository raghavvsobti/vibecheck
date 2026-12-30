import { ReportButton } from '@/components/ReportButton';
import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, Linking, ScrollView, View } from 'react-native';
import { Text } from '@/components/Text';
import Animated, {
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { imgSource, NetImage, Poster } from '@/components/Poster';
import { Sticker } from '@/components/fx/Sticker';
import { VibeCheckHeader } from '@/components/Vibe';
import { NowPill } from '@/components/NowStrip';
import { SentToYou } from '@/components/FriendNote';
import { TrailerPlayer } from '@/components/TrailerPlayer';
import { Bone } from '@/components/Skeleton';
import { Avatar, PressScale, Separator, usePop } from '@/components/ui';
import { Refresher } from '@/components/Refresher';
import { useItemDetails, useSavedIds, useToggleSave } from '@/hooks/data';
import { useImage } from '@/lib/images';
import { useRefresh } from '@/hooks/refresh';
import { avatarColor, deviceRegion, initials } from '@/lib/format';
import { categoryLabel, type Item, type ItemInfo, type Provider } from '@/lib/types';
import { DUR, ease, fade } from '@/theme/motion';
import { display, useTheme, verdictLabel, verdicts, type Verdict } from '@/theme';

type IconName = ComponentProps<typeof Ionicons>['name'];

const HERO = 460;
const isPlaceCat = (c: Item['category']) => c === 'place' || c === 'experience' || c === 'food';

/** The main button, in the right words for each kind of thing. */
const DONE: Record<Item['category'], string> = {
  movie: 'I watched this',
  tv: 'I watched this',
  book: 'I read this',
  game: 'I played this',
  place: 'I have been here',
  country: 'I have been here',
  food: 'I ate here',
  experience: 'I did this',
  adventure: 'I did this',
};

export default function ItemDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { data, isLoading, loadingMore } = useItemDetails(id);
  const pull = useRefresh('item', 'item-extra', 'saved', 'friends', 'activity');
  const { data: savedMap } = useSavedIds();
  const toggle = useToggleSave();
  const [playing, setPlaying] = useState(false);
  const item = data?.item;
  const on = !!(item && savedMap?.[item.id]);

  const y = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    y.value = e.contentOffset.y;
  });

  const back = (
    <PressScale onPress={() => router.back()} accessibilityLabel="Back" style={{ position: 'absolute', top: insets.top + 6, left: 16, width: 40, height: 40, borderRadius: 20, overflow: 'hidden' }}>
      <BlurView intensity={40} tint="dark" style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.25)' }}>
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

  const info = data.info;
  const isPlace = isPlaceCat(item.category);
  const trailer = info.trailer ?? (item.trailerKey ? { youtube: item.trailerKey } : undefined);
  const mapUrl = info.coords
    ? `https://www.google.com/maps/search/?api=1&query=${info.coords.lat},${info.coords.lon}`
    : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${item.title} ${item.subtitle ?? ''}`)}`;
  const checkIn = () => router.push({ pathname: '/check-in', params: { itemId: item.id } });

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Animated.ScrollView refreshControl={<Refresher {...pull} offset={insets.top} />} onScroll={onScroll} scrollEventThrottle={16} showsVerticalScrollIndicator={false}>
        <Hero item={item} info={info} y={y} />

        <View style={{ paddingHorizontal: 16, paddingBottom: insets.bottom + 40, gap: 18 }}>
          <View style={{ gap: 12 }}>
            <MetaLine info={info} />
            {/* The verdict is the point of the app, so it is the main button. */}
            <PressScale onPress={checkIn} accessibilityRole="button" accessibilityLabel={data.myVerdict ? `You said ${verdictLabel[data.myVerdict]}. Change it.` : DONE[item.category]} style={{ minHeight: 54, borderRadius: 27, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: data.myVerdict ? colors.card : colors.accent }}>
              {data.myVerdict ? <Sticker verdict={data.myVerdict} size={36} /> : <Ionicons name="add-circle" size={22} color={colors.onAccent} />}
              <Text style={{ fontSize: 17, fontWeight: '800', color: data.myVerdict ? colors.text : colors.onAccent }}>{data.myVerdict ? `You said ${verdictLabel[data.myVerdict]}` : DONE[item.category]}</Text>
              {data.myVerdict ? <Text style={{ fontSize: 14, fontWeight: '600', color: colors.link }}>Change</Text> : null}
            </PressScale>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }} style={{ marginHorizontal: -16 }}>
              <NowPill item={item} />
              <PillAction icon={on ? 'checkmark' : 'bookmark-outline'} label={on ? 'Saved' : 'Save'} active={on} onPress={() => toggle.mutate({ item, saved: on })} />
              {trailer ? <PillAction icon={playing ? 'close' : 'play'} label={playing ? 'Close trailer' : 'Trailer'} onPress={() => setPlaying((p) => !p)} /> : null}
              {isPlace ? <PillAction icon="navigate-outline" label="Directions" onPress={() => Linking.openURL(mapUrl)} /> : null}
              <PillAction icon="paper-plane-outline" label="Send" onPress={() => router.push({ pathname: '/send', params: { itemId: item.id } })} />
              {item.category === 'movie' || item.category === 'tv' ? <PillAction icon="people-outline" label="Watch party" onPress={() => router.push({ pathname: '/party/new', params: { itemId: item.id } })} /> : null}
            </ScrollView>
          </View>

          <SentToYou item={item} />

          {playing && trailer ? (
            <Animated.View entering={fade()}>
              <TrailerPlayer youtube={trailer.youtube} url={trailer.url} />
            </Animated.View>
          ) : null}

          {data.partial ? (
            <View style={{ backgroundColor: colors.card, borderRadius: 26, padding: 18, gap: 14 }}>
              <Bone w="45%" h={22} />
              <Bone h={12} />
              <Bone h={12} />
              <Bone w="70%" h={12} />
            </View>
          ) : (
            <Animated.View entering={fade()}>
              <Verdicts data={data} />
            </Animated.View>
          )}

          {/* Trailer, cast and photos come from outside sources and take longer than your friends' verdicts. */}
          {loadingMore ? (
            <View accessibilityLabel="Loading details" style={{ backgroundColor: colors.card, borderRadius: 16, padding: 16, gap: 10 }}>
              <Bone w="35%" h={16} />
              <Bone h={12} />
              <Bone h={12} />
              <Bone w="60%" h={12} />
            </View>
          ) : null}

          {data.providers.length > 0 ? (
            <Card title={`Where to watch${data.providers.some((p) => p.logoUrl) ? ` in ${deviceRegion()}` : ''}`}>
              {data.providers.map((p, i) => (
                <View key={`${p.name}-${p.type}`}>
                  {i > 0 ? <Separator /> : null}
                  <ProviderRow provider={p} />
                </View>
              ))}
            </Card>
          ) : null}

          {info.description ? <About text={info.description} /> : null}

          {info.facts.length > 0 ? (
            <Card title={isPlace ? 'About this place' : 'Details'}>
              <View style={{ paddingHorizontal: 16, paddingBottom: 12, flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 }}>
                {info.facts.map((f) => (
                  <View key={f.label} style={{ width: f.value.length > 26 ? '100%' : '50%', paddingRight: 8 }}>
                    <Text style={{ fontSize: 13, fontWeight: '600', color: colors.muted }}>{f.label}</Text>
                    <Text style={{ fontSize: 15, color: colors.text, marginTop: 3 }}>{f.value}</Text>
                  </View>
                ))}
              </View>
            </Card>
          ) : null}

          {isPlace && info.coords ? (
            <PressScale onPress={() => Linking.openURL(mapUrl)} accessibilityRole="button" style={{ backgroundColor: colors.card, borderRadius: 16, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <View style={{ width: 48, height: 48, borderRadius: 12, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="navigate" size={24} color={colors.link} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>Directions</Text>
                <Text style={{ fontSize: 13, color: colors.muted }}>{item.subtitle ?? 'Open in your maps app'}</Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </PressScale>
          ) : null}

          {info.people.length > 0 ? (
            <View>
              <SectionTitle>{item.category === 'tv' || item.category === 'movie' ? 'Cast' : 'People'}</SectionTitle>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
                {info.people.map((p) => (
                  <View key={`${p.name}-${p.role}`} style={{ width: 84, alignItems: 'center', gap: 6 }}>
                    {p.image ? (
                      <NetImage uri={p.image} style={{ width: 72, height: 72, borderRadius: 36 }} contentFit="cover" fallback={avatarColor(p.name)} />
                    ) : (
                      <Avatar initials={initials(p.name)} color={avatarColor(p.name)} size={72} />
                    )}
                    <Text numberOfLines={2} style={{ fontSize: 13, fontWeight: '600', color: colors.text, textAlign: 'center' }}>{p.name}</Text>
                    {p.role ? <Text numberOfLines={1} style={{ fontSize: 12, color: colors.muted, textAlign: 'center' }}>{p.role}</Text> : null}
                  </View>
                ))}
              </ScrollView>
            </View>
          ) : null}

          {info.images.length > 0 ? (
            <View>
              <SectionTitle>{isPlace ? 'Photos' : 'Gallery'}</SectionTitle>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} decelerationRate="fast" snapToInterval={262} contentContainerStyle={{ gap: 12 }}>
                {info.images.map((u) => (
                  <NetImage key={u} uri={u} style={{ width: 250, height: 160, borderRadius: 12 }} contentFit="cover" />
                ))}
              </ScrollView>
            </View>
          ) : null}

          {info.links.length > 0 || info.credit ? (
            <View style={{ gap: 8, alignItems: 'center' }}>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' }}>
                {info.links.map((l) => (
                  <PressScale key={l.url} onPress={() => Linking.openURL(l.url)} style={{ minHeight: 36, paddingHorizontal: 14, borderRadius: 18, flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: colors.fill }}>
                    <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text }}>{l.label}</Text>
                    <Ionicons name="open-outline" size={14} color={colors.muted} />
                  </PressScale>
                ))}
              </View>
              {info.credit ? <Text style={{ fontSize: 12, color: colors.muted, textAlign: 'center' }}>{info.credit}</Text> : null}
            </View>
          ) : null}
        </View>
      </Animated.ScrollView>
      {back}
    </View>
  );
}

/** Three hero layouts: full-bleed photo (places, items with a backdrop), or a poster on a blurred copy of itself. */
function Hero({ item, info, y }: { item: Item; info: ItemInfo; y: { value: number } }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const zoom = useSharedValue(1.04);
  useEffect(() => {
    zoom.set(withTiming(1, { duration: 900, easing: ease }));
  }, [zoom]);
  const parallax = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(y.value, [-200, 0, HERO], [-100, 0, HERO * 0.4]) }, { scale: zoom.value * interpolate(y.value, [-200, 0], [1.5, 1], 'clamp') }],
  }));

  const poster = item.imageUrl ?? info.image_url;
  const wide = item.backdropUrl ?? info.backdrop_url ?? (isPlaceCat(item.category) ? poster : undefined);
  const posterStyle = !wide && !!poster;
  const big = useImage(wide);
  const small = useImage(wide ? undefined : poster);
  const tall = item.category === 'book' ? 1.5 : 1.48;

  return (
    <View style={{ height: HERO, overflow: 'hidden' }}>
      <Animated.View style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }, parallax]}>
        {big.src ? (
          <Image source={imgSource(big.src)} key={big.key} onError={big.onError} onLoad={big.onLoad} style={{ flex: 1 }} contentFit="cover" transition={300} />
        ) : small.src ? (
          <Image source={imgSource(small.src)} key={small.key} onError={small.onError} onLoad={small.onLoad} style={{ flex: 1, opacity: 0.55 }} contentFit="cover" blurRadius={40} transition={300} />
        ) : (
          <Poster item={item} height={HERO} radius={0} untitled />
        )}
      </Animated.View>
      <LinearGradient colors={['rgba(0,0,0,0.35)', 'transparent', 'transparent', colors.bg]} locations={[0, 0.25, 0.55, 1]} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />

      {posterStyle ? (
        <Animated.View entering={fade()} style={{ position: 'absolute', top: insets.top + 56, alignSelf: 'center', shadowColor: '#000', shadowOpacity: 0.5, shadowRadius: 24, shadowOffset: { width: 0, height: 14 }, elevation: 12 }}>
          <NetImage uri={poster} style={{ width: 150, height: 150 * tall, borderRadius: 10 }} contentFit="cover" />
        </Animated.View>
      ) : null}

      <View style={{ position: 'absolute', left: 20, right: 20, bottom: 14, gap: 6, alignItems: posterStyle ? 'center' : 'flex-start' }}>
        <View style={{ paddingHorizontal: 10, height: 26, borderRadius: 13, justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.55)' }}>
          <Text style={{ fontSize: 13, fontWeight: '700', color: '#FFFFFF' }}>{categoryLabel[item.category]}</Text>
        </View>
        <Text accessibilityRole="header" numberOfLines={3} style={{ ...display, fontSize: posterStyle ? 30 : 38, lineHeight: posterStyle ? 34 : 42, letterSpacing: -1, color: colors.text, textAlign: posterStyle ? 'center' : 'left' }}>
          {item.title}
        </Text>
        {item.subtitle || info.tagline ? (
          <Text numberOfLines={2} style={{ fontSize: 14, color: colors.text2, textAlign: posterStyle ? 'center' : 'left' }}>{info.tagline && info.tagline !== item.subtitle ? info.tagline : item.subtitle}</Text>
        ) : null}
      </View>
    </View>
  );
}

function MetaLine({ info }: { info: ItemInfo }) {
  const { colors } = useTheme();
  if (!info.tags.length && !info.rating) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, alignItems: 'center' }}>
      {info.rating ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, height: 28, borderRadius: 14, backgroundColor: colors.fill }}>
          <Ionicons name="star" size={13} color="#F5C518" />
          <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>{`${info.rating.value}/${info.rating.max}`}</Text>
          <Text style={{ fontSize: 12, color: colors.muted }}>{info.rating.source}</Text>
        </View>
      ) : null}
      {info.tags.map((t) => (
        <View key={t} style={{ paddingHorizontal: 10, height: 28, borderRadius: 14, justifyContent: 'center', borderWidth: 1, borderColor: colors.sep }}>
          <Text style={{ fontSize: 13, color: colors.text2 }}>{t}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

function PillAction({ icon, label, onPress, active }: { icon: IconName; label: string; onPress: () => void; active?: boolean }) {
  const { colors } = useTheme();
  const pop = usePop(active);
  return (
    <Animated.View style={pop}>
      <PressScale onPress={onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!active }} style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: active ? colors.chip : colors.card }}>
        <Ionicons name={icon} size={18} color={active ? colors.onChip : colors.text} />
        <Text style={{ fontSize: 15, fontWeight: '700', color: active ? colors.onChip : colors.text }}>{label}</Text>
      </PressScale>
    </Animated.View>
  );
}

function SectionTitle({ children }: { children: string }) {
  const { colors } = useTheme();
  return <Text style={{ ...display, fontSize: 20, color: colors.text, marginBottom: 10 }}>{children}</Text>;
}

function Card({ title, children }: { title: string; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden' }}>
      <Text style={{ fontSize: 13, fontWeight: '600', color: colors.muted, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 }}>{title}</Text>
      {children}
    </View>
  );
}

function About({ text }: { text: string }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const long = text.length > 280;
  return (
    <View>
      <SectionTitle>About</SectionTitle>
      <Text style={{ fontSize: 15, lineHeight: 23, color: colors.text2 }} numberOfLines={open || !long ? undefined : 5}>
        {text}
      </Text>
      {long ? (
        <PressScale haptic={false} onPress={() => setOpen((o) => !o)} style={{ alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center' }}>
          <Text style={{ fontSize: 15, fontWeight: '600', color: colors.link }}>{open ? 'Less' : 'More'}</Text>
        </PressScale>
      ) : null}
    </View>
  );
}

const kindLabel: Record<Provider['type'], string> = { flatrate: 'Stream', rent: 'Rent', buy: 'Buy' };

function ProviderRow({ provider }: { provider: Provider }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 48 }}>
      {provider.logoUrl ? <NetImage uri={provider.logoUrl} style={{ width: 28, height: 28, borderRadius: 6 }} /> : <Ionicons name="tv-outline" size={22} color={colors.muted} />}
      <Text style={{ flex: 1, fontSize: 17, color: colors.text }}>{provider.name}</Text>
      <Text style={{ fontSize: 15, color: colors.muted }}>{kindLabel[provider.type]}</Text>
    </View>
  );
}

function Verdicts({ data }: { data: NonNullable<ReturnType<typeof useItemDetails>['data']> }) {
  const { colors } = useTheme();
  const total = verdicts.reduce((n, v) => n + data.counts[v], 0);
  return (
    <View style={{ backgroundColor: colors.card, borderRadius: 26, padding: 18, gap: 14 }}>
      <VibeCheckHeader counts={data.counts} />
      {total === 0 ? null : verdicts.map((v, i) => <Bar key={v} v={v} index={i} count={data.counts[v]} total={total} />)}
      {data.notes.map((n) => (
        <View key={n.id} style={{ gap: 12 }}>
          <View style={{ height: 0.5, backgroundColor: colors.sep }} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Avatar initials={initials(n.user.displayName)} color={avatarColor(n.user.id)} uri={n.user.avatarUrl} size={34} />
            <Text style={{ flex: 1, fontSize: 15, lineHeight: 22, color: colors.text2 }}>
              <Text style={{ fontWeight: '600', color: colors.text }}>{n.user.displayName.split(' ')[0]}</Text>
              {`, ${verdictLabel[n.verdict]}\n${n.note ?? ''}`}
            </Text>
            <ReportButton kind="checkin" id={n.id} owner={n.user.id} compact />
          </View>
        </View>
      ))}
    </View>
  );
}

function Bar({ v, index, count, total }: { v: Verdict; index: number; count: number; total: number }) {
  const { colors } = useTheme();
  const w = useSharedValue(0);
  useEffect(() => {
    w.set(withDelay(200 + index * 50, withTiming(count / total, { duration: DUR.slow, easing: ease })));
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
