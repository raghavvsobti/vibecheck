import { router } from 'expo-router';
import { View } from 'react-native';
import { Text } from '../Text';
import { Avatar, PressScale } from '../ui';
import { useMatches } from '@/hooks/data';
import { avatarColor, initials } from '@/lib/format';
import { ink } from '@/theme';

/** You and a friend both saved the same thing. One tap starts a plan for it. */
export function MatchBanner() {
  const m = useMatches().data?.[0];
  if (!m) return null;
  const first = m.friend.displayName.split(' ')[0];
  return (
    <View style={{ backgroundColor: ink.magenta, borderRadius: 22, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <Avatar initials={initials(m.friend.displayName)} color={avatarColor(m.friend.id)} uri={m.friend.avatarUrl} size={36} />
      <PressScale haptic={false} onPress={() => router.push(`/item/${m.item.id}`)} style={{ flex: 1 }}>
        <Text numberOfLines={2} style={{ fontSize: 14, lineHeight: 18, fontWeight: '700', color: '#FFFFFF' }}>{`You and ${first} both saved ${m.item.title}`}</Text>
      </PressScale>
      <PressScale onPress={() => router.push({ pathname: '/party/new', params: { itemId: m.item.id, invite: m.friend.id } })} accessibilityRole="button" style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center', backgroundColor: ink.black }}>
        <Text style={{ fontSize: 14, fontWeight: '700', color: '#FFFFFF' }}>Plan it</Text>
      </PressScale>
    </View>
  );
}
