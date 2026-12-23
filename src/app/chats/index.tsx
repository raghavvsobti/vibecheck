import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { FlatList, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChatAvatar, chatTitle } from '@/components/ChatBits';
import { Text } from '@/components/Text';
import { EmptyState, PressScale, RetryButton } from '@/components/ui';
import { Refresher } from '@/components/Refresher';
import { useChats } from '@/hooks/data';
import { useRefresh } from '@/hooks/refresh';
import { timeAgo } from '@/lib/format';
import type { Chat } from '@/lib/types';
import { display, ink, useTheme } from '@/theme';

function Row({ chat }: { chat: Chat }) {
  const { colors } = useTheme();
  const fresh = chat.unread > 0;
  const who = chat.lastSenderId && chat.isGroup ? chat.members.find((m) => m.id === chat.lastSenderId)?.displayName.split(' ')[0] : undefined;
  const mine = !!chat.lastSenderId && !chat.members.some((m) => m.id === chat.lastSenderId);
  const preview = chat.lastText ? `${mine ? 'You: ' : who ? `${who}: ` : ''}${chat.lastText}` : chat.isGroup ? 'Group started. Say hi.' : 'Say hi.';
  return (
    <PressScale haptic={false} onPress={() => router.push(`/chats/${chat.id}`)} accessibilityRole="button" accessibilityLabel={`${chatTitle(chat)}${fresh ? `, ${chat.unread} new` : ''}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10 }}>
      <ChatAvatar chat={chat} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text numberOfLines={1} style={{ fontSize: 17, fontWeight: fresh ? '700' : '600', color: colors.text }}>{chatTitle(chat)}</Text>
        <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: fresh ? '600' : '400', color: fresh ? colors.text : colors.muted }}>{preview}</Text>
      </View>
      <View style={{ alignItems: 'flex-end', gap: 6 }}>
        {chat.lastText ? <Text style={{ fontSize: 12, color: colors.muted }}>{timeAgo(chat.lastAt)}</Text> : null}
        {fresh ? (
          <View style={{ minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 6, backgroundColor: ink.magenta, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 12, fontWeight: '800', color: '#FFFFFF' }}>{chat.unread > 99 ? '99+' : chat.unread}</Text>
          </View>
        ) : null}
      </View>
    </PressScale>
  );
}

/** Your direct chats and groups, newest first. */
export default function Chats() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const chats = useChats(true);
  const pull = useRefresh('chats');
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
        data={chats.data ?? []}
        keyExtractor={(c) => c.id}
        renderItem={({ item }) => <Row chat={item} />}
        refreshControl={<Refresher {...pull} />}
        contentContainerStyle={{ paddingTop: 6, paddingBottom: insets.bottom + 24 }}
        ListEmptyComponent={
          chats.isLoading ? undefined : chats.isError ? (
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
    </View>
  );
}
