import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
import { router, useIsFocused } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActionSheet } from '@/components/ActionSheet';
import { clock, dayOf } from '@/components/chat/format';
import { Ticks, tickWords } from '@/components/chat/Ticks';
import { ChatAvatar, chatTitle } from '@/components/ChatBits';
import { Refresher } from '@/components/Refresher';
import { Text, TextInput } from '@/components/Text';
import { EmptyState, PressScale, RetryButton } from '@/components/ui';
import { useChats, useFriendsSeen } from '@/hooks/data';
import { useRefresh } from '@/hooks/refresh';
import { isWhole, loadMessages, tickOf, useTyping } from '@/lib/chatLive';
import { draftOf } from '@/lib/chatStore';
import { GONE } from '@/lib/chatText';
import { tell } from '@/lib/dialog';
import { repo } from '@/lib/repo';
import type { Chat, Seen } from '@/lib/types';
import { display, ink, useTheme } from '@/theme';

/** Today the clock, then the day. */
const listTime = (iso: string) => {
  const d = dayOf(iso);
  return d === 'Today' ? clock(iso) : d;
};

function Row({ chat, seen, onHold }: { chat: Chat; seen?: Seen; onHold: (c: Chat) => void }) {
  const { colors } = useTheme();
  const typists = useTyping(chat.id);
  const fresh = chat.unread > 0;
  const who = chat.lastSenderId && chat.isGroup ? chat.members.find((m) => m.id === chat.lastSenderId)?.displayName.split(' ')[0] : undefined;
  const mine = !!chat.lastSenderId && !chat.members.some((m) => m.id === chat.lastSenderId);
  const tick = mine && chat.lastText && chat.lastText !== GONE ? tickOf({ createdAt: chat.lastAt }, chat.receipts) : null;
  const typing = typists.length ? (chat.isGroup ? `${chat.members.find((m) => m.id === typists[0])?.displayName.split(' ')[0] ?? 'Someone'} is typing…` : 'typing…') : null;
  // What you wrote and did not send yet.
  const draft = typing || fresh ? '' : draftOf(chat.id);
  const preview = typing ?? (draft ? `Draft: ${draft}` : null) ?? (chat.lastText ? `${who ? `${who}: ` : ''}${chat.lastText}` : chat.isGroup ? 'Group started. Say hi.' : 'Say hi.');
  return (
    <PressScale haptic={false} onPress={() => router.push(`/chats/${chat.id}`)} onLongPress={() => onHold(chat)} accessibilityRole="button" accessibilityHint="Hold to pin or mute" accessibilityLabel={`${chatTitle(chat)}${fresh ? `, ${chat.unread} new` : ''}${seen?.online ? ', online' : ''}, ${tick ? `${tickWords[tick]}: ` : ''}${preview}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 }}>
      <View>
        <ChatAvatar chat={chat} />
        {seen?.online && !chat.isGroup ? <View style={{ position: 'absolute', right: 0, bottom: 0, width: 15, height: 15, borderRadius: 8, borderWidth: 2.5, borderColor: colors.bg, backgroundColor: '#22C55E' }} /> : null}
      </View>
      <View style={{ flex: 1, gap: 3 }}>
        <Text numberOfLines={1} style={{ fontSize: 17, fontWeight: fresh ? '700' : '600', color: colors.text }}>{chatTitle(chat)}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          {tick && !typing && !draft ? <Ticks tick={tick} on={colors.bg} color={colors.muted} size={17} /> : null}
          <Text numberOfLines={1} style={{ flex: 1, fontSize: 15, fontWeight: fresh || typing ? '600' : '400', color: typing ? colors.ok : draft ? colors.link : fresh ? colors.text : colors.muted }}>{preview}</Text>
        </View>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 5 }}>
        {chat.lastText ? <Text style={{ fontSize: 12, color: fresh ? colors.link : colors.muted }}>{listTime(chat.lastAt)}</Text> : null}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 20 }}>
          {chat.muted ? <Ionicons name="notifications-off" size={15} color={colors.muted} accessibilityLabel="Muted" /> : null}
          {chat.pinned ? <Ionicons name="pin" size={15} color={colors.muted} accessibilityLabel="Pinned" /> : null}
          {chat.mentioned && fresh ? (
            <View accessibilityLabel="You were mentioned" style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: ink.magenta, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 12, lineHeight: 16, fontWeight: '800', color: '#FFFFFF' }}>@</Text>
            </View>
          ) : null}
          {fresh ? (
            <View style={{ minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, backgroundColor: chat.muted ? colors.muted : ink.magenta, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 12, fontWeight: '800', color: '#FFFFFF' }}>{chat.unread > 99 ? '99+' : chat.unread}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </PressScale>
  );
}

/** Your direct chats and groups, newest first. */
export default function Chats() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const chats = useChats(true);
  const pull = useRefresh('chats', 'seen');
  const seen = useFriendsSeen();
  const qc = useQueryClient();
  const [q, setQ] = useState('');
  const [held, setHeld] = useState<Chat | null>(null);
  const [open, setOpen] = useState(false);
  const words = q.trim().toLowerCase();
  const list = (chats.data ?? []).filter((c) => !words || chatTitle(c).toLowerCase().includes(words) || c.members.some((m) => m.displayName.toLowerCase().includes(words)) || c.lastText?.toLowerCase().includes(words));
  // Coming back from a chat shows its draft. Opening one of the top chats takes no wait.
  const focused = useIsFocused();
  const top = (chats.data ?? []).slice(0, 5).map((c) => c.id).join();
  useEffect(() => {
    if (focused) top.split(',').filter(Boolean).forEach((id) => { if (!isWhole(id)) qc.prefetchQuery({ queryKey: ['messages', id], queryFn: () => loadMessages(qc, id) }); });
  }, [focused, top, qc]);
  const change = (p: Promise<unknown>) => p.catch(() => tell('That did not work', 'Check your connection and try again.')).finally(() => qc.invalidateQueries({ queryKey: ['chats'] }));
  const hold = useCallback((c: Chat) => {
    setHeld(c);
    setOpen(true);
  }, []);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
      <View style={{ height: 52, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 8 }}>
        <PressScale onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="chevron-back" size={26} color={colors.text} />
        </PressScale>
        <Text accessibilityRole="header" style={{ ...display, flex: 1, fontSize: 25, letterSpacing: -0.6, color: colors.text }}>Chats</Text>
        <PressScale onPress={() => router.push('/chats/new')} accessibilityRole="button" accessibilityLabel="New chat or group" style={{ minHeight: 40, paddingHorizontal: 14, borderRadius: 20, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.accent, marginRight: 8 }}>
          <Ionicons name="create-outline" size={18} color={colors.onAccent} />
          <Text style={{ fontSize: 15, fontWeight: '800', color: colors.onAccent }}>New</Text>
        </PressScale>
      </View>
      <FlatList
        data={list}
        extraData={focused}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          (chats.data?.length ?? 0) > 4 ? (
            <View style={{ paddingHorizontal: 16, paddingBottom: 6 }}>
              <TextInput value={q} onChangeText={setQ} placeholder="Search chats" placeholderTextColor={colors.muted} accessibilityLabel="Search chats" style={{ height: 42, borderRadius: 21, paddingHorizontal: 16, fontSize: 16, color: colors.text, backgroundColor: colors.card }} />
            </View>
          ) : undefined
        }
        keyExtractor={(c) => c.id}
        renderItem={({ item }) => <Row chat={item} seen={item.isGroup ? undefined : seen.data?.[item.members[0]?.id]} onHold={hold} />}
        refreshControl={<Refresher {...pull} />}
        contentContainerStyle={{ paddingTop: 6, paddingBottom: insets.bottom + 24 }}
        ListEmptyComponent={
          chats.isLoading ? undefined : words ? (
            <EmptyState title="No chat found" body="Try a friend's name." />
          ) : chats.isError ? (
            <EmptyState title="Chats did not load" body="Check your connection." action={<RetryButton onPress={() => chats.refetch()} />} />
          ) : (
            <EmptyState
              title="No chats yet"
              body="Message a friend or start a group to plan what to watch, eat or do."
              action={
                <PressScale onPress={() => router.push('/chats/new')} accessibilityRole="button" style={{ minHeight: 48, paddingHorizontal: 22, borderRadius: 24, justifyContent: 'center', backgroundColor: colors.accent, marginTop: 8 }}>
                  <Text style={{ fontSize: 16, fontWeight: '800', color: colors.onAccent }}>Start a chat</Text>
                </PressScale>
              }
            />
          )
        }
      />
      <ActionSheet
        visible={open}
        onClose={() => setOpen(false)}
        header={held ? <Text numberOfLines={1} style={{ ...display, fontSize: 18, color: colors.text, textAlign: 'center' }}>{chatTitle(held)}</Text> : undefined}
        options={
          held
            ? [
                { label: held.pinned ? 'Unpin' : 'Pin to top', icon: 'pin-outline', onPress: () => change(repo.setChatPrefs(held.id, { pinned: !held.pinned })) },
                { label: held.muted ? 'Unmute' : 'Mute', icon: held.muted ? 'notifications-outline' : 'notifications-off-outline', onPress: () => change(repo.setChatPrefs(held.id, { muted: !held.muted })) },
                ...(held.unread ? [{ label: 'Mark as read', icon: 'checkmark-done-outline' as const, onPress: () => change(repo.markRead(held.id)) }] : []),
                held.isGroup
                  ? { label: 'Leave group', icon: 'exit-outline', destructive: true, onPress: () => change(repo.leaveChat(held.id)), confirm: { title: 'Leave this group?', message: 'You stop getting its messages. A member can add you back.', action: 'Leave' } }
                  : { label: 'Delete chat for me', icon: 'trash-outline', destructive: true, onPress: () => change(repo.leaveChat(held.id)), confirm: { title: 'Delete this chat?', message: 'It leaves your list. Your friend keeps their copy.', action: 'Delete' } },
              ]
            : []
        }
      />
    </View>
  );
}
