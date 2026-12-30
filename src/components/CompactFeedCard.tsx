import { ReportButton } from '@/components/ReportButton';
import { memo } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { Poster } from './Poster';
import { Avatar, PressScale, VerdictPill } from './ui';
import { useSavedIds, useToggleSave } from '@/hooks/data';
import { avatarColor, initials, timeAgo } from '@/lib/format';
import { categoryLabel, howLabel, withLabel, verbFor, type CheckIn } from '@/lib/types';
import { useTheme } from '@/theme';

/** Small list card: poster on the left, who and what on the right. */
export const CompactFeedCard = memo(function CompactFeedCard({ checkIn, mine = false }: { checkIn: CheckIn; mine?: boolean }) {
  const { colors, isDark } = useTheme();
  const { data: savedMap } = useSavedIds();
  const toggle = useToggleSave();
  const { user, item } = checkIn;
  const on = !!savedMap?.[item.id];
  const who = mine ? 'You' : user.displayName.split(' ')[0];
  const meta = [categoryLabel[item.category], ...(item.genres ?? []).slice(0, 2), howLabel(checkIn), withLabel(checkIn)].filter(Boolean).join(', ');

  return (
    <PressScale
      haptic={false}
      onPress={() => router.push(`/item/${item.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`${who} ${verbFor[item.category]} ${item.title}`}
      style={{ flexDirection: 'row', gap: 12, padding: 10, borderRadius: 20, backgroundColor: colors.card }}
    >
      <Poster item={item} width={72} height={104} radius={10} />
      <View style={{ flex: 1, gap: 4, justifyContent: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <Avatar initials={initials(user.displayName)} color={avatarColor(user.id)} uri={user.avatarUrl} size={20} />
          <Text numberOfLines={1} style={{ flex: 1, fontSize: 13, color: colors.muted }}>
            <Text style={{ fontWeight: '700', color: colors.text }}>{who}</Text>
            {`  ${timeAgo(checkIn.createdAt)}`}
          </Text>
        </View>
        <Text numberOfLines={2} style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>{item.title}</Text>
        <Text numberOfLines={1} style={{ fontSize: 13, color: colors.text2 }}>{meta}</Text>
        {checkIn.note ? <Text numberOfLines={1} style={{ fontSize: 13, color: colors.muted }}>{`"${checkIn.note}"`}</Text> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 }}>
          <VerdictPill verdict={checkIn.verdict} />
          {!mine ? <ReportButton kind="checkin" id={checkIn.id} owner={user.id} compact /> : null}
          <View style={{ flex: 1 }} />
          {mine ? (
            <PressScale
              onPress={() => router.push({ pathname: '/check-in', params: { editId: checkIn.id } })}
              accessibilityRole="button"
              accessibilityLabel="Edit your check-in"
              style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill }}
            >
              <Ionicons name="create-outline" size={17} color={colors.text} />
            </PressScale>
          ) : null}
          <PressScale
            onPress={() => router.push({ pathname: '/send', params: { itemId: item.id } })}
            accessibilityRole="button"
            accessibilityLabel={`Send ${item.title} to friends`}
            style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill }}
          >
            <Ionicons name="paper-plane-outline" size={17} color={colors.text} />
          </PressScale>
          {mine ? null : (
          <PressScale
            onPress={() => toggle.mutate({ item, saved: on, recommendedBy: user.id })}
            accessibilityRole="button"
            accessibilityLabel={on ? `Remove ${item.title} from your list` : `Add ${item.title} to your list`}
            style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.text : isDark ? 'rgba(255,255,255,0.1)' : colors.fill }}
          >
            <Ionicons name={on ? 'checkmark' : 'add'} size={20} color={on ? colors.bg : colors.text} />
          </PressScale>
          )}
        </View>
      </View>
    </PressScale>
  );
});
