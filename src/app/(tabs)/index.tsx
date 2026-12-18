import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { HeaderButton } from '@/components/AppHeader';
import { BirthdayBanner } from '@/components/Birthdays';
import { CompactFeedCard } from '@/components/CompactFeedCard';
import { FilterBar } from '@/components/FilterSheet';
import { Deck } from '@/components/home/Deck';
import { FriendsRow } from '@/components/home/FriendsRow';
import { GroupedPost } from '@/components/home/GroupedPost';
import { GuessVibe } from '@/components/home/GuessVibe';
import { Throwback } from '@/components/home/Throwback';
import { MatchBanner } from '@/components/home/MatchBanner';
import { UpdateCard } from '@/components/UpdateCard';
import { Screen } from '@/components/Screen';
import { DeckSkeleton, FeedSkeleton } from '@/components/Skeleton';
import { Text } from '@/components/Text';
import { Chip, EmptyState, PressScale, RetryButton } from '@/components/ui';
import { useFeed, useFriendsPicks, useMyItems, useSavedIds, useToggleSave, useTrending } from '@/hooks/data';
import { applyFilters, EMPTY_FILTERS, type Filters } from '@/lib/filters';
import { buildDeck, dayWord, defaultIntent, groupByItem, intents, type Group } from '@/lib/home';
import { useAuth } from '@/state/auth';
import { useFeedLayout, usePassed } from '@/state/prefs';
import { display, useTheme } from '@/theme';

/**
 * Home answers one question first: what are we doing tonight? Pick a mood and swipe through what
 * your friends rated well. Below that, friends with something new, then the timeline, one post per thing.
 */
export default function Home() {
  const { colors } = useTheme();
  const { profile } = useAuth();
  const { data, isLoading, isRefetching, refetch, error } = useFeed();
  const picks = useFriendsPicks();
  const mine = useMyItems();
  const saved = useSavedIds();
  const toggle = useToggleSave();
  const [passed, pass] = usePassed();
  const [layout, setLayout] = useFeedLayout();
  const compact = layout === 'compact';
  // Until you pick a mood yourself, home opens on the one that fits the hour, or the first that has cards.
  const [picked, setPicked] = useState<number | null>(null);
  const [gone, setGone] = useState<string[]>([]);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const step = compact ? 14 : 5;
  const [limit, setLimit] = useState(step);

  const decks = useMemo(() => {
    const hide = new Set<string>([...(mine.data ?? []).map((m) => m.itemId), ...Object.keys(saved.data ?? {}), ...passed, ...gone]);
    return intents.map((m) => buildDeck(picks.data ?? [], m.categories, hide));
  }, [picks.data, mine.data, saved.data, passed, gone]);
  const [auto] = useState(defaultIntent);
  const firstFull = decks.findIndex((d) => d.length > 0);
  const intent = picked ?? (decks[auto].length || firstFull < 0 ? auto : firstFull);
  // No friend picks for this mood: fall back to what is popular, so the deck is never a dead end.
  const trending = useTrending(intents[intent].categories);
  const deck = useMemo(() => {
    if (decks[intent].length) return decks[intent];
    const hide = new Set<string>([...(mine.data ?? []).map((m) => m.itemId), ...Object.keys(saved.data ?? {}), ...passed, ...gone]);
    return (trending.data ?? []).filter((it) => !hide.has(it.id)).slice(0, 12).map((item) => ({ item, entries: [], latest: '', score: 0 }));
  }, [decks, intent, trending.data, mine.data, saved.data, passed, gone]);

  const rows = useMemo(() => applyFilters(data ?? [], filters), [data, filters]);
  const groups = useMemo(() => groupByItem(rows), [rows]);
  const total = compact ? rows.length : groups.length;

  const onSave = (g: Group) => {
    setGone((x) => [...x, g.item.id]);
    toggle.mutate({ item: g.item, saved: false, recommendedBy: g.entries[0]?.user.id });
  };
  const onPass = (g: Group) => {
    setGone((x) => [...x, g.item.id]);
    pass(g.item.id);
  };

  return (
    <Screen
      title="Home"
      onRefresh={() => {
        refetch();
        picks.refetch();
      }}
      refreshing={isRefetching}
      onNearEnd={() => setLimit((n) => (n < total ? n + step : n))}
      headerRight={
        <>
          <HeaderButton icon="paper-plane-outline" label="Send a pick to friends" onPress={() => router.push('/send')} />
          <HeaderButton icon={compact ? 'albums-outline' : 'list-outline'} label={compact ? 'Show big posts' : 'Show compact list'} onPress={() => setLayout(compact ? 'expanded' : 'compact')} />
        </>
      }
    >
      <Text accessibilityRole="header" style={{ ...display, fontSize: 38, lineHeight: 39, letterSpacing: -1.4, color: colors.text, marginTop: 4 }}>{`What are we doing ${dayWord()}?`}</Text>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
        {intents.map((m, i) => <Chip key={m.key} label={m.label} active={i === intent} onPress={() => setPicked(i)} />)}
      </ScrollView>

      {picks.isLoading ? <DeckSkeleton /> : <Deck groups={deck} onSave={onSave} onPass={onPass} />}

      <UpdateCard />
      <MatchBanner />
      <BirthdayBanner />
      {picks.data ? <GuessVibe picks={picks.data} meId={profile?.id} /> : null}
      <Throwback enabled={!isLoading} />

      {isLoading ? (
        <FeedSkeleton count={2} />
      ) : error ? (
        <EmptyState title="Could not load your feed" body="Check your connection." action={<RetryButton onPress={() => refetch()} />} />
      ) : !data?.length ? (
        <EmptyState
          title="No friends here yet"
          body="Add friends in Search, or post your first vibe check."
          action={
            <PressScale onPress={() => router.push('/check-in')} style={{ minHeight: 48, paddingHorizontal: 22, borderRadius: 24, justifyContent: 'center', backgroundColor: colors.accent, marginTop: 8 }}>
              <Text style={{ fontSize: 16, fontWeight: '700', color: colors.onAccent }}>Check in</Text>
            </PressScale>
          }
        />
      ) : (
        <>
          <Text accessibilityRole="header" style={{ ...display, fontSize: 26, letterSpacing: -0.6, color: colors.text, marginTop: 10 }}>From your friends</Text>
          <FriendsRow feed={data} meId={profile?.id} />
          <FilterBar rows={data} value={filters} onChange={setFilters} />
          {total === 0 ? (
            <EmptyState title="No matches" body="Clear a filter to see everything." />
          ) : compact ? (
            <View style={{ gap: 10 }}>
              {rows.slice(0, limit).map((c) => <CompactFeedCard key={c.id} checkIn={c} mine={c.user.id === profile?.id} />)}
            </View>
          ) : (
            <View style={{ gap: 14 }}>
              {groups.slice(0, limit).map((g) => <GroupedPost key={g.item.id} group={g} meId={profile?.id} />)}
            </View>
          )}
        </>
      )}
    </Screen>
  );
}
