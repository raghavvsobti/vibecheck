import Ionicons from '@expo/vector-icons/Ionicons';
import { useMemo, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { Poster } from './Poster';
import { RowsSkeleton } from './Skeleton';
import { EmptyState, PressScale, Segmented } from './ui';
import { useHistory, useLists, useMediaSearch } from '@/hooks/data';
import { categoryLabel, type Category, type Item } from '@/lib/types';
import { useTheme, verdictLabel } from '@/theme';

export type Source = { label: string; kind: 'history' | 'list'; cats: Category[]; list?: 'watch' | 'read' | 'visit' | 'play' };

const SOURCES: Source[] = [
  { label: 'Watched', kind: 'history', cats: ['movie', 'tv'] },
  { label: 'Read', kind: 'history', cats: ['book'] },
  { label: 'Watch list', kind: 'list', cats: ['movie', 'tv'], list: 'watch' },
  { label: 'Read list', kind: 'list', cats: ['book'], list: 'read' },
];

type Row = { item: Item; sub?: string; color?: string };

/** Pick a title: what you watched and read first, your lists next, or search anything. */
export function TitlePicker({ onPick, sources = SOURCES, searchCats }: { onPick: (item: Item) => void; sources?: Source[]; searchCats?: Category[] }) {
  const { colors } = useTheme();
  const [tab, setTab] = useState(0);
  // Until you pick a tab yourself, skip past empty ones so the sheet opens on something useful.
  const [touched, setTouched] = useState(false);
  const [q, setQ] = useState('');
  const src = sources[tab];
  const searching = q.trim().length >= 2;

  const h1 = useHistory('me', src.cats[0], src.kind === 'history');
  const h2 = useHistory('me', src.cats[1] ?? src.cats[0], src.kind === 'history' && src.cats.length > 1);
  const list = useLists(src.list ?? 'watch');
  const search = useMediaSearch(searching ? q : '', searchCats);

  const rows: Row[] = useMemo(() => {
    if (src.kind === 'list') return (list.data ?? []).filter((e) => src.cats.includes(e.item.category)).map((e) => ({ item: e.item, sub: e.recommendedBy ? `From ${e.recommendedBy.displayName.split(' ')[0]}` : undefined }));
    const all = [...(h1.data ?? []), ...(src.cats.length > 1 ? (h2.data ?? []) : [])].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const seen = new Set<string>();
    return all
      .filter((c) => (seen.has(c.item.id) ? false : (seen.add(c.item.id), true)))
      .map((c) => ({ item: c.item, sub: `You: ${verdictLabel[c.verdict]}`, color: colors.verdictFg[c.verdict] }));
  }, [src, list.data, h1.data, h2.data, colors.verdictFg]);

  const loading = src.kind === 'list' ? list.isLoading : h1.isLoading || (src.cats.length > 1 && h2.isLoading);
  if (!touched && !loading && rows.length === 0 && tab < sources.length - 1) setTab(tab + 1);
  const shown: Row[] = searching ? (search.data ?? []).map((item) => ({ item })) : rows;

  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.fill, borderRadius: 12, paddingHorizontal: 12, height: 44 }}>
        <Ionicons name="search" size={17} color={colors.muted} />
        <TextInput value={q} onChangeText={setQ} placeholder="Or search any title" placeholderTextColor={colors.muted} accessibilityLabel="Search any title" autoCorrect={false} style={{ flex: 1, fontSize: 17, color: colors.text }} />
        {search.isFetching && searching ? <ActivityIndicator size="small" color={colors.muted} /> : null}
        {q ? (
          <PressScale onPress={() => setQ('')} accessibilityRole="button" accessibilityLabel="Clear search" style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="close-circle" size={18} color={colors.muted} />
          </PressScale>
        ) : null}
      </View>
      {!searching ? <Segmented options={sources.map((s) => s.label)} value={tab} onChange={(i) => { setTouched(true); setTab(i); }} /> : null}

      {loading && !searching ? (
        <RowsSkeleton count={5} />
      ) : shown.length === 0 ? (
        <EmptyState title={searching ? 'No matches' : `Nothing in ${src.label} yet`} body={searching ? 'Try another spelling.' : 'Search above to pick any title.'} />
      ) : (
        <View style={{ backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden' }}>
          {shown.slice(0, 40).map((r, i) => (
            <PressScale key={r.item.id} haptic={false} onPress={() => onPick(r.item)} accessibilityRole="button" accessibilityLabel={`Pick ${r.item.title}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingHorizontal: 14, borderTopWidth: i ? 0.5 : 0, borderTopColor: colors.sep }}>
              <Poster item={r.item} width={40} height={56} radius={6} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{r.item.title}</Text>
                <Text numberOfLines={1} style={{ fontSize: 13, color: colors.muted }}>{[categoryLabel[r.item.category], r.item.subtitle].filter(Boolean).join(' · ')}</Text>
                {r.sub ? <Text style={{ fontSize: 13, fontWeight: '600', color: r.color ?? colors.text2 }}>{r.sub}</Text> : null}
              </View>
              <Ionicons name="chevron-forward" size={18} color={colors.muted} />
            </PressScale>
          ))}
        </View>
      )}
    </View>
  );
}
