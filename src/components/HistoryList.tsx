import { ReportButton } from '@/components/ReportButton';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { FilterBar } from './FilterSheet';
import { HistoryStats } from './HistoryStats';
import { Poster } from './Poster';
import { RowsSkeleton } from './Skeleton';
import { PressScale, VerdictPill } from './ui';
import { useHistory } from '@/hooks/data';
import { applyFilters, EMPTY_FILTERS, type Filters } from '@/lib/filters';
import { repo } from '@/lib/repo';
import { doneAt, howLabel, withLabel, type Category, type CheckIn } from '@/lib/types';
import { display, useTheme } from '@/theme';

const TITLE: Record<string, string> = { movie: 'Movies watched', tv: 'Shows watched', book: 'Books read', place: 'Places visited', game: 'Games played', food: 'Places eaten at', experience: 'Activities done', country: 'Countries visited', adventure: 'Adventures done' };
const NONE: Record<string, string> = { movie: 'movies', tv: 'shows', book: 'books', place: 'places', game: 'games', food: 'restaurants', experience: 'activities', country: 'countries', adventure: 'adventures' };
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
  const [filters, setFilters] = useState<Filters>(EMPTY_FILTERS);
  const all = data ?? [];
  const rows = applyFilters(all, filters);
  // Month headers only make sense in date order.
  const byDate = filters.sort === 'newest' || filters.sort === 'oldest';

  const groups: { month: string; items: CheckIn[] }[] = [];
  for (const c of rows.slice(0, shown)) {
    const m = byDate ? monthOf(doneAt(c)) : '';
    const last = groups[groups.length - 1];
    if (last && last.month === m) last.items.push(c);
    else groups.push({ month: m, items: [c] });
  }

  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: 4 }}>
        <Text style={{ ...display, fontSize: 22, color: colors.text }}>{TITLE[category]}</Text>
        {rows.length ? <Text style={{ fontSize: 15, fontWeight: '600', color: colors.muted }}>{rows.length}</Text> : null}
      </View>

      {!isLoading ? <HistoryStats rows={all} category={category} /> : null}

      {all.length > 1 ? <FilterBar rows={all} value={filters} onChange={setFilters} people={false} /> : null}

      {isLoading ? (
        <RowsSkeleton count={4} />
      ) : rows.length === 0 && all.length > 0 ? (
        <View style={{ backgroundColor: colors.card, borderRadius: 16, padding: 20, alignItems: 'center' }}>
          <Text style={{ fontSize: 15, color: colors.muted, textAlign: 'center' }}>No matches. Clear a filter to see more.</Text>
        </View>
      ) : rows.length === 0 ? (
        <View style={{ backgroundColor: colors.card, borderRadius: 16, padding: 20, alignItems: 'center' }}>
          <Text style={{ fontSize: 15, color: colors.muted, textAlign: 'center' }}>
            {isSelf ? `No ${NONE[category]} yet. Check one in and it shows up here.` : `No ${NONE[category]} yet.`}
          </Text>
        </View>
      ) : (
        groups.map((g) => (
          <View key={g.month || 'all'} style={{ gap: 6 }}>
            {g.month ? <Text style={{ fontSize: 13, fontWeight: '600', color: colors.muted, paddingHorizontal: 4, marginTop: 6 }}>{g.month.toUpperCase()}</Text> : null}
            <View style={{ backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden' }}>
              {g.items.map((c, i) => (
                <PressScale
                  key={c.id}
                  haptic={false}
                  onPress={() => router.push(`/item/${c.item.id}`)}
                  accessibilityRole="button"
                  accessibilityLabel={`${c.item.title}, ${dayOf(doneAt(c))}`}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingHorizontal: 16, borderTopWidth: i ? 0.5 : 0, borderTopColor: colors.sep }}
                >
                  <Poster item={c.item} width={40} height={56} radius={6} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{c.item.title}</Text>
                    <Text numberOfLines={1} style={{ fontSize: 13, color: colors.muted }}>{[dayOf(doneAt(c)), c.item.subtitle].filter(Boolean).join(' · ')}</Text>
                    {howLabel(c) ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <Ionicons name={c.inTheatre ? 'film-outline' : c.bookFormat ? 'book-outline' : 'tv-outline'} size={12} color={colors.text2} />
                        <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: colors.text2 }}>{howLabel(c)}</Text>
                      </View>
                    ) : null}
                    {withLabel(c) ? <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: colors.text2 }}>{withLabel(c)}</Text> : null}
                    {isSelf && c.inFeed === false ? <Text style={{ fontSize: 12, color: colors.muted }}>Not in Feed</Text> : null}
                    {c.note ? <Text numberOfLines={2} style={{ fontSize: 13, lineHeight: 18, color: colors.text2 }}>{c.note}</Text> : null}
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: 6 }}>
                    <VerdictPill verdict={c.verdict} />
                    {!isSelf ? <ReportButton kind="checkin" id={c.id} owner={c.user.id} compact /> : null}
                    {isSelf ? (
                      <PressScale
                        onPress={() => router.push({ pathname: '/check-in', params: { editId: c.id } })}
                        accessibilityRole="button"
                        accessibilityLabel={`Edit your check-in for ${c.item.title}`}
                        style={{ minHeight: 30, paddingHorizontal: 10, borderRadius: 15, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.fill }}
                      >
                        <Ionicons name="create-outline" size={14} color={colors.text} />
                        <Text style={{ fontSize: 12, fontWeight: '600', color: colors.text }}>Edit</Text>
                      </PressScale>
                    ) : null}
                    {isSelf && c.filePath ? <FileButton path={c.filePath} title={c.item.title} /> : null}
                  </View>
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

/** Your own uploaded book file: opens the share sheet to read it, save it or send it. Only the owner sees this. */
function FileButton({ path, title }: { path: string; title: string }) {
  const { colors } = useTheme();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const ext = path.toLowerCase().endsWith('.epub') ? '.epub' : '.pdf';
  const open = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await repo.shareMyFile(path, `${title.replace(/[^A-Za-z0-9 ._-]+/g, '').trim() || 'book'}${ext}`);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <PressScale onPress={open} disabled={busy} accessibilityRole="button" accessibilityLabel={`Open your file for ${title}`} style={{ minHeight: 30, paddingHorizontal: 10, borderRadius: 15, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.fill }}>
      <Ionicons name={failed ? 'alert-circle-outline' : 'document-attach-outline'} size={14} color={failed ? colors.accent : colors.text} />
      <Text style={{ fontSize: 12, fontWeight: '600', color: failed ? colors.accent : colors.text }}>{busy ? 'Opening' : failed ? 'Try again' : 'File'}</Text>
    </PressScale>
  );
}
