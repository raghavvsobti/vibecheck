import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, router } from 'expo-router';
import { Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { Poster } from './Poster';
import { Avatar, PressScale, VerdictPill, usePop } from './ui';
import { avatarColor, initials, timeAgo } from '@/lib/format';
import { categoryLabel, howLabel, saveLabel, verbFor, type CheckIn } from '@/lib/types';
import { useSavedIds, useToggleSave } from '@/hooks/data';
import { useTheme } from '@/theme';

export function FeedCard({ checkIn, mine = false }: { checkIn: CheckIn; mine?: boolean }) {
  const { colors } = useTheme();
  const { data: savedMap } = useSavedIds();
  const toggle = useToggleSave();
  const { user, item } = checkIn;
  const on = !!savedMap?.[item.id];
  const pop = usePop(on);

  return (
    <View style={{ backgroundColor: colors.card, borderRadius: 22, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 20, shadowOffset: { width: 0, height: 10 }, elevation: 2 }}>
      <Link href={`/friend/${mine ? 'me' : user.id}`} asChild>
        <PressScale haptic={false} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, paddingHorizontal: 16 }}>
          <Avatar initials={initials(user.displayName)} color={avatarColor(user.id)} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 15, color: colors.text }}>
              <Text style={{ fontWeight: '600' }}>{mine ? 'You' : user.displayName.split(' ')[0]}</Text>
              <Text style={{ color: colors.muted }}> {verbFor[item.category]}</Text>
            </Text>
            <Text numberOfLines={1} style={{ fontSize: 12, color: colors.muted }}>{[categoryLabel[item.category], howLabel(checkIn), timeAgo(checkIn.createdAt)].filter(Boolean).join(' · ')}</Text>
          </View>
          <VerdictPill verdict={checkIn.verdict} />
        </PressScale>
      </Link>

      <Link href={`/item/${item.id}`} asChild>
        <PressScale haptic={false}>
          <Poster item={item} height={190} radius={0} backdrop />
        </PressScale>
      </Link>

      <View style={{ padding: 16, paddingTop: 14, gap: 6 }}>
        <Text style={{ fontSize: 20, fontWeight: '700', color: colors.text }}>{item.title}</Text>
        {item.subtitle ? <Text style={{ fontSize: 13, color: colors.muted }}>{item.subtitle}</Text> : null}
        {checkIn.note ? <Text style={{ fontSize: 15, lineHeight: 22, color: colors.text2 }}>{checkIn.note}</Text> : null}
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 8 }}>
          <Animated.View style={[{ flex: 1.4 }, pop]}>
            <PressScale
              onPress={() => toggle.mutate({ item, saved: on, recommendedBy: mine ? undefined : user.id })}
              accessibilityRole="button"
              style={{ minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.okBg : colors.accent }}
            >
              <Text style={{ fontSize: 15, fontWeight: '600', color: on ? colors.ok : colors.onAccent }}>{on ? 'Saved' : saveLabel[item.category]}</Text>
            </PressScale>
          </Animated.View>
          <PressScale
            onPress={() => router.push({ pathname: '/send', params: { itemId: item.id } })}
            accessibilityRole="button"
            accessibilityLabel={`Send ${item.title} to friends`}
            style={{ width: 44, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill }}
          >
            <Ionicons name="paper-plane-outline" size={20} color={colors.text} />
          </PressScale>
          <Link href={`/item/${item.id}`} asChild>
            <PressScale style={{ flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill }}>
              <Text style={{ fontSize: 15, fontWeight: '600', color: colors.text }}>{item.category === 'place' ? 'Map' : 'Details'}</Text>
            </PressScale>
          </Link>
        </View>
      </View>
    </View>
  );
}
