import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { Text } from '@/components/Text';
import Animated, { FadeOut, LinearTransition } from 'react-native-reanimated';
import { ActionSheet } from '@/components/ActionSheet';
import { Avatar, EmptyState, PressScale } from '@/components/ui';
import { Refresher } from '@/components/Refresher';
import { useBlockActions, useBlocked } from '@/hooks/data';
import { useRefresh } from '@/hooks/refresh';
import { avatarColor, initials } from '@/lib/format';
import type { Profile } from '@/lib/types';
import { useTheme } from '@/theme';

export default function Blocked() {
  const { colors } = useTheme();
  const { data, isLoading } = useBlocked();
  const pull = useRefresh('blocked');
  const { unblock } = useBlockActions();
  const [target, setTarget] = useState<Profile | null>(null);
  const first = target?.displayName.split(' ')[0] ?? '';

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, paddingBottom: 8 }}>
        <View style={{ width: 60 }} />
        <Text style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>Blocked accounts</Text>
        <Pressable onPress={() => router.back()} style={{ minHeight: 44, width: 60, alignItems: 'flex-end', justifyContent: 'center' }}>
          <Text style={{ fontSize: 17, fontWeight: '600', color: colors.link }}>Done</Text>
        </Pressable>
      </View>
      <ScrollView refreshControl={<Refresher {...pull} />} contentContainerStyle={{ padding: 16, gap: 12 }}>
        {isLoading ? (
          <ActivityIndicator color={colors.muted} />
        ) : (data?.length ?? 0) === 0 ? (
          <EmptyState title="No blocked accounts" body="Block someone from the ••• menu on their profile." />
        ) : (
          <View style={{ backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden' }}>
            {data!.map((p) => (
              <Animated.View key={p.id} exiting={FadeOut} layout={LinearTransition} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, paddingHorizontal: 16, borderBottomWidth: 0.5, borderBottomColor: colors.sep }}>
                <Avatar initials={initials(p.displayName)} color={avatarColor(p.id)} uri={p.avatarUrl} size={44} />
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{p.displayName}</Text>
                  <Text style={{ fontSize: 13, color: colors.muted }}>{`@${p.handle}`}</Text>
                </View>
                <PressScale onPress={() => setTarget(p)} accessibilityRole="button" style={{ minHeight: 34, paddingHorizontal: 14, borderRadius: 8, justifyContent: 'center', backgroundColor: colors.fill }}>
                  <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text }}>Unblock</Text>
                </PressScale>
              </Animated.View>
            ))}
          </View>
        )}
      </ScrollView>
      <ActionSheet
        visible={!!target}
        onClose={() => setTarget(null)}
        options={
          target
            ? [
                {
                  label: `Unblock ${first}`,
                  icon: 'lock-open-outline',
                  onPress: () => unblock.mutate(target.id),
                  confirm: { title: `Unblock ${first}?`, message: `${first} will be able to find your profile and send you a friend request. They won't be told.`, action: 'Unblock' },
                },
              ]
            : []
        }
      />
    </View>
  );
}
