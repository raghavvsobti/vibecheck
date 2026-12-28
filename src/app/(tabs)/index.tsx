import { router } from 'expo-router';
import { Fragment, useMemo, useState } from 'react';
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
import { TuneCard, useTuneCard } from '@/components/home/TuneCard';
import { NowStrip } from '@/components/NowStrip';
import { NudgeCard } from '@/components/Nudges';
import { UpdateCard } from '@/components/UpdateCard';
import { Screen } from '@/components/Screen';
import { DeckSkeleton, FeedSkeleton } from '@/components/Skeleton';
import { Text } from '@/components/Text';
import { Chip, EmptyState, PressScale, RetryButton } from '@/components/ui';
import { useFeed, useFriendBirthdays, useFriendsPicks, useRecommendations, useToggleSave } from '@/hooks/data';
import { useRefresh } from '@/hooks/refresh';
import { applyFilters, EMPTY_FILTERS, type Filters } from '@/lib/filters';
import { dayWord, defaultIntent, groupByItem, intents, type Group } from '@/lib/home';
import { upcoming } from '@/lib/birthdays';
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
  const pull = useRefresh('feed', 'picks', 'birthdays', 'matches', 'saved', 'my-items', 'my-taste', 'suggest', 'trending', 'history');
  const { data, isLoading, refetch, error } = useFeed();
  const picks = useFriendsPicks();
  const toggle = useToggleSave();
  const [, pass] = usePassed();
  const [layout] = useFeedLayout();
  const birthdayToday = upcoming(useFriendBirthdays().data ?? [], 0).length > 0;
  const compact = layout === 'compact';
  // Until you pick a mood yourself, home opens on the one that fits the hour.
  const [picked, setPicked] = useState<number | null>(null);
  const [gone, setGone] = useState<string[]>([]);
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const { show: tune, dismiss: dismissTune } = useTuneCard();
  const step = compact ? 14 : 5;
  const [limit, setLimit] = useState(step);

  const [auto] = useState(defaultIntent);
  const intent = picked ?? auto;
  const recs = useRecommendations(intents[intent].categories, { without: gone, limit: 25 });
  const deck = useMemo<Group[]>(() => recs.data.map((r) => ({ item: r.item, entries: r.entries, latest: '', score: r.score, reason: r.reason })), [recs.data]);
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

  // The game and the throwback sit between posts. A short feed gets them after its last post.
  const extra = (i: number, gameAt: number, backAt: number, count: number) => (
    <>
      {i === Math.min(gameAt, count - 1) && picks.data ? <GuessVibe picks={picks.data} meId={profile?.id} /> : null}
      {i === Math.min(backAt, count - 1) ? <Throwback enabled={!isLoading} /> : null}
    </>
  );

  return (
    <Screen
      title="Home"
      {...pull}
      onNearEnd={() => setLimit((n) => (n < total ? n + step : n))}
      headerRight={
        <HeaderButton icon="paper-plane-outline" label="Send a pick to friends" onPress={() => router.push('/send')} />
      }
    >
      <Text accessibilityRole="header" style={{ ...display, fontSize: 38, lineHeight: 39, letterSpacing: -1.4, color: colors.text, marginTop: 4 }}>{`What are we doing ${dayWord()}?`}</Text>

      <NowStrip />

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
        {intents.map((m, i) => <Chip key={m.key} label={m.label} active={i === intent} onPress={() => setPicked(i)} />)}
      </ScrollView>

      {recs.isLoading ? (
        <DeckSkeleton />
      ) : deck.length ? (
        <Deck groups={deck} onSave={onSave} onPass={onPass} />
      ) : (
        <View style={{ backgroundColor: colors.card, borderRadius: 28 }}>
          <EmptyState title="That's the whole stack" body={intents[intent].key === 'eat' ? 'Set your city in Search, under Food, to see restaurants near you.' : 'Try another mood, or tell us more about your taste.'} action={<PressScale onPress={() => router.push('/taste')} accessibilityRole="button" style={{ minHeight: 46, paddingHorizontal: 22, borderRadius: 23, justifyContent: 'center', backgroundColor: colors.accent, marginTop: 8 }}><Text style={{ fontSize: 16, fontWeight: '700', color: colors.onAccent }}>Tune my picks</Text></PressScale>} />
        </View>
      )}

      <UpdateCard />
      <NudgeCard />
      {/* One banner at a time, so friends' posts stay within a flick. A birthday only lasts a day, so it goes first. */}
      {birthdayToday ? <BirthdayBanner /> : tune ? <TuneCard onClose={dismissTune} /> : <MatchBanner />}

      {isLoading ? (
        <FeedSkeleton count={2} />
      ) : error ? (
        <EmptyState title="Could not load your feed" body="Check your connection." action={<RetryButton onPress={() => refetch()} />} />
      ) : !data?.length ? (
        <EmptyState
          title="Better with friends"
          body="Send your link. A friend who taps it lands on your list."
          action={
            <PressScale onPress={() => router.push('/invite')} accessibilityRole="button" style={{ minHeight: 48, paddingHorizontal: 22, borderRadius: 24, justifyContent: 'center', backgroundColor: colors.accent, marginTop: 8 }}>
              <Text style={{ fontSize: 16, fontWeight: '700', color: colors.onAccent }}>Invite a friend</Text>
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
              {rows.slice(0, limit).map((c, i) => (
                <Fragment key={c.id}>
                  <CompactFeedCard checkIn={c} mine={c.user.id === profile?.id} />
                  {extra(i, 4, 9, rows.length)}
                </Fragment>
              ))}
            </View>
          ) : (
            <View style={{ gap: 14 }}>
              {groups.slice(0, limit).map((g, i) => (
                <Fragment key={g.item.id}>
                  <GroupedPost group={g} meId={profile?.id} />
                  {extra(i, 1, 3, groups.length)}
                </Fragment>
              ))}
            </View>
          )}
        </>
      )}
    </Screen>
  );
}
