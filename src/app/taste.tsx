import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CUISINES, LANGS, SCREEN_GENRES } from '../../supabase/functions/_shared/taste';
import { Sticker } from '@/components/fx/Sticker';
import { NearBar } from '@/components/NearBar';
import { Poster } from '@/components/Poster';
import { Bone } from '@/components/Skeleton';
import { Text } from '@/components/Text';
import { Chip, EmptyState, PressScale, RetryButton, SectionLabel } from '@/components/ui';
import { useMyItems, useSavedIds, useSaveTaste, useTaste } from '@/hooks/data';
import { deviceRegion } from '@/lib/format';
import { endWelcome, pendingInvite } from '@/lib/invite';
import { repo } from '@/lib/repo';
import type { Item, Taste } from '@/lib/types';
import { display, useTheme, verdictLabel, type Verdict } from '@/theme';
import { fade } from '@/theme/motion';

const NEXT: Record<string, Verdict | undefined> = { none: 'loved', loved: 'liked', liked: 'skip', skip: undefined };
const toggled = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

/**
 * The quick start: what you watch, what you eat, what you thought of things you know, and what looks good.
 * New people see it right after their profile. Anyone can redo it from Settings.
 */
export default function TasteQuiz() {
  const { welcome } = useLocalSearchParams<{ welcome?: string }>();
  const { colors } = useTheme();
  const saved = useTaste();
  if (saved.isLoading) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  return <Steps first={saved.data ?? null} welcome={!!welcome} />;
}

function Steps({ first, welcome }: { first: Taste | null; welcome: boolean }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const save = useSaveTaste();
  const mine = useMyItems();
  const lists = useSavedIds();
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [step, setStep] = useState(0);
  const [genres, setGenres] = useState<string[]>(first?.genres ?? []);
  const [langs, setLangs] = useState<string[]>(first?.langs ?? (deviceRegion() === 'IN' || deviceRegion() === 'AE' ? ['en', 'hi'] : ['en']));
  const [cuisines, setCuisines] = useState<string[]>(first?.cuisines ?? []);
  const [rated, setRated] = useState<Record<string, Verdict>>({});
  const [want, setWant] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const taste = useMemo<Taste>(() => ({ genres, cuisines, langs }), [genres, cuisines, langs]);
  // Start fetching titles while the food question is up, so the grid is ready.
  const known = useQuery({ queryKey: ['starter', langs.join(','), genres.join(',')], queryFn: () => repo.starter(taste), enabled: step >= 1, staleTime: Infinity });
  const loved = Object.keys(rated).filter((id) => rated[id] === 'loved').slice(0, 3);
  const next = useQuery({
    queryKey: ['starter-next', JSON.stringify(taste), loved.join(',')],
    queryFn: async () => {
      const [screen, food] = await Promise.all([
        repo.suggest({ ...taste, categories: ['movie', 'tv'], seeds: loved }),
        cuisines.length ? repo.suggest({ ...taste, categories: ['food'], seeds: [] }).catch(() => []) : [],
      ]);
      // Two titles, then a restaurant.
      const out: Item[] = [];
      const [a, b] = [screen.map((s) => s.item), food.map((s) => s.item)];
      while (a.length || b.length) out.push(...a.splice(0, 2), ...b.splice(0, 1));
      return out;
    },
    enabled: step === 3,
    staleTime: Infinity,
  });

  const done = useMemo(() => new Set([...(mine.data ?? []).map((m) => m.itemId)]), [mine.data]);
  const toRate = (known.data ?? []).filter((i) => !done.has(i.id)).slice(0, 24);
  const toWant = (next.data ?? []).filter((i) => !done.has(i.id) && !rated[i.id] && !lists.data?.[i.id]).slice(0, 18);

  useEffect(() => {
    scroll.current?.scrollTo({ y: 0, animated: false });
  }, [step]);

  const leave = async () => {
    await endWelcome();
    if (!welcome) return router.canGoBack() ? router.back() : router.replace('/');
    const code = await pendingInvite();
    router.replace(code ? `/invite/${code}` : '/invite?welcome=1');
  };

  const finish = async () => {
    setBusy(true);
    setError('');
    try {
      await save.mutateAsync(taste);
      // Quick ratings go on your profile, not in friends' feeds: twenty at once would bury everyone else.
      const posts = toRate.filter((i) => rated[i.id]);
      const wants = toWant.filter((i) => want.includes(i.id));
      const results = await Promise.allSettled([
        ...posts.map((item) => repo.postCheckIn({ item, verdict: rated[item.id], visibility: 'friends', recommendTo: [], inFeed: false }).then(() => setRated((r) => { const { [item.id]: _, ...rest } = r; return rest; }))),
        ...wants.map((item) => repo.saveItem(item)),
      ]);
      qc.invalidateQueries();
      if (results.some((r) => r.status === 'rejected')) throw new Error('Some answers did not save. Tap Finish to try those again.');
      await leave();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save. Try again.');
      setBusy(false);
    }
  };

  const count = Object.keys(rated).length;
  const pages = [
    { title: 'What do you like to watch?', body: 'Pick as many as you want.' },
    { title: 'What do you like to eat?', body: 'We look for these near you.' },
    { title: 'Seen any of these?', body: `Tap once for ${verdictLabel.loved}, twice for ${verdictLabel.liked}, three times for ${verdictLabel.skip}.` },
    { title: 'What looks good?', body: 'Picked from your answers. Tap to save it to your list.' },
  ];
  const chips = { flexDirection: 'row' as const, flexWrap: 'wrap' as const, gap: 9 };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingHorizontal: 20, paddingTop: 10, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <PressScale haptic={false} onPress={() => (step ? setStep(step - 1) : leave())} disabled={busy || (welcome && !step)} accessibilityRole="button" accessibilityLabel={step ? 'Back' : 'Close'} style={{ minHeight: 44, minWidth: 44, justifyContent: 'center', opacity: welcome && !step ? 0 : 1 }}>
            <Ionicons name={step ? 'chevron-back' : 'close'} size={26} color={colors.text} />
          </PressScale>
          <PressScale haptic={false} onPress={leave} disabled={busy} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ fontSize: 16, fontWeight: '600', color: colors.muted }}>{welcome ? 'Skip' : ''}</Text>
          </PressScale>
        </View>
        <View accessibilityLabel={`Step ${step + 1} of ${pages.length}`} style={{ flexDirection: 'row', gap: 5 }}>
          {pages.map((p, i) => <View key={p.title} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i <= step ? colors.accent : colors.fill }} />)}
        </View>
      </View>

      <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: 30 }}>
        <Animated.View key={step} entering={fade()} style={{ gap: 20 }}>
          <View style={{ gap: 6 }}>
            <Text accessibilityRole="header" style={{ ...display, fontSize: 35, lineHeight: 36, letterSpacing: -1.1, color: colors.text }}>{pages[step].title}</Text>
            <Text style={{ fontSize: 16, lineHeight: 22, color: colors.text2 }}>{pages[step].body}</Text>
          </View>

          {step === 0 ? (
            <>
              <View style={chips}>{SCREEN_GENRES.map((g) => <Chip key={g} label={g} active={genres.includes(g)} onPress={() => setGenres((l) => toggled(l, g))} />)}</View>
              <View style={{ gap: 4 }}>
                <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text2, paddingBottom: 6 }}>In which languages?</Text>
                <View style={chips}>{LANGS.map((l) => <Chip key={l.code} label={l.label} active={langs.includes(l.code)} onPress={() => setLangs((x) => toggled(x, l.code))} />)}</View>
              </View>
            </>
          ) : null}

          {step === 1 ? (
            <>
              <View style={chips}>{CUISINES.map((c) => <Chip key={c.label} label={c.label} active={cuisines.includes(c.label)} onPress={() => setCuisines((l) => toggled(l, c.label))} />)}</View>
              <View>
                <SectionLabel>Where are you?</SectionLabel>
                <NearBar />
              </View>
            </>
          ) : null}

          {step === 2 ? (
            <Grid
              items={toRate}
              loading={known.isLoading}
              failed={known.isError}
              retry={known.refetch}
              empty="You rated all of these already."
              mark={(i) => (rated[i.id] ? <Sticker verdict={rated[i.id]} size={72} /> : null)}
              state={(i) => (rated[i.id] ? verdictLabel[rated[i.id]] : 'not rated')}
              onTap={(i) =>
                setRated((r) => {
                  const v = NEXT[r[i.id] ?? 'none'];
                  const { [i.id]: _, ...rest } = r;
                  return v ? { ...rest, [i.id]: v } : rest;
                })
              }
            />
          ) : null}

          {step === 3 ? (
            <Grid
              items={toWant}
              loading={next.isLoading}
              failed={next.isError}
              retry={next.refetch}
              empty="Nothing to show yet. Finish here and your picks fill up as you rate things."
              mark={(i) =>
                want.includes(i.id) ? (
                  <View style={{ width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent }}>
                    <Ionicons name="bookmark" size={24} color={colors.onAccent} />
                  </View>
                ) : null
              }
              state={(i) => (want.includes(i.id) ? 'saved' : 'not saved')}
              onTap={(i) => setWant((l) => toggled(l, i.id))}
            />
          ) : null}
        </Animated.View>
      </ScrollView>

      <View style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: insets.bottom + 12, gap: 8, borderTopWidth: 0.5, borderTopColor: colors.sep, backgroundColor: colors.bg }}>
        {error ? <Text style={{ fontSize: 14, color: colors.accent, textAlign: 'center' }}>{error}</Text> : null}
        <PressScale onPress={() => (step < 3 ? setStep(step + 1) : finish())} disabled={busy} accessibilityRole="button" style={{ minHeight: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent }}>
          {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={{ fontSize: 17, fontWeight: '800', color: colors.onAccent }}>{step === 3 ? 'Finish' : step === 2 ? (count ? `Next, ${count} rated` : 'None of these') : 'Next'}</Text>}
        </PressScale>
        {step === 2 ? <Text style={{ fontSize: 13, color: colors.muted, textAlign: 'center' }}>Ratings go on your profile, not in the feed.</Text> : null}
      </View>
    </View>
  );
}

type GridProps = { items: Item[]; loading: boolean; failed: boolean; retry: () => void; empty: string; mark: (i: Item) => React.ReactNode; state: (i: Item) => string; onTap: (i: Item) => void };

/** Posters three across. A tap puts a mark on one and dims it. */
function Grid({ items, loading, failed, retry, empty, mark, state, onTap }: GridProps) {
  const { colors } = useTheme();
  if (failed) return <EmptyState title="Could not load titles" body="Check your connection, or carry on without them." action={<RetryButton onPress={retry} />} />;
  if (!loading && !items.length) return <Text style={{ fontSize: 15, color: colors.muted }}>{empty}</Text>;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {loading
        ? Array.from({ length: 9 }, (_, i) => <View key={i} style={{ width: '31%', aspectRatio: 2 / 3 }}><Bone h={0} r={12} style={{ flex: 1, height: undefined }} /></View>)
        : items.map((i) => {
            const m = mark(i);
            return (
              <PressScale key={i.id} onPress={() => onTap(i)} accessibilityRole="button" accessibilityLabel={`${i.title}, ${state(i)}`} style={{ width: '31%', gap: 5 }}>
                <View style={{ aspectRatio: 2 / 3, borderRadius: 12, overflow: 'hidden' }}>
                  <Poster item={i} width="100%" height="100%" radius={12} />
                  {m ? <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.45)' }}>{m}</View> : null}
                </View>
                <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: colors.text }}>{i.title}</Text>
              </PressScale>
            );
          })}
    </View>
  );
}
