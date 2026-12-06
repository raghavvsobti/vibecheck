import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { GenreChips, genresOf, hasGenre } from './GenreChips';
import { Poster } from './Poster';
import { RowsSkeleton } from './Skeleton';
import { Avatar, Chip, EmptyState, PressScale, SectionLabel } from './ui';
import { useFriendsPicks } from '@/hooks/data';
import { avatarColor, initials } from '@/lib/format';
import { categoryLabel, type Category, type CheckIn, type Item, type Profile } from '@/lib/types';
import { useTheme, verdictLabel, type Verdict } from '@/theme';

const VERDICTS: Verdict[] = ['loved', 'liked', 'timepass', 'skip'];
const SHORT: Record<Verdict, string> = { loved: 'Loved', liked: 'Liked', timepass: 'Timepass', skip: 'Skip' };

type Row = { item: Item; picks: CheckIn[] };

/** Search inside what friends checked in: by category, genre, verdict, friend and title. */
export function FriendsPicks({ q, scope }: { q: string; scope?: Category[] }) {
  const { colors } = useTheme();
  const { data, isLoading, error } = useFriendsPicks();
  const [genre, setGenre] = useState<string | null>(null);
  const [verdicts, setVerdicts] = useState<Verdict[]>([]);
  const [friend, setFriend] = useState<string | null>(null);

  const inScope = useMemo(() => (data ?? []).filter((c) => !scope || scope.includes(c.item.category)), [data, scope]);
  const genres = useMemo(() => genresOf(inScope.map((c) => c.item)), [inScope]);
  const friends = useMemo(() => {
    const m = new Map<string, Profile>();
    for (const c of inScope) if (!m.has(c.user.id)) m.set(c.user.id, c.user);
    return [...m.values()];
  }, [inScope]);

  const rows = useMemo(() => {
    const text = q.trim().toLowerCase();
    const byItem = new Map<string, Row>();
    for (const c of inScope) {
      if (!hasGenre(c.item, genre)) continue;
      if (verdicts.length && !verdicts.includes(c.verdict)) continue;
      if (friend && c.user.id !== friend) continue;
      if (text && !c.item.title.toLowerCase().includes(text)) continue;
      const r = byItem.get(c.item.id) ?? { item: c.item, picks: [] };
      if (!r.picks.some((p) => p.user.id === c.user.id)) r.picks.push(c);
      byItem.set(c.item.id, r);
    }
    // Most friends first, then the most loved.
    const score = (r: Row) => r.picks.length * 10 + r.picks.filter((p) => p.verdict === 'loved').length;
    return [...byItem.values()].sort((a, b) => score(b) - score(a));
  }, [inScope, genre, verdicts, friend, q]);

  const flip = (v: Verdict) => setVerdicts((s) => (s.includes(v) ? s.filter((x) => x !== v) : [...s, v]));

  if (isLoading) return <RowsSkeleton count={5} />;
  if (error) return <EmptyState title="Could not load friends' picks" body="Check your connection and try again." />;
  if (inScope.length === 0) return <EmptyState title="No friends' picks yet" body="When friends check in, you can search what they watched, read and visited." />;

  return (
    <View style={{ gap: 12 }}>
      <View style={{ gap: 6 }}>
        <SectionLabel>Genre</SectionLabel>
        {genres.length ? <GenreChips genres={genres} value={genre} onChange={setGenre} /> : <Text style={{ fontSize: 14, color: colors.muted, paddingHorizontal: 4 }}>No genres found yet.</Text>}
      </View>

      <View style={{ gap: 6 }}>
        <SectionLabel>Verdict</SectionLabel>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {VERDICTS.map((v) => <Chip key={v} label={SHORT[v]} active={verdicts.includes(v)} onPress={() => flip(v)} />)}
        </ScrollView>
      </View>

      {friends.length > 1 ? (
        <View style={{ gap: 6 }}>
          <SectionLabel>Friend</SectionLabel>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
            {friends.map((f) => {
              const on = friend === f.id;
              return (
                <PressScale
                  key={f.id}
                  haptic={false}
                  onPress={() => setFriend(on ? null : f.id)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`Only ${f.displayName}`}
                  style={{ alignItems: 'center', gap: 4, width: 60, opacity: friend && !on ? 0.5 : 1 }}
                >
                  <View style={{ borderRadius: 26, borderWidth: 2, borderColor: on ? colors.text : 'transparent', padding: 2 }}>
                    <Avatar initials={initials(f.displayName)} color={avatarColor(f.id)} size={44} />
                  </View>
                  <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: colors.text2 }}>{f.displayName.split(' ')[0]}</Text>
                </PressScale>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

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
