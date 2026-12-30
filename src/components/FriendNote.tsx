import { ReportButton } from '@/components/ReportButton';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import { Avatar, PressScale } from '@/components/ui';
import { useActivity } from '@/hooks/data';
import { avatarColor, initials, timeAgo } from '@/lib/format';
import { tell } from '@/lib/dialog';
import { repo } from '@/lib/repo';
import type { Item, Profile } from '@/lib/types';
import { useTheme } from '@/theme';

/** What a friend wrote, in full. Only something very long starts folded. */
export function FriendNote({ text, tint }: { text: string; tint?: string }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const long = text.length > 320;
  return (
    <View style={{ alignSelf: 'stretch', backgroundColor: tint ?? colors.fill, borderRadius: 16, borderTopLeftRadius: 5, paddingHorizontal: 14, paddingVertical: 10 }}>
      <Text selectable numberOfLines={long && !open ? 7 : undefined} style={{ fontSize: 15, lineHeight: 21, color: colors.text }}>{text}</Text>
      {long ? (
        <PressScale haptic={false} onPress={() => setOpen((o) => !o)} accessibilityRole="button" style={{ alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center' }}>
          <Text style={{ fontSize: 14, fontWeight: '700', color: colors.link }}>{open ? 'Less' : 'Read all'}</Text>
        </PressScale>
      ) : null}
    </View>
  );
}

/** Opens your chat with the friend, with the title already in the text field. */
export function ReplyButton({ to, item }: { to: Profile; item: Item }) {
  const { colors } = useTheme();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const reply = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const id = await repo.openDm(to.id);
      qc.invalidateQueries({ queryKey: ['chats'] });
      router.push({ pathname: '/chats/[id]', params: { id, draft: `${item.title}: ` } });
    } catch (e) {
      tell('The chat did not open', e instanceof Error ? e.message : 'Check your connection and try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <PressScale onPress={reply} disabled={busy} accessibilityRole="button" accessibilityLabel={`Reply to ${to.displayName}`} hitSlop={4} style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: 20, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.fill, opacity: busy ? 0.6 : 1 }}>
      <Ionicons name="chatbubble-outline" size={16} color={colors.text} />
      <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>Reply</Text>
    </PressScale>
  );
}

/** On a title's page: who sent it to you, and what they wrote. */
export function SentToYou({ item }: { item: Item }) {
  const { colors } = useTheme();
  const { data } = useActivity();
  const picks = (data ?? []).flatMap((e) => (e.type === 'rec' && e.item.id === item.id ? [e] : []));
  if (!picks.length) return null;
  return (
    <View style={{ backgroundColor: colors.card, borderRadius: 26, padding: 16, gap: 18 }}>
      {picks.map((e) => (
        <View key={e.id} style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <PressScale haptic={false} onPress={() => router.push(`/friend/${e.from.id}`)} accessibilityRole="button" accessibilityLabel={`${e.from.displayName}, open profile`}>
              <Avatar initials={initials(e.from.displayName)} color={avatarColor(e.from.id)} uri={e.from.avatarUrl} size={40} />
            </PressScale>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>{`${e.from.displayName.split(' ')[0]} sent you this`}</Text>
              <Text style={{ fontSize: 13, color: colors.muted }}>{timeAgo(e.createdAt)}</Text>
            </View>
            <ReplyButton to={e.from} item={item} />
            <ReportButton kind="recommendation" id={e.id} owner={e.from.id} compact />
          </View>
          {e.message ? <FriendNote text={e.message} /> : null}
        </View>
      ))}
    </View>
  );
}
