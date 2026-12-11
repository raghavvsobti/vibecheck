import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { FilterBar } from './FilterSheet';
import { Poster } from './Poster';
import { RowsSkeleton } from './Skeleton';
import { EmptyState, PressScale, SectionLabel } from './ui';
import { useFriendsPicks } from '@/hooks/data';
import { applyFilters, EMPTY_FILTERS, type Filters } from '@/lib/filters';
import { categoryLabel, type Category, type CheckIn, type Item } from '@/lib/types';
import { useTheme, verdictLabel } from '@/theme';

const BASE: Filters = { ...EMPTY_FILTERS, sort: 'friends' };

type Row = { item: Item; picks: CheckIn[] };

/** Search inside what friends checked in: by category, genre, friend, verdict, year, platform and title. */
export function FriendsPicks({ q, scope }: { q: string; scope?: Category[] }) {
  const { colors } = useTheme();
  const { data, isLoading, error } = useFriendsPicks();
  const [filters, setFilters] = useState<Filters>(BASE);

  const inScope = useMemo(() => {
    const text = q.trim().toLowerCase();
    return (data ?? []).filter((c) => (!scope || scope.includes(c.item.category)) && (!text || c.item.title.toLowerCase().includes(text)));
  }, [data, scope, q]);

  const rows = useMemo(() => {
    const byItem = new Map<string, Row>();
    for (const c of applyFilters(inScope, filters)) {
      const r = byItem.get(c.item.id) ?? { item: c.item, picks: [] };
      if (!r.picks.some((p) => p.user.id === c.user.id)) r.picks.push(c);
      byItem.set(c.item.id, r);
    }
    return [...byItem.values()];
  }, [inScope, filters]);

  if (isLoading) return <RowsSkeleton count={5} />;
  if (error) return <EmptyState title="Could not load friends' picks" body="Check your connection and try again." />;
  if ((data ?? []).length === 0) return <EmptyState title="No friends' picks yet" body="When friends check in, you can search what they watched, read and visited." />;

  return (
    <View style={{ gap: 12 }}>
      <FilterBar rows={inScope} value={filters} onChange={setFilters} base={BASE} />

      <SectionLabel>{rows.length === 1 ? '1 pick' : `${rows.length} picks`}</SectionLabel>
      {rows.length === 0 ? (
        <EmptyState title="No matches" body="Clear a filter to see more." />
      ) : (
        <View style={{ backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden' }}>
          {rows.map((r, i) => (
            <PressScale
              key={r.item.id}
              haptic={false}
              onPress={() => router.push(`/item/${r.item.id}`)}
              accessibilityRole="button"
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingHorizontal: 16, borderTopWidth: i ? 0.5 : 0, borderTopColor: colors.sep }}
            >
              <Poster item={r.item} width={44} height={62} radius={6} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text numberOfLines={2} style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{r.item.title}</Text>
                <Text numberOfLines={1} style={{ fontSize: 13, color: colors.muted }}>{[categoryLabel[r.item.category], ...(r.item.genres ?? []).slice(0, 3)].join(' · ')}</Text>
                <Text numberOfLines={2} style={{ fontSize: 13, fontWeight: '600', color: colors.text2 }}>
                  {r.picks.map((p) => `${p.user.displayName.split(' ')[0]} · ${verdictLabel[p.verdict]}`).join(', ')}
                </Text>
              </View>
            </PressScale>
          ))}
        </View>
      )}
    </View>
  );
}
