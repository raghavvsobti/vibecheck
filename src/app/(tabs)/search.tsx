import { useMemo, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import { Link } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Screen } from '@/components/Screen';
import { Avatar, Chip, LargeTitle, MediaBlock, PressScale, Rise, SectionLabel } from '@/components/ui';
import { friends, items, type Category } from '@/data/mock';
import { useSaved } from '@/state/saved';
import { useTheme } from '@/theme';

const SCOPES: [string, Category[] | 'people' | null][] = [
  ['All', null],
  ['People', 'people'],
  ['Movies & TV', ['movie', 'tv']],
  ['Books', ['book']],
  ['Places', ['place', 'experience']],
  ['Games', ['game']],
];

export default function Search() {
  const { colors } = useTheme();
  const { saved, toggleSaved } = useSaved();
  const [q, setQ] = useState('Ram');
  const [scope, setScope] = useState(0);
  const [requested, setRequested] = useState(new Set<string>());
  const s = SCOPES[scope][1];
  const needle = q.trim().toLowerCase();

  // TODO: replace with search_everything() RPC plus TMDB, Google Books, IGDB and Places lookups.
  const people = useMemo(() => (s === null || s === 'people' ? friends.filter((f) => f.name.toLowerCase().includes(needle)) : []), [s, needle]);
  const found = useMemo(
    () => (s === 'people' ? [] : items.filter((i) => i.title.toLowerCase().includes(needle) && (s === null || s.includes(i.category)))),
    [s, needle],
  );

  return (
    <Screen gap={14}>
      <Rise><LargeTitle>Search</LargeTitle></Rise>
      <Rise index={1} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.fill, borderRadius: 12, paddingHorizontal: 12, height: 40 }}>
        <Ionicons name="search" size={17} color={colors.muted} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder="Friends, movies, books, places"
          placeholderTextColor={colors.muted}
          accessibilityLabel="Search"
          style={{ flex: 1, fontSize: 17, color: colors.text }}
          selectionColor={colors.accent}
          returnKeyType="search"
        />
      </Rise>
      <Rise index={2}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {SCOPES.map(([label], i) => <Chip key={label} label={label} active={i === scope} onPress={() => setScope(i)} />)}
        </ScrollView>
      </Rise>

      {people.length > 0 && (
        <Rise index={3}>
          <SectionLabel>People</SectionLabel>
          <View style={{ backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden' }}>
            {people.map((f) => {
              const on = requested.has(f.id);
              return (
                <View key={f.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingHorizontal: 16, borderBottomWidth: 0.5, borderBottomColor: colors.sep }}>
                  <Avatar initials={f.initials} color={f.color} size={44} />
                  <Link href={`/friend/${f.id}`} asChild>
                    <PressScale haptic={false} style={{ flex: 1 }}>
                      <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{f.name}</Text>
                      <Text style={{ fontSize: 13, color: colors.muted }}>{f.handle} · {f.isPublic ? 'Public' : 'Private'}</Text>
                    </PressScale>
                  </Link>
                  <ActionButton on={on} idle="Add" done="Requested" onPress={() => setRequested((r) => toggleIn(r, f.id))} />
                </View>
              );
            })}
          </View>
        </Rise>
      )}

      {found.length > 0 && (
        <Rise index={4}>
          <SectionLabel>Titles and places</SectionLabel>
          <View style={{ backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden' }}>
            {found.map((it) => (
              <View key={it.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingHorizontal: 16, borderBottomWidth: 0.5, borderBottomColor: colors.sep }}>
                <MediaBlock color={it.color} width={40} height={56} radius={6} />
                <Link href={`/item/${it.id}`} asChild>
                  <PressScale haptic={false} style={{ flex: 1 }}>
                    <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{it.title}</Text>
                    <Text style={{ fontSize: 13, color: colors.muted }}>{it.meta}</Text>
                  </PressScale>
                </Link>
                <ActionButton on={saved.has(it.id)} idle="Save" done="Saved" onPress={() => toggleSaved(it.id)} />
              </View>
            ))}
          </View>
        </Rise>
      )}

      {people.length === 0 && found.length === 0 && (
        <Text style={{ textAlign: 'center', color: colors.muted, fontSize: 15, marginTop: 40 }}>{`No results for "${q}"`}</Text>
      )}
    </Screen>
  );
}

function toggleIn(set: Set<string>, id: string) {
  const next = new Set(set);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

function ActionButton({ on, idle, done, onPress }: { on: boolean; idle: string; done: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <PressScale onPress={onPress} accessibilityRole="button" style={{ minHeight: 32, paddingHorizontal: 14, borderRadius: 16, justifyContent: 'center', backgroundColor: on ? colors.fill : colors.accent }}>
      <Text style={{ fontSize: 14, fontWeight: '600', color: on ? colors.muted : colors.onAccent }}>{on ? done : idle}</Text>
    </PressScale>
  );
}
