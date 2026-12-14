import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, router } from 'expo-router';
import { memo } from 'react';
import { View } from 'react-native';
import Animated from 'react-native-reanimated';
import { Sticker } from '../fx/Sticker';
import { Poster } from '../Poster';
import { Reactions } from '../Reactions';
import { Text } from '../Text';
import { Avatar, PressScale, usePop } from '../ui';
import { useSavedIds, useToggleSave } from '@/hooks/data';
import { avatarColor, initials, timeAgo } from '@/lib/format';
import { isHotTake, type Group } from '@/lib/home';
import { categoryLabel, saveLabel, withLabel } from '@/lib/types';
import { display, ink, useTheme, verdictLabel, verdictSaid } from '@/theme';


/** One post per thing. Every friend's sticker sits on the art, and their notes read like a chat under it. */
export const GroupedPost = memo(function GroupedPost({ group, meId }: { group: Group; meId?: string }) {
  const { colors } = useTheme();
  const { data: savedMap } = useSavedIds();
  const toggle = useToggleSave();
  const { item, entries } = group;
  const on = !!savedMap?.[item.id];
  const pop = usePop(on);
  const mine = entries.find((e) => e.user.id === meId);
  const pile = entries.slice(0, 3);
  const spots = [
    { right: 10, top: -18, size: 84 },
    { right: 82, top: -12, size: 70 },
    { right: 44, top: 50, size: 60 },
  ];
  const shown = entries.slice(0, 3);
  const round = { width: 48, height: 48, borderRadius: 24, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: colors.fill };

  return (
    <View style={{ backgroundColor: colors.card, borderRadius: 26, padding: 14, gap: 14, marginTop: 18 }}>
      <Link href={`/item/${item.id}`} asChild>
        <PressScale haptic={false} accessibilityLabel={`${item.title}, open details`}>
          <View style={{ borderRadius: 18, overflow: 'hidden' }}>
            <Poster item={item} height={190} radius={0} backdrop />
          </View>
          {pile.map((e, i) => (
            <View key={e.id} pointerEvents="none" style={{ position: 'absolute', right: spots[i].right, top: spots[i].top }}>
              <Sticker verdict={e.verdict} size={spots[i].size} />
            </View>
          ))}
        </PressScale>
      </Link>

      <View style={{ gap: 2 }}>
        <Text numberOfLines={2} style={{ ...display, fontSize: 25, lineHeight: 28, letterSpacing: -0.6, color: colors.text }}>{item.title}</Text>
        <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '500', color: colors.muted }}>{[categoryLabel[item.category], ...(item.genres ?? []).slice(0, 2)].join(', ')}</Text>
      </View>

      {shown.map((e) => {
        const me = e.user.id === meId;
        const extra = withLabel(e);
        return (
          <View key={e.id} style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
            <Link href={`/friend/${me ? 'me' : e.user.id}`} asChild>
              <PressScale haptic={false} accessibilityLabel={`Open ${e.user.displayName}'s profile`}>
                <Avatar initials={initials(e.user.displayName)} color={avatarColor(e.user.id)} uri={e.user.avatarUrl} size={32} />
              </PressScale>
            </Link>
            <View style={{ flex: 1, gap: 5 }}>
              <Text numberOfLines={1} style={{ fontSize: 14, color: colors.muted }}>
                <Text style={{ fontWeight: '700', color: colors.text }}>{me ? 'You' : e.user.displayName.split(' ')[0]}</Text>
                <Text style={{ fontWeight: '700', color: colors.verdictFg[e.verdict] }}>{` ${me ? verdictLabel[e.verdict].toLowerCase() : verdictSaid[e.verdict]}`}</Text>
                {`  ${timeAgo(e.createdAt)}`}
              </Text>
              {isHotTake(entries, e) ? (
                <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, height: 24, borderRadius: 12, backgroundColor: ink.magenta, transform: [{ rotate: '-2deg' }] }}>
                  <Ionicons name="flame" size={13} color="#FFFFFF" />
                  <Text style={{ fontSize: 12, fontWeight: '800', color: '#FFFFFF' }}>Hot take</Text>
                </View>
              ) : null}
              {e.note ? (
                <View style={{ alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 16, borderTopLeftRadius: 4, backgroundColor: colors.fill }}>
                  <Text numberOfLines={4} style={{ fontSize: 15, lineHeight: 20, color: colors.text }}>{e.note}</Text>
                </View>
              ) : null}
              {extra ? <Text numberOfLines={1} style={{ fontSize: 13, color: colors.muted }}>{extra}</Text> : null}
              <Reactions checkIn={e} readOnly={me} />
            </View>
          </View>
        );
      })}
      {entries.length > shown.length ? <Text style={{ fontSize: 13, fontWeight: '600', color: colors.muted, paddingLeft: 42 }}>{`and ${entries.length - shown.length} more`}</Text> : null}

      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        {mine ? (
          <PressScale onPress={() => router.push({ pathname: '/check-in', params: { editId: mine.id } })} accessibilityRole="button" style={{ minHeight: 48, paddingHorizontal: 18, borderRadius: 24, flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: colors.fill }}>
            <Ionicons name="create-outline" size={19} color={colors.text} />
            <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>Edit yours</Text>
          </PressScale>
        ) : (
          <>
            <PressScale onPress={() => router.push({ pathname: '/check-in', params: { itemId: item.id } })} accessibilityRole="button" style={{ minHeight: 48, paddingHorizontal: 18, borderRadius: 24, flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: colors.chip }}>
              <Ionicons name="checkmark-sharp" size={19} color={colors.onChip} />
              <Text style={{ fontSize: 15, fontWeight: '800', color: colors.onChip }}>I did this</Text>
            </PressScale>
            <Animated.View style={pop}>
              <PressScale onPress={() => toggle.mutate({ item, saved: on, recommendedBy: entries[0].user.id })} accessibilityRole="button" style={{ minHeight: 48, paddingHorizontal: 18, borderRadius: 24, flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: on ? colors.fill : colors.accent }}>
                <Ionicons name={on ? 'checkmark' : 'add'} size={20} color={on ? colors.text : colors.onAccent} />
                <Text style={{ fontSize: 15, fontWeight: '800', color: on ? colors.text : colors.onAccent }}>{on ? 'Saved' : saveLabel[item.category].replace('Add to ', '')}</Text>
              </PressScale>
            </Animated.View>
          </>
        )}
        <View style={{ flex: 1 }} />
        <PressScale onPress={() => router.push({ pathname: '/send', params: { itemId: item.id } })} accessibilityRole="button" accessibilityLabel={`Send ${item.title} to friends`} style={round}>
          <Ionicons name="paper-plane-outline" size={20} color={colors.text} />
        </PressScale>
      </View>
    </View>
  );
});
