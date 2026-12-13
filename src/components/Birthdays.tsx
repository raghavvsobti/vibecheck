import { shareText } from '@/lib/share';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { Avatar, PressScale, SectionLabel } from './ui';
import { useFriendBirthdays } from '@/hooks/data';
import { birthdayLabel, upcoming, whenLabel, type UpcomingBirthday } from '@/lib/birthdays';
import { avatarColor, initials } from '@/lib/format';
import { useTheme } from '@/theme';

const first = (b: UpcomingBirthday) => b.profile.displayName.split(' ')[0];

export function wish(b: UpcomingBirthday) {
  shareText(`Happy birthday ${first(b)}! Have a great one.`);
}

/** Today's and this week's friend birthdays, for the Activity tab. */
export function BirthdaysSection() {
  const { colors } = useTheme();
  const { data } = useFriendBirthdays();
  const list = upcoming(data ?? [], 7);
  if (list.length === 0) return null;
  return (
    <View>
      <SectionLabel>Birthdays</SectionLabel>
      <View style={{ backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden' }}>
        {list.map((b, i) => {
          const today = b.inDays === 0;
          return (
            <View key={b.profile.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, paddingHorizontal: 16, borderTopWidth: i ? 0.5 : 0, borderTopColor: colors.sep }}>
              <PressScale haptic={false} onPress={() => router.push(`/friend/${b.profile.id}`)} accessibilityRole="button" accessibilityLabel={b.profile.displayName}>
                <Avatar initials={initials(b.profile.displayName)} color={avatarColor(b.profile.id)} uri={b.profile.avatarUrl} size={44} />
              </PressScale>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16, color: colors.text }}>
                  <Text style={{ fontWeight: '700' }}>{first(b)}</Text>
                  {today ? `'s birthday is today${b.turning ? `. Turning ${b.turning}` : ''}` : `'s birthday`}
                </Text>
                <Text style={{ fontSize: 13, color: today ? colors.link : colors.muted }}>{today ? 'Send a wish' : `${whenLabel(b.inDays)} · ${birthdayLabel(b)}`}</Text>
              </View>
              {today ? (
                <PressScale onPress={() => wish(b)} accessibilityRole="button" accessibilityLabel={`Wish ${first(b)} a happy birthday`} style={{ minHeight: 36, paddingHorizontal: 14, borderRadius: 18, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.text }}>
                  <Ionicons name="gift" size={15} color={colors.bg} />
                  <Text style={{ fontSize: 14, fontWeight: '700', color: colors.bg }}>Wish</Text>
                </PressScale>
              ) : (
                <Ionicons name="gift-outline" size={20} color={colors.muted} />
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** One-line banner on the Feed when a friend has a birthday today. */
export function BirthdayBanner() {
  const { colors, isDark } = useTheme();
  const { data } = useFriendBirthdays();
  const today = upcoming(data ?? [], 0);
  if (today.length === 0) return null;
  const names = today.map(first);
  const text = names.length === 1 ? `It's ${names[0]}'s birthday today` : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]} have birthdays today`;
  return (
    <PressScale
      onPress={() => (today.length === 1 ? wish(today[0]) : router.push('/activity'))}
      accessibilityRole="button"
      accessibilityHint={today.length === 1 ? 'Opens the share sheet to send a wish' : 'Opens Activity'}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 16, borderWidth: 1, borderColor: isDark ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.08)', backgroundColor: isDark ? 'rgba(255,61,127,0.2)' : 'rgba(255,61,127,0.1)' }}
    >
      <Avatar initials={initials(today[0].profile.displayName)} color={avatarColor(today[0].profile.id)} uri={today[0].profile.avatarUrl} size={40} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{text}</Text>
        <Text style={{ fontSize: 13, color: colors.text2 }}>{today.length === 1 ? 'Tap to send a wish' : 'Tap to see them'}</Text>
      </View>
      <Ionicons name="gift" size={22} color={colors.accent} />
    </PressScale>
  );
}
