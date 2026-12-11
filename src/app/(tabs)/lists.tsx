import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { Poster } from '@/components/Poster';
import { RowsSkeleton } from '@/components/Skeleton';
import { FriendVerdicts, picksByItem } from '@/components/FriendVerdicts';
import { Screen } from '@/components/Screen';
import { SwipePager } from '@/components/SwipePager';
import { Chip, EmptyState, PressScale, SectionLabel, usePop } from '@/components/ui';
import { useFriendsPicks, useLists, useMediaSearch, useSavedIds, useSetDone, useToggleSave } from '@/hooks/data';
import { categoryLabel, type Category, type ListEntry, type ListKind } from '@/lib/types';
import { useTheme } from '@/theme';

/** Tabs on Lists. Places, Food, Activities and Adventure all live in the Visit list, split by category here. */
const TABS: { label: string; kind: ListKind; cats: Category[]; hint: string }[] = [
  { label: 'Watch', kind: 'watch', cats: ['movie', 'tv'], hint: 'Add a movie or show' },
  { label: 'Read', kind: 'read', cats: ['book'], hint: 'Add a book' },
  { label: 'Play', kind: 'play', cats: ['game'], hint: 'Add a game' },
  { label: 'Places', kind: 'visit', cats: ['place', 'country'], hint: 'Add a place or country' },
  { label: 'Food', kind: 'visit', cats: ['food'], hint: 'Add a restaurant or cafe' },
  { label: 'Activities', kind: 'visit', cats: ['experience'], hint: 'Add an activity, like an escape room' },
  { label: 'Adventure', kind: 'visit', cats: ['adventure'], hint: 'Add an adventure, like skydiving' },
];

export default function Lists() {
  const { colors } = useTheme();
  const [tab, setTab] = useState(0);
  const [q, setQ] = useState('');
  const t = TABS[tab];
  const { isRefetching, refetch } = useLists(t.kind);
  const searching = q.trim().length >= 2;

  return (
    <Screen title="Lists" onRefresh={refetch} refreshing={isRefetching}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {TABS.map((x, i) => <Chip key={x.label} label={x.label} active={i === tab} onPress={() => setTab(i)} />)}
      </ScrollView>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.fill, borderRadius: 12, paddingHorizontal: 12, height: 44 }}>
        <Ionicons name="add-circle-outline" size={19} color={colors.muted} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder={t.hint}
          placeholderTextColor={colors.muted}
          accessibilityLabel={t.hint}
          autoCorrect={false}
          returnKeyType="search"
          selectionColor={colors.accent}
          style={{ flex: 1, fontSize: 17, color: colors.text }}
        />
        {q ? (
          <PressScale onPress={() => setQ('')} accessibilityRole="button" accessibilityLabel="Clear search" style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="close-circle" size={18} color={colors.muted} />
          </PressScale>
        ) : null}
      </View>
      {searching ? (
        <AddResults q={q} cats={t.cats} />
      ) : (
        <View style={{ marginHorizontal: -16 }}>
          <SwipePager
            count={TABS.length}
            index={tab}
            onIndexChange={setTab}
            placeholder={<View style={{ paddingHorizontal: 16 }}><RowsSkeleton count={5} /></View>}
            renderPage={(i) => <ListPage kind={TABS[i].kind} cats={TABS[i].cats} />}
          />
        </View>
      )}
    </Screen>
  );
}

/** One list (Watch, Read, Play or Visit). Swipe sideways for the next. */
function ListPage({ kind, cats }: { kind: ListKind; cats: Category[] }) {
  const { colors } = useTheme();
  const { data, isLoading } = useLists(kind);
  const rows = (data ?? []).filter((r) => cats.includes(r.item.category));
  return (
    <View style={{ paddingHorizontal: 16, minHeight: 420 }}>
      {isLoading ? (
        <RowsSkeleton count={5} />
      ) : rows.length === 0 ? (
        <EmptyState title="Nothing saved yet" body="Search above to add something, or tap Add to list on a friend's pick." />
      ) : (
        <>
          <SectionLabel>{`${rows.length} saved`}</SectionLabel>
          <Animated.View layout={LinearTransition} style={{ backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden' }}>
            {rows.map((r) => <ListRow key={r.item.id} entry={r} />)}
          </Animated.View>
          <Text style={{ fontSize: 13, color: colors.muted, paddingHorizontal: 16, paddingTop: 8 }}>Tick an item when you finish it.</Text>
        </>
      )}
    </View>
  );
}

function ListRow({ entry }: { entry: ListEntry }) {
  const { colors } = useTheme();
  const setDone = useSetDone();
  const { item } = entry;
  const on = !!entry.doneAt;
  const pop = usePop(on);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingHorizontal: 16, borderBottomWidth: 0.5, borderBottomColor: colors.sep, opacity: on ? 0.5 : 1 }}>
      <PressScale
        onPress={() => {
          setDone.mutate({ id: item.id, done: !on });
          // Ticking it off means you did it, so go straight to the verdict.
          if (!on) router.push({ pathname: '/check-in', params: { itemId: item.id } });
        }}
        accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`Mark ${item.title} done`} style={{ width: 44, height: 44, marginLeft: -10, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={[{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: on ? colors.accent : colors.muted, backgroundColor: on ? colors.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }, pop]}>
          {on && <Ionicons name="checkmark" size={14} color={colors.onAccent} />}
        </Animated.View>
      </PressScale>
      <Poster item={item} width={40} height={54} radius={6} />
      <Link href={`/item/${item.id}`} asChild>
        <PressScale haptic={false} style={{ flex: 1 }}>
          <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{item.title}</Text>
          {item.subtitle ? <Text numberOfLines={1} style={{ fontSize: 13, color: colors.muted, marginTop: 2 }}>{item.subtitle}</Text> : null}
          {entry.recommendedBy ? <Text style={{ fontSize: 13, color: colors.link, marginTop: 3 }}>{`${entry.recommendedBy.displayName.split(' ')[0]} recommended`}</Text> : null}
        </PressScale>
      </Link>
    </View>
  );
}

/** Search results with a one-tap Add button. Adding puts the title on the matching list. */
function AddResults({ q, cats }: { q: string; cats: Category[] }) {
  const { colors } = useTheme();
  const media = useMediaSearch(q, cats);
  const { data: saved } = useSavedIds();
  const toggle = useToggleSave();
  const byItem = picksByItem(useFriendsPicks().data);
  const rows = media.data ?? [];
  if (media.isFetching && rows.length === 0) return <RowsSkeleton count={5} />;
  if (rows.length === 0) return <EmptyState title={`No results for "${q.trim()}"`} body="Check the spelling or try another title." />;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <SectionLabel>Results</SectionLabel>
        {media.isFetching ? <ActivityIndicator size="small" color={colors.muted} style={{ marginBottom: 8 }} /> : null}
      </View>
      <View style={{ backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden' }}>
        {rows.map((it, i) => {
          const on = !!saved?.[it.id];
          return (
            <View key={it.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingHorizontal: 16, borderTopWidth: i ? 0.5 : 0, borderTopColor: colors.sep }}>
              <Poster item={it} width={40} height={56} radius={6} />
              <Link href={`/item/${it.id}`} asChild>
                <PressScale haptic={false} style={{ flex: 1 }}>
                  <Text numberOfLines={2} style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{it.title}</Text>
                  <Text numberOfLines={1} style={{ fontSize: 13, color: colors.muted }}>{[categoryLabel[it.category], it.subtitle, ...(it.genres ?? []).slice(0, 2)].filter(Boolean).join(' · ')}</Text>
                  <FriendVerdicts picks={byItem.get(it.id)} />
                </PressScale>
              </Link>
              <PressScale
                onPress={() => toggle.mutate({ item: it, saved: on })}
                accessibilityRole="button"
                accessibilityLabel={on ? `Remove ${it.title} from list` : `Add ${it.title} to list`}
                style={{ minHeight: 34, paddingHorizontal: 14, borderRadius: 17, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: on ? colors.fill : colors.text }}
              >
                <Ionicons name={on ? 'checkmark' : 'add'} size={16} color={on ? colors.text : colors.bg} />
                <Text style={{ fontSize: 14, fontWeight: '700', color: on ? colors.text : colors.bg }}>{on ? 'Added' : 'Add'}</Text>
              </PressScale>
            </View>
          );
        })}
      </View>
    </View>
  );
}
