import { shareText } from '@/lib/share';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Sunburst } from '@/components/fx/Sunburst';
import { Poster } from '@/components/Poster';
import { PressScale } from '@/components/ui';
import { useAllHistory } from '@/hooks/data';
import { topCategories } from '@/lib/types';
import { recap } from '@/lib/vibe';
import { display, ink, useTheme } from '@/theme';
import { COUNTRIES, flagEmoji } from '../../supabase/functions/_shared/countries';

type IconName = keyof typeof Ionicons.glyphMap;
const catLabel = (c: string) => topCategories.find((t) => t.category === c)?.label ?? 'Activities';

/** Counts up to a number when the slide appears. */
function CountUp({ to, style }: { to: number; style: object }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (to <= 0) return;
    const start = Date.now();
    const id = setInterval(() => {
      const p = Math.min(1, (Date.now() - start) / 900);
      setN(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p >= 1) clearInterval(id);
    }, 30);
    return () => clearInterval(id);
  }, [to]);
  return <Text style={style}>{to <= 0 ? 0 : n}</Text>;
}

/** Your year as a tap-through story: totals, favourites, places and your vibe type. */
export default function RecapScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const all = useAllHistory('me');
  const year = new Date().getFullYear();
  const r = useMemo(() => recap(all.data, year), [all.data, year]);
  const [i, setI] = useState(0);

  // Each slide is one flat wall colour. Text flips to dark ink on the light walls.
  const walls = [colors.wall, ink.mango, ink.magenta, ink.sky, colors.wall];
  const fg = [ '#FFFFFF', ink.black, '#FFFFFF', ink.black, '#FFFFFF' ][i];
  const big = { ...display, fontSize: 120, lineHeight: 118, letterSpacing: -5, color: fg };
  const head = { ...display, fontSize: 36, lineHeight: 38, letterSpacing: -1.2, color: fg };
  const body = { fontSize: 18, lineHeight: 25, fontWeight: '600' as const, color: fg, opacity: 0.85 };
  const eyebrow = { fontSize: 15, fontWeight: '700' as const, color: fg, opacity: 0.8 };

  const all5: { node: ReactNode }[] = [
    {
      node: (
        <>
          <Text style={eyebrow}>{`Your ${year} vibe`}</Text>
          <CountUp to={r.total} style={big} />
          <Text style={head}>{r.total === 1 ? 'thing checked' : 'things checked'}</Text>
          <Text style={body}>{r.bestMonth && r.total ? `${r.bestMonth.name} was your busiest month, with ${r.bestMonth.count}.` : 'Check something in to start your year.'}</Text>
        </>
      ),
    },
    {
      node: (
        <>
          <Text style={eyebrow}>Where your time went</Text>
          <Text style={head}>{r.byCategory[0] ? `Mostly ${catLabel(r.byCategory[0].category)}` : 'Nothing yet'}</Text>
          <View style={{ gap: 10, alignSelf: 'stretch', marginTop: 8, flexShrink: 0 }}>
            {r.byCategory.slice(0, 5).map((c, k) => (
              <View key={c.category} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, height: 34, flexShrink: 0 }}>
                <Text style={{ ...display, width: 46, fontSize: 24, color: fg, textAlign: 'right' }}>{c.count}</Text>
                <View style={{ flex: 1, height: 34, borderRadius: 10, backgroundColor: 'rgba(0,0,0,0.12)', overflow: 'hidden', justifyContent: 'center' }}>
                  <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.max(8, (c.count / r.byCategory[0].count) * 100)}%`, backgroundColor: k === 0 ? ink.black : 'rgba(0,0,0,0.25)', borderRadius: 10 }} />
                  <Text style={{ paddingLeft: 12, fontSize: 15, fontWeight: '800', color: k === 0 ? ink.mango : ink.black }}>{catLabel(c.category)}</Text>
                </View>
              </View>
            ))}
          </View>
        </>
      ),
    },
    {
      node: (
        <>
          <Text style={eyebrow}>The ones you loved</Text>
          <CountUp to={r.loved} style={big} />
          <Text style={head}>loved it</Text>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
            {r.lovedItems.slice(0, 4).map((it) => <Poster key={it.id} item={it} width={72} height={104} radius={10} />)}
          </View>
          <Text style={body}>{r.skipped ? `And ${r.skipped} you told friends to skip.` : 'And you skipped nothing. Lucky year.'}</Text>
        </>
      ),
    },
    {
      node: (
        <>
          <Text style={eyebrow}>Out in the world</Text>
          <CountUp to={r.countries.length} style={big} />
          <Text style={head}>{r.countries.length === 1 ? 'country' : 'countries'}</Text>
          {r.countries.length ? <Text style={{ fontSize: 34 }}>{r.countries.slice(0, 10).map((n) => COUNTRIES.find((c) => c.name === n)?.code).filter(Boolean).map((c) => flagEmoji(c!)).join(' ')}</Text> : null}
          <Text style={body}>{r.adventures.length ? `Plus ${r.adventures.length} ${r.adventures.length === 1 ? 'adventure' : 'adventures'}: ${r.adventures.slice(0, 3).join(', ')}.` : 'No adventures logged yet. Next year?'}</Text>
        </>
      ),
    },
    {
      node: (
        <>
          <Text style={eyebrow}>Your vibe type</Text>
          <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: ink.mango, borderWidth: 4, borderColor: ink.chalk, alignItems: 'center', justifyContent: 'center', marginVertical: 8, transform: [{ rotate: '8deg' }] }}>
            <Ionicons name={r.persona.icon as IconName} size={50} color={ink.black} />
          </View>
          <Text style={{ ...head, fontSize: 48, lineHeight: 50 }}>{r.persona.title}</Text>
          <Text style={body}>{r.persona.tone}</Text>
          <PressScale
            onPress={() => shareText(`My ${year} on VibeCheck: ${r.total} things checked, ${r.loved} loved, ${r.countries.length} countries. Vibe type: ${r.persona.title}.`)}
            accessibilityRole="button"
            style={{ minHeight: 52, paddingHorizontal: 26, borderRadius: 26, flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: ink.mango, marginTop: 14 }}
          >
            <Ionicons name="share-social" size={19} color={ink.black} />
            <Text style={{ ...display, fontSize: 17, color: ink.black }}>Share my year</Text>
          </PressScale>
        </>
      ),
    },
  ];
  // Nothing checked in this year: one slide that says so, not five slides of zeros.
  const slides: { node: ReactNode }[] =
    r.total > 0 || all.isLoading
      ? all5
      : [
          {
            node: (
              <>
                <Text style={eyebrow}>{`Your ${year} vibe`}</Text>
                <Text style={head}>Your story starts with one check-in</Text>
                <Text style={body}>Rate a movie, a meal or a place. Your recap fills in as you go.</Text>
                <PressScale onPress={() => router.replace('/check-in')} accessibilityRole="button" style={{ minHeight: 52, paddingHorizontal: 24, borderRadius: 26, justifyContent: 'center', backgroundColor: ink.mango, marginTop: 10 }}>
                  <Text style={{ fontSize: 17, fontWeight: '800', color: ink.black }}>Check in now</Text>
                </PressScale>
              </>
            ),
          },
        ];
  const last = slides.length - 1;
  const slide = slides[i];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Sunburst key={i} color={walls[i]} rays={fg === '#FFFFFF' ? '#FFFFFF' : '#000000'} rayOpacity={0.08} origin={{ x: 0.85, y: 0.2 }} spin />
      {all.isLoading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.muted} />
        </View>
      ) : (
        <Animated.View key={i} entering={FadeIn.duration(280)} style={{ flex: 1, justifyContent: 'center', alignItems: 'flex-start', gap: 10, paddingHorizontal: 28 }}>
          {slide.node}
        </Animated.View>
      )}
      {/* Tap left to go back, right to go on. Kept clear of the share button on the last slide. */}
      {slides.length > 1 ? (
        <>
        <Pressable accessibilityLabel="Previous" onPress={() => setI((n) => Math.max(0, n - 1))} style={{ position: 'absolute', left: 0, top: 100, bottom: i === last ? 260 : 0, width: '32%' }} />
        <Pressable accessibilityLabel="Next" onPress={() => (i === last ? router.back() : setI((n) => n + 1))} style={{ position: 'absolute', right: 0, top: 100, bottom: i === last ? 260 : 0, width: '68%' }} />
        </>
      ) : null}
      <View style={{ position: 'absolute', top: insets.top + 10, left: 16, right: 16, gap: 12 }}>
        <View style={{ flexDirection: 'row', gap: 5 }}>
          {slides.map((_, k) => <View key={k} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: fg, opacity: k <= i ? 1 : 0.3 }} />)}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={{ ...display, fontSize: 16, color: fg }}>{`VibeCheck ${year}`}</Text>
          <PressScale onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Close" style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.2)' }}>
            <Ionicons name="close" size={22} color={fg} />
          </PressScale>
        </View>
      </View>
    </View>
  );
}
