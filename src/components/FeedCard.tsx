import { ReportButton } from '@/components/ReportButton';
import { memo } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, router } from 'expo-router';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import Animated from 'react-native-reanimated';
import { Poster } from './Poster';
import { Sticker } from './fx/Sticker';
import { Avatar, PressScale, usePop } from './ui';
import { avatarColor, initials, timeAgo } from '@/lib/format';
import { categoryLabel, howLabel, withLabel, saveLabel, verbFor, type CheckIn } from '@/lib/types';
import { useSavedIds, useToggleSave } from '@/hooks/data';
import { display, useTheme } from '@/theme';

/** Feed post: who did what, the art with their verdict sticker slapped on it, then the title and their note. */
export const FeedCard = memo(function FeedCard({ checkIn, mine = false }: { checkIn: CheckIn; mine?: boolean }) {
  const { colors } = useTheme();
  const { data: savedMap } = useSavedIds();
  const toggle = useToggleSave();
  const { user, item } = checkIn;
  const on = !!savedMap?.[item.id];
  const pop = usePop(on);
  const meta = [categoryLabel[item.category], ...(item.genres ?? []).slice(0, 2), howLabel(checkIn), withLabel(checkIn)].filter(Boolean).join(', ');
  const round = { width: 48, height: 48, borderRadius: 24, alignItems: 'center' as const, justifyContent: 'center' as const, backgroundColor: colors.fill };

  return (
    <View style={{ gap: 12 }}>
      <Link href={`/friend/${mine ? 'me' : user.id}`} asChild>
        <PressScale haptic={false} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Avatar initials={initials(user.displayName)} color={avatarColor(user.id)} uri={user.avatarUrl} size={36} />
          <Text numberOfLines={1} style={{ flex: 1, fontSize: 15, color: colors.text2 }}>
            <Text style={{ fontWeight: '800', color: colors.text }}>{mine ? 'You' : user.displayName.split(' ')[0]}</Text>
            {` ${verbFor[item.category]}`}
          </Text>
          <Text style={{ fontSize: 13, color: colors.muted }}>{timeAgo(checkIn.createdAt)}</Text>
        </PressScale>
      </Link>

      <Link href={`/item/${item.id}`} asChild>
        <PressScale haptic={false} accessibilityLabel={`${item.title}, open details`}>
          <View style={{ borderRadius: 22, overflow: 'hidden', backgroundColor: colors.card }}>
            <Poster item={item} height={250} radius={0} backdrop />
          </View>
          <View pointerEvents="none" style={{ position: 'absolute', right: 10, bottom: -22 }}>
            <Sticker verdict={checkIn.verdict} size={92} />
          </View>
        </PressScale>
      </Link>

      <View style={{ gap: 4, paddingRight: 104 }}>
        <Text numberOfLines={2} style={{ ...display, fontSize: 25, lineHeight: 28, letterSpacing: -0.6, color: colors.text }}>{item.title}</Text>
        <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '500', color: colors.muted }}>{meta}</Text>
      </View>

      {checkIn.note ? (
        <View style={{ alignSelf: 'flex-start', maxWidth: '92%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 18, borderTopLeftRadius: 4, backgroundColor: colors.card }}>
          <Text numberOfLines={4} style={{ fontSize: 16, lineHeight: 22, color: colors.text }}>{checkIn.note}</Text>
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
        {mine ? (
          <PressScale onPress={() => router.push({ pathname: '/check-in', params: { editId: checkIn.id } })} accessibilityRole="button" style={{ minHeight: 48, paddingHorizontal: 18, borderRadius: 24, flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: colors.fill }}>
            <Ionicons name="create-outline" size={19} color={colors.text} />
            <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>Edit</Text>
          </PressScale>
        ) : (
          <Animated.View style={pop}>
            <PressScale
              onPress={() => toggle.mutate({ item, saved: on, recommendedBy: user.id })}
              accessibilityRole="button"
              style={{ minHeight: 48, paddingHorizontal: 18, borderRadius: 24, flexDirection: 'row', gap: 6, alignItems: 'center', backgroundColor: on ? colors.fill : colors.accent }}
            >
              <Ionicons name={on ? 'checkmark' : 'add'} size={21} color={on ? colors.text : colors.onAccent} />
              <Text style={{ fontSize: 15, fontWeight: '800', color: on ? colors.text : colors.onAccent }}>{on ? 'Saved' : saveLabel[item.category].replace('Add to ', '')}</Text>
            </PressScale>
          </Animated.View>
        )}
        <PressScale onPress={() => router.push({ pathname: '/send', params: { itemId: item.id } })} accessibilityRole="button" accessibilityLabel={`Send ${item.title} to friends`} style={round}>
          <Ionicons name="paper-plane-outline" size={20} color={colors.text} />
        </PressScale>
        {!mine ? <ReportButton kind="checkin" id={checkIn.id} owner={user.id} compact /> : null}
        {!mine ? (
          <PressScale onPress={() => router.push({ pathname: '/check-in', params: { itemId: item.id } })} accessibilityRole="button" accessibilityLabel={`Check in ${item.title} yourself`} style={round}>
            <Ionicons name="checkmark-done" size={21} color={colors.text} />
          </PressScale>
        ) : null}
      </View>
    </View>
  );
});
