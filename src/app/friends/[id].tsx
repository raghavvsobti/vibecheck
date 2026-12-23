import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { KeyboardSafe } from '@/components/KeyboardSafe';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RowsSkeleton } from '@/components/Skeleton';
import { Avatar, EmptyState, PressScale } from '@/components/ui';
import { Refresher } from '@/components/Refresher';
import { useFriends, useFriendsOf, useProfileView } from '@/hooks/data';
import { useRefresh } from '@/hooks/refresh';
import { avatarColor, initials } from '@/lib/format';
import { useAuth } from '@/state/auth';
import { display, useTheme } from '@/theme';

/** A friend's friends (or yours). Shows which ones you already know. */
export default function FriendsOf() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile: me } = useAuth();
  const view = useProfileView(id);
  const list = useFriendsOf(id);
  const mine = useFriends();
  const pull = useRefresh('friends-of', 'friends', 'profile');
  const [q, setQ] = useState('');
  const myIds = new Set((mine.data ?? []).map((f) => f.id));
  const self = id === 'me' || id === me?.id;
  const name = self ? 'Your' : `${view.data?.profile.displayName.split(' ')[0] ?? ''}'s`;
  const n = q.trim().toLowerCase();
  const rows = (list.data ?? []).filter((p) => !n || p.displayName.toLowerCase().includes(n) || p.handle.includes(n));
  const mutual = self ? 0 : (list.data ?? []).filter((p) => myIds.has(p.id)).length;

  return (
    <KeyboardSafe style={{ flex: 1, backgroundColor: colors.bg }}>
    <ScrollView refreshControl={<Refresher {...pull} offset={insets.top} />} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" style={{ flex: 1 }} contentContainerStyle={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: insets.bottom + 40, gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <PressScale onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back" style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill }}>
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </PressScale>
        <View style={{ flex: 1 }}>
          <Text style={{ ...display, fontSize: 24, color: colors.text }}>{`${name} friends`}</Text>
          {list.data ? <Text style={{ fontSize: 13, color: colors.muted }}>{`${list.data.length} friends${mutual ? ` · ${mutual} mutual` : ''}`}</Text> : null}
        </View>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.fill, borderRadius: 12, paddingHorizontal: 12, height: 44 }}>
        <Ionicons name="search" size={17} color={colors.muted} />
        <TextInput value={q} onChangeText={setQ} placeholder="Search friends" placeholderTextColor={colors.muted} accessibilityLabel="Search friends" autoCorrect={false} style={{ flex: 1, fontSize: 17, color: colors.text }} />
      </View>

      {list.isLoading ? (
        <RowsSkeleton count={6} round />
      ) : rows.length === 0 ? (
        <EmptyState title={n ? 'No matches' : 'No friends to show'} body={n ? 'Try another name.' : 'You see friends lists only of people you are friends with.'} />
      ) : (
        <View style={{ backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden' }}>
          {rows.map((p, i) => {
            const isMe = p.id === me?.id;
            return (
              <PressScale key={p.id} haptic={false} onPress={() => router.push(`/friend/${isMe ? 'me' : p.id}`)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, paddingHorizontal: 16, borderTopWidth: i ? 0.5 : 0, borderTopColor: colors.sep }}>
                <Avatar initials={initials(p.displayName)} color={avatarColor(p.id)} uri={p.avatarUrl} size={44} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{isMe ? `${p.displayName} (you)` : p.displayName}</Text>
                  <Text numberOfLines={1} style={{ fontSize: 13, color: colors.muted }}>{`@${p.handle}${!self && myIds.has(p.id) ? ' · Your friend' : ''}`}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.muted} />
              </PressScale>
            );
          })}
        </View>
      )}
    </ScrollView>
    </KeyboardSafe>
  );
}
