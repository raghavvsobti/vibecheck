import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';
import { Poster } from '../Poster';
import { Text } from '../Text';
import { PressScale } from '../ui';
import { useAllHistory } from '@/hooks/data';
import { longAgo, throwback } from '@/lib/home';
import { display, useTheme } from '@/theme';

/** Something you loved a while back, one per day. A nudge to pass it on to a friend. */
export function Throwback({ enabled }: { enabled: boolean }) {
  const { colors } = useTheme();
  const mine = useAllHistory('me', enabled);
  const c = useMemo(() => (mine.isLoading ? null : throwback(mine.data)), [mine.isLoading, mine.data]);
  if (!c) return null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: 22, padding: 12 }}>
      <PressScale haptic={false} onPress={() => router.push(`/item/${c.item.id}`)} accessibilityRole="button" accessibilityLabel={`${c.item.title}, open details`} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Poster item={c.item} width={48} height={66} radius={10} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ fontSize: 13, fontWeight: '700', color: colors.muted }}>{`Throwback, ${longAgo(c.doneOn ?? c.createdAt)}`}</Text>
          <Text numberOfLines={1} style={{ ...display, fontSize: 19, color: colors.text }}>{c.item.title}</Text>
          <Text numberOfLines={1} style={{ fontSize: 13, color: colors.muted }}>You loved it. Who should try it?</Text>
        </View>
      </PressScale>
      <PressScale onPress={() => router.push({ pathname: '/send', params: { itemId: c.item.id } })} accessibilityRole="button" accessibilityLabel={`Send ${c.item.title} to a friend`} style={{ width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent }}>
        <Ionicons name="paper-plane" size={19} color={colors.onAccent} />
      </PressScale>
    </View>
  );
}
