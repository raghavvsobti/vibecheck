import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Text, TextInput } from '@/components/Text';
import { KeyboardSafe } from '@/components/KeyboardSafe';
import { Avatar, EmptyState, PressScale, SectionLabel } from '@/components/ui';
import { Refresher } from '@/components/Refresher';
import { useFriends } from '@/hooks/data';
import { useRefresh } from '@/hooks/refresh';
import { avatarColor, initials } from '@/lib/format';
import { pickGroupPhoto } from '@/lib/groupPhoto';
import { repo } from '@/lib/repo';
import { useTheme } from '@/theme';

/** Pick one friend to message, or several to start a group. */
export default function NewChat() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const friends = useFriends();
  const pull = useRefresh('friends', 'chats');
  const [picked, setPicked] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [photo, setPhoto] = useState<{ uri: string; mimeType: string } | null>(null);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const group = picked.length > 1;
  const canGo = picked.length === 1 || (group && !!name.trim());
  const hint = !picked.length ? 'Pick one friend to message, or more for a group.' : group && !name.trim() ? 'Name the group.' : '';
  const list = (friends.data ?? []).filter((f) => !q.trim() || f.displayName.toLowerCase().includes(q.trim().toLowerCase()) || f.handle.includes(q.trim().toLowerCase()));

  const go = async () => {
    if (!canGo || busy) return;
    setBusy(true);
    setError('');
    try {
      const id = group ? await repo.createGroup(name.trim(), picked) : await repo.openDm(picked[0]);
      // The group is there either way. A photo that fails is easy to add later.
      if (group && photo) await repo.setGroupPhoto(id, photo).catch(() => {});
      qc.invalidateQueries({ queryKey: ['chats'] });
      router.replace(`/chats/${id}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start the chat. Try again.');
      setBusy(false);
    }
  };

  return (
    <KeyboardSafe style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingHorizontal: 16, paddingTop: 8, gap: 12 }}>
        <View style={{ width: 36, height: 5, borderRadius: 3, backgroundColor: colors.sep, alignSelf: 'center' }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Pressable onPress={() => router.back()} accessibilityRole="button" style={{ minHeight: 44, minWidth: 70, justifyContent: 'center' }}>
            <Text style={{ fontSize: 17, color: colors.link }}>Cancel</Text>
          </Pressable>
          <Text style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>{group ? 'New group' : 'New chat'}</Text>
          <Pressable onPress={go} disabled={!canGo || busy} accessibilityRole="button" style={{ minHeight: 44, minWidth: 70, alignItems: 'flex-end', justifyContent: 'center' }}>
            {busy ? <ActivityIndicator color={colors.link} /> : <Text style={{ fontSize: 17, fontWeight: '700', color: canGo ? colors.link : colors.muted }}>{group ? 'Create' : 'Chat'}</Text>}
          </Pressable>
        </View>
        {group ? (
          <View style={{ gap: 8 }}>
            <SectionLabel>Group name</SectionLabel>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <PressScale onPress={() => pickGroupPhoto().then((p) => p && setPhoto(p), () => setError('That photo did not open. Try another one.'))} accessibilityRole="button" accessibilityLabel={photo ? 'Change group photo' : 'Add a group photo'} style={{ width: 56, height: 56, borderRadius: 28, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card }}>
              {photo ? <Image source={{ uri: photo.uri }} style={{ width: 56, height: 56 }} contentFit="cover" /> : <Ionicons name="camera-outline" size={24} color={colors.text} />}
            </PressScale>
            <TextInput value={name} onChangeText={setName} placeholder="Weekend plans" placeholderTextColor={colors.muted} maxLength={60} accessibilityLabel="Group name" style={{ flex: 1, fontSize: 17, color: colors.text, backgroundColor: colors.card, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12 }} />
            </View>
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.card, borderRadius: 12, paddingHorizontal: 12 }}>
          <Ionicons name="search" size={18} color={colors.muted} />
          <TextInput value={q} onChangeText={setQ} placeholder="Search friends" placeholderTextColor={colors.muted} autoCapitalize="none" autoCorrect={false} accessibilityLabel="Search friends" style={{ flex: 1, fontSize: 16, color: colors.text, paddingVertical: 11 }} />
        </View>
        {hint || error ? <Text style={{ fontSize: 14, color: error ? colors.accent : colors.muted }}>{error || hint}</Text> : null}
      </View>
      <ScrollView refreshControl={<Refresher {...pull} />} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: 8, paddingBottom: insets.bottom + 32 }}>
        {(friends.data?.length ?? 0) === 0 && !friends.isLoading ? <EmptyState title="No friends yet" body="Add friends from Search. Then message them here." /> : null}
        {list.map((f) => {
          const on = picked.includes(f.id);
          return (
            <PressScale key={f.id} haptic={false} onPress={() => setPicked((p) => (on ? p.filter((x) => x !== f.id) : [...p, f.id]))} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={f.displayName} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 8 }}>
              <Avatar initials={initials(f.displayName)} color={avatarColor(f.id)} uri={f.avatarUrl} size={46} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{f.displayName}</Text>
                <Text numberOfLines={1} style={{ fontSize: 14, color: colors.muted }}>{`@${f.handle}`}</Text>
              </View>
              <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.accent : 'transparent', borderWidth: on ? 0 : 2, borderColor: colors.sep }}>
                {on ? <Ionicons name="checkmark" size={17} color={colors.onAccent} /> : null}
              </View>
            </PressScale>
          );
        })}
      </ScrollView>
    </KeyboardSafe>
  );
}
