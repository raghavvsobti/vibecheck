import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, Text, View, type ScrollViewInstance } from 'react-native';
import { AppMark } from '@/components/AppMark';
import { BirthdayBanner } from '@/components/Birthdays';
import { CompactFeedCard } from '@/components/CompactFeedCard';
import { FeedCard } from '@/components/FeedCard';
import { FilterBar } from '@/components/FilterSheet';
import { applyFilters, EMPTY_FILTERS, type Filters } from '@/lib/filters';
import { Screen } from '@/components/Screen';
import { Avatar, Chip, EmptyState, LargeTitle, PressScale } from '@/components/ui';
import { useFeed } from '@/hooks/data';
import { FeedSkeleton } from '@/components/Skeleton';
import { SwipePager } from '@/components/SwipePager';
import { avatarColor, initials } from '@/lib/format';
import type { Category } from '@/lib/types';
import { useAuth } from '@/state/auth';
import { useFeedLayout } from '@/state/prefs';
import { useTheme } from '@/theme';

const FILTERS: [string, Category[] | null][] = [
  ['All', null],
  ['Movies', ['movie']],
  ['TV', ['tv']],
  ['Books', ['book']],
  ['Places', ['place', 'experience']],
  ['Games', ['game']],
];

export default function Feed() {
  const { colors } = useTheme();
  const { profile } = useAuth();
  const { data, isLoading, isRefetching, refetch, error } = useFeed();
  const [filter, setFilter] = useState(0);
  const [layout, setLayout] = useFeedLayout();
  const compact = layout === 'compact';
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
    <Screen onRefresh={refetch} refreshing={isRefetching}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingLeft: 4 }}>
          <AppMark />
          <LargeTitle style={{ paddingHorizontal: 0 }}>Feed</LargeTitle>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <PressScale
            onPress={() => setLayout(compact ? 'expanded' : 'compact')}
            accessibilityRole="button"
            accessibilityLabel={compact ? 'Show big cards' : 'Show compact list'}
            style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' }}
          >
            <Ionicons name={compact ? 'albums-outline' : 'list-outline'} size={20} color={colors.text} />
          </PressScale>
          <PressScale onPress={() => router.push('/settings')} accessibilityLabel="Settings" style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="settings-outline" size={20} color={colors.text} />
          </PressScale>
          <Link href="/friend/me" asChild>
            <PressScale accessibilityLabel="Your profile">
              <Avatar initials={initials(profile?.displayName ?? '?')} color={avatarColor(profile?.id ?? 'me')} uri={profile?.avatarUrl} size={40} />
            </PressScale>
          </Link>
        </View>
      </View>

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
              return (
                <View style={{ gap: compact ? 10 : 16, paddingHorizontal: 16, minHeight: 480 }}>
                  {shown.length === 0 && filtered ? (
                    <EmptyState title="No matches" body="Clear a filter to see everything." />
                  ) : shown.length === 0 ? (
                    <EmptyState
                      title={data?.length ? 'Nothing here yet' : 'Your feed is empty'}
                      body={data?.length ? 'No check-ins in this category. Swipe for others.' : 'Add friends in Search, or post your first check-in.'}
                      action={
                        <PressScale onPress={() => router.push('/check-in')} style={{ minHeight: 44, paddingHorizontal: 20, borderRadius: 12, justifyContent: 'center', backgroundColor: colors.accent, marginTop: 8 }}>
                          <Text style={{ fontSize: 16, fontWeight: '600', color: colors.onAccent }}>Check in</Text>
                        </PressScale>
                      }
                    />
                  ) : (
                    shown.map((c) =>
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
