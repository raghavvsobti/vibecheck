import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { Text } from '../Text';
import { Avatar, PressScale } from '../ui';
import { avatarColor, initials } from '@/lib/format';
import type { CheckIn } from '@/lib/types';
import { useTheme } from '@/theme';

/** Friends with something new, newest first. The ring is the colour of their latest verdict. Tap to flip through theirs. */
export function FriendsRow({ feed, meId }: { feed: CheckIn[]; meId?: string }) {
  const { colors } = useTheme();
  const seen = new Set<string>();
  const people = feed.filter((c) => c.user.id !== meId && !seen.has(c.user.id) && seen.add(c.user.id)).slice(0, 14);
  if (!people.length) return null;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 16, paddingHorizontal: 16, paddingVertical: 4 }}>
      {people.map((c) => (
        <PressScale key={c.user.id} onPress={() => router.push(`/story/${c.user.id}`)} accessibilityRole="button" accessibilityLabel={`See what ${c.user.displayName} checked in`} style={{ alignItems: 'center', gap: 6, width: 68 }}>
          <View style={{ padding: 3, borderRadius: 36, borderWidth: 3, borderColor: colors.verdictSolid[c.verdict] }}>
            <Avatar initials={initials(c.user.displayName)} color={avatarColor(c.user.id)} uri={c.user.avatarUrl} size={54} />
          </View>
          <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: colors.text }}>{c.user.displayName.split(' ')[0]}</Text>
        </PressScale>
      ))}
      <PressScale onPress={() => router.push('/invite')} accessibilityRole="button" accessibilityLabel="Invite a friend" style={{ alignItems: 'center', gap: 6, width: 68 }}>
        <View style={{ width: 66, height: 66, borderRadius: 33, borderWidth: 2, borderStyle: 'dashed', borderColor: colors.muted, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="add" size={28} color={colors.text} />
        </View>
        <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: colors.text }}>Invite</Text>
      </PressScale>
    </ScrollView>
  );
}
