import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, View, type ScrollViewInstance } from 'react-native';
import { Text } from '@/components/Text';
import { HeaderButton } from '@/components/AppHeader';
import { BirthdayBanner } from '@/components/Birthdays';
import { CompactFeedCard } from '@/components/CompactFeedCard';
import { FeedCard } from '@/components/FeedCard';
import { FilterBar } from '@/components/FilterSheet';
import { applyFilters, EMPTY_FILTERS, type Filters } from '@/lib/filters';
import { Screen } from '@/components/Screen';
import { Chip, EmptyState, PressScale } from '@/components/ui';
import { useFeed } from '@/hooks/data';
import { FeedSkeleton } from '@/components/Skeleton';
import { SwipePager } from '@/components/SwipePager';
import type { Category } from '@/lib/types';
import { useAuth } from '@/state/auth';
import { useFeedLayout } from '@/state/prefs';
import { useTheme } from '@/theme';

const FILTERS: [string, Category[] | null][] = [
  ['All', null],
  ['Movies', ['movie']],
  ['TV', ['tv']],
  ['Books', ['book']],
  ['Places', ['place']],
  ['Countries', ['country']],
  ['Food', ['food']],
  ['Activities', ['experience']],
  ['Adventure', ['adventure']],
  ['Games', ['game']],
];

export default function Feed() {
  const { colors } = useTheme();
  const { profile } = useAuth();
  const { data, isLoading, isRefetching, refetch, error } = useFeed();
  const [filter, setFilter] = useState(0);
  const [layout, setLayout] = useFeedLayout();
  const compact = layout === 'compact';
  // Mount a few posts first and add more as you scroll, so a long feed never stalls the first frames.
  const step = compact ? 14 : 6;
  const [limit, setLimit] = useState(step);
  const total = useRef(0);
  const [filtersBy, setFiltersBy] = useState<Record<number, Filters>>({});
  const chipsRef = useRef<ScrollViewInstance>(null);
  const chipX = useRef<number[]>([]);
  // Keep the active chip in view when a swipe moves past the edge of the row.
  useEffect(() => {
    chipsRef.current?.scrollTo({ x: Math.max(0, (chipX.current[filter] ?? 0) - 40), animated: true });
  }, [filter]);
  const pageItems = (i: number) => {
    const cats = FILTERS[i][1];
    return (data ?? []).filter((c) => !cats || cats.includes(c.item.category));
  };

  return (
    <Screen
      title="Feed"
      onRefresh={refetch}
      onNearEnd={() => setLimit((n) => (n < total.current ? n + step : n))}
      refreshing={isRefetching}
      headerRight={
        <>
          <HeaderButton icon="paper-plane-outline" label="Send a pick to friends" onPress={() => router.push('/send')} />
          <HeaderButton icon={compact ? 'albums-outline' : 'list-outline'} label={compact ? 'Show big cards' : 'Show compact list'} onPress={() => setLayout(compact ? 'expanded' : 'compact')} />
        </>
      }
    >
      <View>
        <ScrollView ref={chipsRef} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {FILTERS.map(([label], i) => (
            <View key={label} onLayout={(e) => (chipX.current[i] = e.nativeEvent.layout.x)}>
              <Chip label={label} active={i === filter} onPress={() => setFilter(i)} />
            </View>
          ))}
        </ScrollView>
      </View>

      <BirthdayBanner />

      {/* Outside the swipe pager: a horizontal row inside it would steal the swipe and switch tabs. */}
      {!isLoading && !error ? (
        <FilterBar rows={pageItems(filter)} value={filtersBy[filter] ?? EMPTY_FILTERS} onChange={(v) => setFiltersBy((m) => ({ ...m, [filter]: v }))} />
      ) : null}

      {isLoading ? (
        <FeedSkeleton count={3} />
      ) : error ? (
        <EmptyState title="Could not load your feed" body="Pull down to try again." />
      ) : (
        <View style={{ marginHorizontal: -16 }}>
          <SwipePager
            count={FILTERS.length}
            index={filter}
            onIndexChange={setFilter}
            placeholder={
              <View style={{ paddingHorizontal: 16 }}>
                <FeedSkeleton />
              </View>
            }
            renderPage={(i) => {
              const f = filtersBy[i] ?? EMPTY_FILTERS;
              const all = pageItems(i);
              const shown = applyFilters(all, f);
              const filtered = shown.length < all.length;
              // Side pages only show a peek while you swipe. The page fills in once you land on it.
              const visible = shown.slice(0, i === filter ? Math.max(limit, step) : 2);
              if (i === filter) total.current = shown.length;
              return (
                <View style={{ gap: compact ? 10 : 36, paddingHorizontal: 16, minHeight: 480 }}>
                  {shown.length === 0 && filtered ? (
                    <EmptyState title="No matches" body="Clear a filter to see everything." />
                  ) : shown.length === 0 ? (
                    <EmptyState
                      title={data?.length ? 'Nothing here yet' : 'Your feed is empty'}
                      body={data?.length ? 'No check-ins in this category. Swipe for others.' : 'Add friends in Search, or post your first vibe check.'}
                      action={
                        <PressScale onPress={() => router.push('/check-in')} style={{ minHeight: 44, paddingHorizontal: 20, borderRadius: 12, justifyContent: 'center', backgroundColor: colors.accent, marginTop: 8 }}>
                          <Text style={{ fontSize: 16, fontWeight: '600', color: colors.onAccent }}>Check in</Text>
                        </PressScale>
                      }
                    />
                  ) : (
                    visible.map((c) =>
                      compact ? <CompactFeedCard key={c.id} checkIn={c} mine={c.user.id === profile?.id} /> : <FeedCard key={c.id} checkIn={c} mine={c.user.id === profile?.id} />,
                    )
                  )}
                </View>
              );
            }}
          />
        </View>
      )}
    </Screen>
  );
}
