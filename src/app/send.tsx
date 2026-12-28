import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { KeyboardSafe, useKeyboardOpen } from '@/components/KeyboardSafe';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Poster } from '@/components/Poster';
import { Avatar, EmptyState, PressScale } from '@/components/ui';
import { Refresher } from '@/components/Refresher';
import { useFriends, useItemDetails, useRecommend } from '@/hooks/data';
import { useRefresh } from '@/hooks/refresh';
import { avatarColor, initials } from '@/lib/format';
import { categoryLabel, type Item, type Profile } from '@/lib/types';
import { TitlePicker } from '@/components/TitlePicker';
import { display, useTheme } from '@/theme';
import { DUR, ease, fade } from '@/theme/motion';

/** "Send to friends" sheet: pick any number of friends, add a note, send. */
export default function Send() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const kbOpen = useKeyboardOpen();
  const params = useLocalSearchParams<{ itemId?: string; to?: string }>();
  // Opened without a title: pick one first, from what you watched and read.
  const [chosen, setChosen] = useState<Item | null>(null);
  const itemId = params.itemId ?? chosen?.id ?? '';
  const details = useItemDetails(itemId);
  const friends = useFriends();
  const pull = useRefresh('friends', 'media', 'trending', 'item');
  const send = useRecommend();
  const [picked, setPicked] = useState<string[]>(params.to ? [params.to] : []);
  const [q, setQ] = useState('');
  const [note, setNote] = useState('');
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState('');
  const item = details.data?.item ?? chosen ?? undefined;

  const shown = useMemo(() => {
    const all = friends.data ?? [];
    const n = q.trim().toLowerCase();
    return n ? all.filter((f) => f.displayName.toLowerCase().includes(n) || f.handle.includes(n)) : all;
  }, [friends.data, q]);

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  const names = (ids: string[]) => {
    const first = (friends.data ?? []).filter((f) => ids.includes(f.id)).map((f) => f.displayName.split(' ')[0]);
    return first.length <= 2 ? first.join(' and ') : `${first[0]} and ${first.length - 1} others`;
  };

  const submit = () => {
    if (!item || !picked.length) return;
    setError('');
    send.mutate(
      { item, to: picked, message: note.trim() || undefined },
      {
        onSuccess: () => {
          if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          setSentTo(names(picked));
          setTimeout(() => router.back(), 1100);
        },
        onError: (e) => setError(e instanceof Error ? e.message : 'Could not send. Try again.'),
      },
    );
  };

  if (sentTo) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: 14 }}>
        <Animated.View entering={ZoomIn.duration(DUR.base).easing(ease)} style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="paper-plane" size={34} color={colors.onAccent} />
        </Animated.View>
        <Animated.Text entering={fade(120)} style={{ ...display, fontSize: 20, color: colors.text }}>{`Sent to ${sentTo}. It is in your chat.`}</Animated.Text>
      </View>
    );
  }

  if (!params.itemId && !chosen) {
    return (
      <ScrollView refreshControl={<Refresher {...pull} />} keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: insets.bottom + 30, gap: 14 }}>
        <View style={{ width: 36, height: 5, borderRadius: 3, backgroundColor: colors.sep, alignSelf: 'center' }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Pressable onPress={() => router.back()} accessibilityRole="button" style={{ minHeight: 44, minWidth: 60, justifyContent: 'center' }}>
            <Text style={{ fontSize: 17, color: colors.link }}>Cancel</Text>
          </Pressable>
          <Text style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>What to send?</Text>
          <View style={{ minWidth: 60 }} />
        </View>
        <TitlePicker onPick={setChosen} />
      </ScrollView>
    );
  }

  return (
    <KeyboardSafe style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingHorizontal: 16, paddingTop: 8, gap: 14 }}>
        <View style={{ width: 36, height: 5, borderRadius: 3, backgroundColor: colors.sep, alignSelf: 'center' }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Pressable onPress={() => router.back()} style={{ minHeight: 44, minWidth: 60, justifyContent: 'center' }}>
            <Text style={{ fontSize: 17, color: colors.link }}>Cancel</Text>
          </Pressable>
          <Text style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>Send to friends</Text>
          <View style={{ minWidth: 60 }} />
        </View>
        {item ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: 14, padding: 10 }}>
            <Poster item={item} width={44} height={62} radius={6} />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{item.title}</Text>
              <Text numberOfLines={1} style={{ fontSize: 13, color: colors.muted }}>{[categoryLabel[item.category], item.subtitle].filter(Boolean).join(' · ')}</Text>
            </View>
            {chosen ? (
              <PressScale onPress={() => setChosen(null)} accessibilityRole="button" style={{ minHeight: 36, justifyContent: 'center', paddingHorizontal: 6 }}>
                <Text style={{ fontSize: 15, color: colors.link }}>Change</Text>
              </PressScale>
            ) : null}
          </View>
        ) : (
          <ActivityIndicator color={colors.muted} />
        )}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.fill, borderRadius: 12, paddingHorizontal: 12, height: 40 }}>
          <Ionicons name="search" size={17} color={colors.muted} />
          <TextInput value={q} onChangeText={setQ} placeholder="Search friends" placeholderTextColor={colors.muted} autoCorrect={false} style={{ flex: 1, fontSize: 16, color: colors.text }} />
        </View>
      </View>

      <ScrollView refreshControl={<Refresher {...pull} />} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, flexDirection: 'row', flexWrap: 'wrap', rowGap: 18 }}>
        {friends.isLoading ? (
          <ActivityIndicator color={colors.muted} style={{ flex: 1 }} />
        ) : (friends.data?.length ?? 0) === 0 ? (
          <View style={{ flex: 1 }}>
            <EmptyState title="No friends yet" body="Add friends from Search, then send them picks." />
          </View>
        ) : (
          shown.map((f) => <FriendTile key={f.id} friend={f} on={picked.includes(f.id)} onPress={() => toggle(f.id)} />)
        )}
      </ScrollView>

      <View style={{ padding: 16, paddingBottom: (kbOpen ? 0 : insets.bottom) + 12, gap: 10, borderTopWidth: 0.5, borderTopColor: colors.sep, backgroundColor: colors.bg }}>
        {picked.length > 0 ? (
          <Animated.View entering={FadeIn.duration(200)}>
            <TextInput value={note} onChangeText={setNote} placeholder="Write a message (optional)" placeholderTextColor={colors.muted} maxLength={300} style={{ minHeight: 44, borderRadius: 12, paddingHorizontal: 14, fontSize: 16, color: colors.text, backgroundColor: colors.card }} />
          </Animated.View>
        ) : null}
        {error ? <Text style={{ color: colors.accent, fontSize: 14, textAlign: 'center' }}>{error}</Text> : null}
        <PressScale onPress={submit} disabled={!picked.length || send.isPending || !item} accessibilityRole="button" style={{ minHeight: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, opacity: picked.length ? 1 : 0.45 }}>
          {send.isPending ? (
            <ActivityIndicator color={colors.onAccent} />
          ) : (
            <Text style={{ fontSize: 17, fontWeight: '700', color: colors.onAccent }}>{picked.length ? `Send to ${picked.length} ${picked.length === 1 ? 'friend' : 'friends'}` : 'Pick friends'}</Text>
          )}
        </PressScale>
      </View>
    </KeyboardSafe>
  );
}

function FriendTile({ friend, on, onPress }: { friend: Profile; on: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <PressScale onPress={onPress} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={friend.displayName} style={{ width: '25%', alignItems: 'center', gap: 6 }}>
      <View>
        <View style={{ borderRadius: 34, borderWidth: 2.5, borderColor: on ? colors.accent : 'transparent', padding: 2 }}>
          <Avatar initials={initials(friend.displayName)} color={avatarColor(friend.id)} uri={friend.avatarUrl} size={56} />
        </View>
        {on ? (
          <Animated.View entering={FadeIn.duration(DUR.fast)} style={{ position: 'absolute', right: -2, bottom: -2, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.accent, borderWidth: 2, borderColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="checkmark" size={14} color={colors.onAccent} />
          </Animated.View>
        ) : null}
      </View>
      <Text numberOfLines={1} style={{ fontSize: 12, color: on ? colors.text : colors.muted, fontWeight: on ? '600' : '400' }}>{friend.displayName.split(' ')[0]}</Text>
    </PressScale>
  );
}
