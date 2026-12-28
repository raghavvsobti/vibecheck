import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { Sticker } from '@/components/fx/Sticker';
import { Poster } from '@/components/Poster';
import { Text } from '@/components/Text';
import { Avatar, PressScale } from '@/components/ui';
import { usePostCheckIn, useSavedIds, useToggleSave } from '@/hooks/data';
import { tell } from '@/lib/dialog';
import { avatarColor, initials } from '@/lib/format';
import { categoryLabel, type Category, type ChatVerdict, type Item, type Profile } from '@/lib/types';
import { display, useTheme, verdictLabel, verdicts, type Verdict } from '@/theme';

const ASK: Record<Category, string> = { movie: 'Watched it?', tv: 'Watched it?', book: 'Read it?', game: 'Played it?', place: 'Been there?', country: 'Been there?', food: 'Ate there?', experience: 'Done it?', adventure: 'Done it?' };
const NOT_YET: Record<Category, string> = { movie: 'has not watched it', tv: 'has not watched it', book: 'has not read it', game: 'has not played it', place: 'has not been', country: 'has not been', food: 'has not been', experience: 'has not done it', adventure: 'has not done it' };

/** A title shared in a chat: who has seen it and what they thought. You log yours right here. */
export function ItemCard({ item, verdicts: said, members = [], me, foot, onHold }: { item: Item; verdicts?: ChatVerdict[]; members?: Profile[]; me: string; foot: ReactNode; onHold: () => void }) {
  const { colors } = useTheme();
  const post = usePostCheckIn();
  const saved = useSavedIds();
  const save = useToggleSave();
  // Shows your tap at once. The server's answer follows.
  const [tapped, setTapped] = useState<Verdict | null>(null);
  const own = said?.find((v) => v.userId === me);
  const mine = own?.verdict ?? tapped;
  const on = !!saved.data?.[item.id];
  const others = members.flatMap((p) => {
    const v = said?.find((x) => x.userId === p.id);
    return v ? [{ p, v }] : [];
  });
  const open = () => router.push(`/item/${item.id}`);
  const log = (verdict: Verdict) => {
    if (post.isPending) return;
    setTapped(verdict);
    post.mutate(
      { item, verdict, visibility: 'friends', recommendTo: [] },
      {
        onError: () => {
          setTapped(null);
          tell('Not saved', 'Check your connection and try again.');
        },
      },
    );
  };
  return (
    <View style={{ width: 264, borderRadius: 20, overflow: 'hidden', backgroundColor: colors.card }}>
      <Pressable onPress={open} onLongPress={onHold} delayLongPress={280} accessibilityRole="button" accessibilityLabel={`${item.title}, open details`}>
        <Poster item={item} height={140} radius={0} backdrop untitled />
        <View style={{ paddingHorizontal: 12, paddingTop: 10, gap: 1 }}>
          <Text numberOfLines={2} style={{ ...display, fontSize: 18, lineHeight: 22, color: colors.text }}>{item.title}</Text>
          <Text numberOfLines={1} style={{ fontSize: 13, color: colors.muted }}>{[categoryLabel[item.category], item.subtitle].filter(Boolean).join(', ')}</Text>
        </View>
      </Pressable>
      <View style={{ paddingHorizontal: 12, paddingTop: 10, paddingBottom: 10, gap: 8 }}>
        {said
          ? others.slice(0, 4).map(({ p, v }) => (
              <View key={p.id} accessible accessibilityLabel={`${p.displayName}: ${verdictLabel[v.verdict]}${v.note ? `, ${v.note}` : ''}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Avatar initials={initials(p.displayName)} color={avatarColor(p.id)} uri={p.avatarUrl} size={26} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ fontSize: 14, color: colors.text }}>
                    <Text style={{ fontWeight: '700' }}>{p.displayName.split(' ')[0]}</Text>
                    {`: ${verdictLabel[v.verdict]}`}
                  </Text>
                  {v.note ? <Text numberOfLines={2} style={{ fontSize: 13, color: colors.muted }}>{v.note}</Text> : null}
                </View>
                <Sticker verdict={v.verdict} size={28} />
              </View>
            ))
          : null}
        {/* With one friend, say so when they have not. In a group that list gets long. */}
        {said && members.length === 1 && !others.length ? <Text style={{ fontSize: 13, color: colors.muted }}>{`${members[0].displayName.split(' ')[0]} ${NOT_YET[item.category]} yet`}</Text> : null}
        {mine ? (
          <PressScale disabled={!own} onPress={() => own && router.push({ pathname: '/check-in', params: { editId: own.id } })} accessibilityRole="button" accessibilityLabel={`You: ${verdictLabel[mine]}. Add a note or change it.`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, borderRadius: 14, paddingHorizontal: 10, backgroundColor: colors.verdictBg[mine] }}>
            <Sticker verdict={mine} size={28} />
            <Text style={{ flex: 1, fontSize: 14, fontWeight: '700', color: colors.verdictFg[mine] }}>{`You: ${verdictLabel[mine]}`}</Text>
            <Text style={{ fontSize: 13, fontWeight: '600', color: colors.verdictFg[mine] }}>{own?.note ? 'Edit' : 'Add note'}</Text>
          </PressScale>
        ) : said ? (
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>{ASK[item.category]}</Text>
              <PressScale onPress={() => save.mutate({ item, saved: on })} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={on ? 'Saved for later. Remove it.' : 'Not yet. Save it for later.'} hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 32, paddingHorizontal: 10, borderRadius: 16, backgroundColor: on ? colors.chip : colors.fill }}>
                <Ionicons name={on ? 'checkmark' : 'bookmark-outline'} size={14} color={on ? colors.onChip : colors.text} />
                <Text style={{ fontSize: 13, fontWeight: '700', color: on ? colors.onChip : colors.text }}>{on ? 'Saved' : 'Save for later'}</Text>
              </PressScale>
            </View>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              {verdicts.map((v) => (
                <PressScale key={v} onPress={() => log(v)} accessibilityRole="button" accessibilityLabel={`Log ${item.title}: ${verdictLabel[v]}`} style={{ width: 57, minHeight: 58, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: colors.verdictBg[v] }}>
                  <Sticker verdict={v} size={30} />
                  <Text numberOfLines={1} style={{ fontSize: 10.5, fontWeight: '700', color: colors.verdictFg[v] }}>{verdictLabel[v]}</Text>
                </PressScale>
              ))}
            </View>
          </View>
        ) : null}
        {foot ? <View style={{ alignSelf: 'flex-end' }}>{foot}</View> : null}
      </View>
    </View>
  );
}
