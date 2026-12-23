import { Toggle } from '@/components/Toggle';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { AddCustom } from '@/components/AddCustom';
import { Discover } from '@/components/Discover';
import { FriendsPicks } from '@/components/FriendsPicks';
import { NearBar } from '@/components/NearBar';
import { FriendVerdicts, picksByItem } from '@/components/FriendVerdicts';
import { Poster } from '@/components/Poster';
import { RowsSkeleton } from '@/components/Skeleton';
import { Screen } from '@/components/Screen';
import { Avatar, Chip, EmptyState, PressScale, SectionLabel } from '@/components/ui';
import { useFriendActions, useFriends, useFriendsPicks, useMediaSearch, useNear, usePeopleSearch, useSavedIds, useToggleSave } from '@/hooks/data';
import { useRefresh } from '@/hooks/refresh';
import { avatarColor, initials } from '@/lib/format';
import { categoryLabel, type Category, type Person } from '@/lib/types';
import { useRecentSearches } from '@/state/prefs';
import { useTheme } from '@/theme';

const SCOPES: [string, Category[] | 'people' | null][] = [
  ['All', null],
  ['People', 'people'],
  ['Movies & TV', ['movie', 'tv']],
  ['Books', ['book']],
  ['Places', ['place']],
  ['Countries', ['country']],
  ['Food', ['food']],
  ['Activities', ['experience']],
  ['Adventure', ['adventure']],
  ['Games', ['game']],
];

export default function Search() {
  const { colors } = useTheme();
  const [q, setQ] = useState('');
  const [scope, setScope] = useState(0);
  const [picks, setPicks] = useState(false);
  const scopes = picks ? SCOPES.filter(([, v]) => v !== 'people') : SCOPES;
  const s = (scopes[scope] ?? scopes[0])[1];
  const wantsPeople = s === null || s === 'people';
  const wantsMedia = s !== 'people';
  const mediaScope = Array.isArray(s) ? s : undefined;
  const near = useNear();
  const { recent, remember, clear } = useRecentSearches();

  const people = usePeopleSearch(wantsPeople && !picks ? q : '');
  const media = useMediaSearch(wantsMedia && !picks ? q : '', mediaScope);
  const friends = useFriends();
  const pull = useRefresh('friends', 'people', 'media', 'picks', 'saved', 'my-items', 'my-taste', 'suggest', 'trending', 'hot');
  const { data: savedMap } = useSavedIds();
  const toggle = useToggleSave();
  const { request, accept, remove } = useFriendActions();
  const searching = !picks && q.trim().length >= 2;
  const loading = searching && (people.isFetching || media.isFetching);
  const peopleRows = wantsPeople && searching ? (people.data ?? []) : [];
  const mediaRows = wantsMedia && searching ? (media.data ?? []) : [];
  const friendPicks = useFriendsPicks(searching && wantsMedia);
  const byItem = picksByItem(friendPicks.data);

  return (
    <Screen title="Search" gap={14} {...pull}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.fill, borderRadius: 12, paddingHorizontal: 12, height: 40 }}>
        <Ionicons name="search" size={17} color={colors.muted} />
        <TextInput
          value={q}
          onChangeText={setQ}
          placeholder={picks ? "Search friends' picks" : 'Friends, movies, books, places'}
          placeholderTextColor={colors.muted}
          accessibilityLabel="Search"
          autoCapitalize="none"
          autoCorrect={false}
          style={{ flex: 1, fontSize: 17, color: colors.text }}
          selectionColor={colors.accent}
          returnKeyType="search"
          onSubmitEditing={() => remember(q)}
          onBlur={() => remember(q)}
        />
        {loading ? <ActivityIndicator size="small" color={colors.muted} /> : null}
        {q ? (
          <PressScale onPress={() => setQ('')} accessibilityRole="button" accessibilityLabel="Clear search" style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center', marginRight: -6 }}>
            <Ionicons name="close-circle" size={20} color={colors.muted} />
          </PressScale>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10, minHeight: 52 }}>
        <Ionicons name="people" size={20} color={picks ? colors.accent : colors.muted} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{"Friends' picks"}</Text>
          <Text style={{ fontSize: 13, color: colors.muted }}>Search what your friends checked in</Text>
        </View>
        <Toggle
          value={picks}
          onValueChange={(v) => {
            setPicks(v);
            setScope(0);
          }}
          trackColor={{ true: colors.accent }}
          thumbColor="#FFFFFF"
          accessibilityLabel="Friends' picks"
        />
      </View>
      <View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {scopes.map(([label], i) => <Chip key={label} label={label} active={i === scope} onPress={() => setScope(i)} />)}
        </ScrollView>
      </View>

      {!picks && !q && recent.length ? (
        <View style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ fontSize: 14, fontWeight: '700', color: colors.muted }}>Recent</Text>
            <PressScale haptic={false} onPress={clear} accessibilityRole="button" accessibilityLabel="Clear recent searches" hitSlop={10}>
              <Text style={{ fontSize: 14, fontWeight: '600', color: colors.link }}>Clear</Text>
            </PressScale>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8 }}>
            {recent.map((r) => (
              <PressScale key={r} haptic={false} onPress={() => setQ(r)} accessibilityRole="button" accessibilityLabel={`Search ${r} again`} style={{ minHeight: 36, paddingHorizontal: 12, borderRadius: 18, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.card }}>
                <Ionicons name="time-outline" size={15} color={colors.muted} />
                <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '600', color: colors.text, maxWidth: 160 }}>{r}</Text>
              </PressScale>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {!picks && Array.isArray(s) && s.some((c) => c === 'food' || c === 'experience') ? <NearBar /> : null}

      {picks ? <FriendsPicks key={scope} q={q} scope={mediaScope} /> : null}

      {!picks && !searching ? <Discover categories={mediaScope} /> : null}

      {!picks && !searching ? (
        <View>
          <SectionLabel>Your friends</SectionLabel>
          <PressScale onPress={() => router.push('/invite')} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, paddingHorizontal: 16, borderRadius: 16, backgroundColor: colors.card, marginBottom: 10 }}>
            <View style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent }}>
              <Ionicons name="person-add" size={20} color={colors.onAccent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>Invite a friend</Text>
              <Text style={{ fontSize: 13, color: colors.muted }}>Send your link, or open theirs</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.muted} />
          </PressScale>
          {(friends.data?.length ?? 0) === 0 ? (
            <EmptyState title="Find your people" body="Search a name or handle to add friends. Search a title to save it or check in." />
          ) : (
            <View style={{ backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden' }}>
              {friends.data!.map((f) => (
                <Link key={f.id} href={`/friend/${f.id}`} asChild>
                  <PressScale haptic={false} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingHorizontal: 16, borderBottomWidth: 0.5, borderBottomColor: colors.sep }}>
                    <Avatar initials={initials(f.displayName)} color={avatarColor(f.id)} uri={f.avatarUrl} size={44} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{f.displayName}</Text>
                      <Text style={{ fontSize: 13, color: colors.muted }}>{`@${f.handle}`}</Text>
                    </View>
                  </PressScale>
                </Link>
              ))}
            </View>
          )}
        </View>
      ) : null}

      {peopleRows.length > 0 && (
        <View>
          <SectionLabel>People</SectionLabel>
          <View style={{ backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden' }}>
            {peopleRows.map((f) => (
              <View key={f.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingHorizontal: 16, borderBottomWidth: 0.5, borderBottomColor: colors.sep }}>
                <Avatar initials={initials(f.displayName)} color={avatarColor(f.id)} uri={f.avatarUrl} size={44} />
                <Link href={`/friend/${f.id}`} asChild>
                  <PressScale haptic={false} style={{ flex: 1 }}>
                    <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{f.displayName}</Text>
                    <Text style={{ fontSize: 13, color: colors.muted }}>{`@${f.handle}${f.relation === 'blocked' ? '' : ` · ${f.isPublic ? 'Public' : 'Private'}`}`}</Text>
                  </PressScale>
                </Link>
                <PersonAction person={f} onAdd={() => request.mutate(f.id)} onAccept={() => accept.mutate(f.id)} onCancel={() => remove.mutate(f.id)} />
              </View>
            ))}
          </View>
        </View>
      )}

      {mediaRows.length > 0 && (
        <View>
          <SectionLabel>Titles and places</SectionLabel>
          <View style={{ backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden' }}>
            {mediaRows.map((it) => {
              const on = !!savedMap?.[it.id];
              return (
                <View key={it.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingHorizontal: 16, borderBottomWidth: 0.5, borderBottomColor: colors.sep }}>
                  <Poster item={it} width={40} height={56} radius={6} />
                  <Link href={`/item/${it.id}`} asChild>
                    <PressScale haptic={false} style={{ flex: 1 }}>
                      <Text numberOfLines={2} style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{it.title}</Text>
                      <Text numberOfLines={1} style={{ fontSize: 13, color: colors.muted }}>{[categoryLabel[it.category], it.subtitle].filter(Boolean).join(' · ')}</Text>
                      <FriendVerdicts picks={byItem.get(it.id)} />
                    </PressScale>
                  </Link>
                  <ActionButton on={on} idle="Save" done="Saved" onPress={() => toggle.mutate({ item: it, saved: on })} />
                </View>
              );
            })}
          </View>
        </View>
      )}

      {searching && loading && peopleRows.length === 0 && mediaRows.length === 0 ? <RowsSkeleton count={5} /> : null}

      {searching && !loading && peopleRows.length === 0 && mediaRows.length === 0 ? (
        <EmptyState title={`No results for "${q.trim()}"`} body="Check the spelling or try another scope." />
      ) : null}
      {searching && !loading && Array.isArray(s) && s.length === 1 && (s[0] === 'food' || s[0] === 'experience' || s[0] === 'adventure') ? (
        <AddCustom q={q} category={s[0]} near={near?.label} onAdded={(it) => router.push(`/item/${it.id}`)} />
      ) : null}
    </Screen>
  );
}

function PersonAction({ person, onAdd, onAccept, onCancel }: { person: Person; onAdd: () => void; onAccept: () => void; onCancel: () => void }) {
  const { colors } = useTheme();
  if (person.relation === 'friend') return <Text style={{ fontSize: 14, color: colors.muted }}>Friends</Text>;
  if (person.relation === 'blocked') return <Text style={{ fontSize: 14, color: colors.muted }}>Blocked</Text>;
  if (person.relation === 'requested') return <ActionButton on idle="Add" done="Cancel request" onPress={onCancel} />;
  if (person.relation === 'incoming') return <ActionButton on={false} idle="Accept" done="" onPress={onAccept} />;
  return <ActionButton on={false} idle="Add" done="" onPress={onAdd} />;
}

function ActionButton({ on, idle, done, onPress }: { on: boolean; idle: string; done: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <PressScale onPress={onPress} accessibilityRole="button" style={{ minHeight: 32, paddingHorizontal: 14, borderRadius: 16, justifyContent: 'center', backgroundColor: on ? colors.fill : colors.accent }}>
      <Text style={{ fontSize: 14, fontWeight: '600', color: on ? colors.muted : colors.onAccent }}>{on ? done : idle}</Text>
    </PressScale>
  );
}
