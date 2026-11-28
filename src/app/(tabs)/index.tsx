import { Link, router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, Text, View } from 'react-native';
import { FeedCard } from '@/components/FeedCard';
import { Screen } from '@/components/Screen';
import { Avatar, Chip, EmptyState, LargeTitle, PressScale, Rise } from '@/components/ui';
import { useFeed } from '@/hooks/data';
import { avatarColor, initials } from '@/lib/format';
import type { Category } from '@/lib/types';
import { useAuth } from '@/state/auth';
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
  const cats = FILTERS[filter][1];
  const shown = (data ?? []).filter((c) => !cats || cats.includes(c.item.category));
  const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }).toUpperCase();

  return (
    <Screen onRefresh={refetch} refreshing={isRefetching}>
      <Rise style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
        <View>
          <Text style={{ fontSize: 13, fontWeight: '600', color: colors.muted, paddingHorizontal: 4 }}>{today}</Text>
          <LargeTitle>Feed</LargeTitle>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          <PressScale onPress={() => router.push('/settings')} accessibilityLabel="Settings" style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 18, color: colors.text }}>⚙︎</Text>
          </PressScale>
          <Link href="/friend/me" asChild>
            <PressScale accessibilityLabel="Your profile">
              <Avatar initials={initials(profile?.displayName ?? '?')} color={avatarColor(profile?.id ?? 'me')} size={40} />
            </PressScale>
          </Link>
        </View>
      </Rise>

      <Rise index={1}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {FILTERS.map(([label], i) => (
            <Chip key={label} label={label} active={i === filter} onPress={() => setFilter(i)} />
          ))}
        </ScrollView>
      </Rise>

      {isLoading ? (
        <ActivityIndicator color={colors.muted} style={{ marginTop: 40 }} />
      ) : error ? (
        <EmptyState title="Could not load your feed" body="Pull down to try again." />
      ) : shown.length === 0 ? (
        <EmptyState
          title={data?.length ? 'Nothing here yet' : 'Your feed is empty'}
          body={data?.length ? 'No check-ins in this category.' : 'Add friends in Search, or post your first check-in.'}
          action={
            <PressScale onPress={() => router.push('/check-in')} style={{ minHeight: 44, paddingHorizontal: 20, borderRadius: 12, justifyContent: 'center', backgroundColor: colors.accent, marginTop: 8 }}>
              <Text style={{ fontSize: 16, fontWeight: '600', color: colors.onAccent }}>Check in</Text>
            </PressScale>
          }
        />
      ) : (
        shown.map((c, i) => (
          <Rise key={c.id} index={Math.min(i, 5) + 2}>
            <FeedCard checkIn={c} mine={c.user.id === profile?.id} />
          </Rise>
        ))
      )}
    </Screen>
  );
}
