import { router } from 'expo-router';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { Poster } from './Poster';
import { RowsSkeleton } from './Skeleton';
import { PressScale, VerdictPill } from './ui';
import { useHistory } from '@/hooks/data';
import type { Category, CheckIn } from '@/lib/types';
import { useTheme } from '@/theme';

const TITLE: Record<string, string> = { movie: 'Movies watched', tv: 'Shows watched', book: 'Books read', place: 'Places visited', game: 'Games played' };
const NONE: Record<string, string> = { movie: 'movies', tv: 'shows', book: 'books', place: 'places', game: 'games' };
const PAGE = 20;

function monthOf(iso: string) {
  const d = new Date(iso);
  return d.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
}
const dayOf = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

/** Everything someone checked in for one category, newest first, grouped by month. */
export function HistoryList({ userId, category, isSelf }: { userId: string; category: Category; isSelf: boolean }) {
  const { colors } = useTheme();
  const { data, isLoading } = useHistory(userId, category);
  const [shown, setShown] = useState(PAGE);
  const rows = data ?? [];

  const groups: { month: string; items: CheckIn[] }[] = [];
  for (const c of rows.slice(0, shown)) {
    const m = monthOf(c.createdAt);
    const last = groups[groups.length - 1];
    if (last && last.month === m) last.items.push(c);
    else groups.push({ month: m, items: [c] });
  }

  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: 4 }}>
        <Text style={{ fontSize: 22, fontWeight: '800', color: colors.text }}>{TITLE[category]}</Text>
        {rows.length ? <Text style={{ fontSize: 15, fontWeight: '600', color: colors.muted }}>{rows.length}</Text> : null}
      </View>

      {isLoading ? (
        <RowsSkeleton count={4} />
      ) : rows.length === 0 ? (
        <View style={{ backgroundColor: colors.card, borderRadius: 16, padding: 20, alignItems: 'center' }}>
          <Text style={{ fontSize: 15, color: colors.muted, textAlign: 'center' }}>
            {isSelf ? `No ${NONE[category]} yet. Check one in and it shows up here.` : `No ${NONE[category]} yet.`}
          </Text>
        </View>
      ) : (
        groups.map((g) => (
          <View key={g.month} style={{ gap: 6 }}>
            <Text style={{ fontSize: 13, fontWeight: '600', color: colors.muted, paddingHorizontal: 4, marginTop: 6 }}>{g.month.toUpperCase()}</Text>
            <View style={{ backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden' }}>
              {g.items.map((c, i) => (
                <PressScale
                  key={c.id}
                  haptic={false}
                  onPress={() => router.push(`/item/${c.item.id}`)}
                  accessibilityRole="button"
                  accessibilityLabel={`${c.item.title}, ${dayOf(c.createdAt)}`}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingHorizontal: 16, borderTopWidth: i ? 0.5 : 0, borderTopColor: colors.sep }}
                >
                  <Poster item={c.item} width={40} height={56} radius={6} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{c.item.title}</Text>
                    <Text numberOfLines={1} style={{ fontSize: 13, color: colors.muted }}>{[dayOf(c.createdAt), c.item.subtitle].filter(Boolean).join(' · ')}</Text>
                    {c.note ? <Text numberOfLines={2} style={{ fontSize: 13, lineHeight: 18, color: colors.text2 }}>{c.note}</Text> : null}
                  </View>
                  <VerdictPill verdict={c.verdict} />
                </PressScale>
              ))}
            </View>
          </View>
        ))
      )}

      {rows.length > shown ? (
        <PressScale onPress={() => setShown((n) => n + PAGE)} accessibilityRole="button" style={{ minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill, marginTop: 4 }}>
          <Text style={{ fontSize: 15, fontWeight: '600', color: colors.text }}>{`Show more (${rows.length - shown})`}</Text>
        </PressScale>
      ) : null}
    </View>
  );
}
