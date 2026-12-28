import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
import { Link, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Platform, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActionSheet, type SheetOption } from '@/components/ActionSheet';
import { ChatAvatar, chatTitle } from '@/components/ChatBits';
import { Poster } from '@/components/Poster';
import { Text, TextInput } from '@/components/Text';
import { KeyboardSafe, useKeyboardOpen } from '@/components/KeyboardSafe';
import { TitlePicker } from '@/components/TitlePicker';
import { Avatar, EmptyState, PressScale } from '@/components/ui';
import { useChats, useFriends, useMessages, useSendMessage } from '@/hooks/data';
import { avatarColor, initials } from '@/lib/format';
import { newId } from '@/lib/chatLive';
import { repo } from '@/lib/repo';
import { categoryLabel, type Message } from '@/lib/types';
import { display, useTheme } from '@/theme';

const clock = (iso: string) => {
  const d = new Date(iso);
  return `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
};
const dayOf = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const diff = Math.round((new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86400000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
};

function Bubble({ m, showName, showFace, startsDay }: { m: Message; showName: boolean; showFace: boolean; startsDay: boolean }) {
  const { colors } = useTheme();
  const tail = m.mine ? { borderBottomRightRadius: 6 } : { borderBottomLeftRadius: 6 };
  return (
    <View>
      {startsDay ? <Text style={{ alignSelf: 'center', fontSize: 12, fontWeight: '600', color: colors.muted, marginTop: 14, marginBottom: 6 }}>{dayOf(m.createdAt)}</Text> : null}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, justifyContent: m.mine ? 'flex-end' : 'flex-start', paddingHorizontal: 12, marginTop: showName ? 10 : 3 }}>
        {!m.mine ? (
          <View style={{ width: 28 }}>{showFace ? <Avatar initials={initials(m.sender.displayName)} color={avatarColor(m.sender.id)} uri={m.sender.avatarUrl} size={28} /> : null}</View>
        ) : null}
        <View style={{ maxWidth: '78%', gap: 3, alignItems: m.mine ? 'flex-end' : 'flex-start' }}>
          {showName ? <Text style={{ fontSize: 12, fontWeight: '600', color: colors.muted, paddingHorizontal: 6 }}>{m.sender.displayName.split(' ')[0]}</Text> : null}
          {m.item ? (
            <Link href={`/item/${m.item.id}`} asChild>
              <PressScale haptic={false} accessibilityLabel={`${m.item.title}, open details`} style={{ width: 220, borderRadius: 18, overflow: 'hidden', backgroundColor: colors.card }}>
                <Poster item={m.item} height={124} radius={0} backdrop />
                <View style={{ padding: 10, gap: 1 }}>
                  <Text numberOfLines={1} style={{ ...display, fontSize: 17, color: colors.text }}>{m.item.title}</Text>
                  <Text numberOfLines={1} style={{ fontSize: 13, color: colors.muted }}>{[categoryLabel[m.item.category], m.item.subtitle].filter(Boolean).join(', ')}</Text>
                </View>
              </PressScale>
            </Link>
          ) : null}
          {m.body ? (
            <View accessible accessibilityLabel={`${m.mine ? 'You' : m.sender.displayName}: ${m.body}, ${clock(m.createdAt)}`} style={[{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 20, backgroundColor: m.mine ? colors.accent : colors.card }, tail]}>
              <Text selectable style={{ fontSize: 16, lineHeight: 21, color: m.mine ? colors.onAccent : colors.text }}>{m.body}</Text>
            </View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

/** One conversation: a friend or a group. Newest message at the bottom. */
export default function ChatScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const kbOpen = useKeyboardOpen();
  const qc = useQueryClient();
  const { id, draft } = useLocalSearchParams<{ id: string; draft?: string }>();
  const chats = useChats();
  const chat = chats.data?.find((c) => c.id === id);
  const messages = useMessages(id);
  const send = useSendMessage(id);
  const friends = useFriends();
  const [text, setText] = useState(draft ?? '');
  const [menu, setMenu] = useState(false);
  const [adding, setAdding] = useState(false);
  const [picking, setPicking] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [newName, setNewName] = useState('');
  const [error, setError] = useState('');

  // Opening the chat, and each new message while it is open, counts as read.
  const count = messages.data?.length ?? 0;
  useEffect(() => {
    if (!id || !messages.data) return;
    repo.markRead(id).then(() => qc.invalidateQueries({ queryKey: ['chats'] })).catch(() => {});
  }, [id, count, qc, messages.data]);

  const rows = useMemo(() => [...(messages.data ?? [])].reverse(), [messages.data]);
  const submit = () => {
    const body = text.trim();
    if (!body) return;
    setText('');
    setError('');
    send.mutate({ body, id: newId() }, { onError: (e) => { setText(body); setError(e.message || 'Not sent. Try again.'); } });
  };
  const run = (p: Promise<unknown>, after?: () => void) => {
    setError('');
    p.then(() => {
      qc.invalidateQueries({ queryKey: ['chats'] });
      after?.();
    }).catch((e) => setError(e instanceof Error ? e.message : 'That did not work. Try again.'));
  };

  const outside = (friends.data ?? []).filter((f) => !chat?.members.some((m) => m.id === f.id));
  const options: SheetOption[] = chat?.isGroup
    ? [
        { label: 'Add a friend', icon: 'person-add-outline', onPress: () => setAdding(true) },
        { label: 'Rename group', icon: 'pencil-outline', onPress: () => { setNewName(chat.name ?? ''); setRenaming(true); } },
        { label: 'Leave group', icon: 'exit-outline', destructive: true, onPress: () => run(repo.leaveChat(id), () => router.back()), confirm: { title: 'Leave this group?', message: 'You stop getting its messages. A member can add you back.', action: 'Leave' } },
      ]
    : [
        ...(chat?.members[0] ? [{ label: 'Blend: what to do together', icon: 'color-filter-outline' as const, onPress: () => router.push(`/blend/${chat.members[0].id}`) }] : []),
        ...(chat?.members[0] ? [{ label: 'Open profile', icon: 'person-outline' as const, onPress: () => router.push(`/friend/${chat.members[0].id}`) }] : []),
        { label: 'Delete chat for me', icon: 'trash-outline', destructive: true, onPress: () => run(repo.leaveChat(id), () => router.back()), confirm: { title: 'Delete this chat?', message: 'It leaves your list. Your friend keeps their copy.', action: 'Delete' } },
      ];

  return (
    <KeyboardSafe style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top }}>
      <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 8, borderBottomWidth: 0.5, borderBottomColor: colors.sep }}>
        <PressScale onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="chevron-back" size={26} color={colors.text} />
        </PressScale>
        {chat ? <ChatAvatar chat={chat} size={36} /> : null}
        <View style={{ flex: 1, paddingLeft: 6 }}>
          <Text numberOfLines={1} accessibilityRole="header" style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>{chat ? chatTitle(chat) : 'Chat'}</Text>
          {chat?.isGroup ? <Text numberOfLines={1} style={{ fontSize: 13, color: colors.muted }}>{`${chat.members.length + 1} people`}</Text> : null}
        </View>
        <PressScale onPress={() => setMenu(true)} accessibilityRole="button" accessibilityLabel="Chat options" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="ellipsis-horizontal" size={22} color={colors.text} />
        </PressScale>
      </View>

      <FlatList
        inverted
        data={rows}
        keyExtractor={(m) => m.id}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingVertical: 10 }}
        renderItem={({ item, index }) => {
          // The list is upside down: the next index is the older message.
          const older = rows[index + 1];
          const newer = rows[index - 1];
          const startsDay = !older || dayOf(older.createdAt) !== dayOf(item.createdAt);
          const firstOfRun = !older || older.sender.id !== item.sender.id || startsDay;
          const lastOfRun = !newer || newer.sender.id !== item.sender.id || dayOf(newer.createdAt) !== dayOf(item.createdAt);
          return <Bubble m={item} startsDay={startsDay} showName={!!chat?.isGroup && !item.mine && firstOfRun} showFace={lastOfRun} />;
        }}
        ListEmptyComponent={
          <View style={{ transform: [{ scaleY: -1 }] }}>
            {messages.isLoading ? <ActivityIndicator color={colors.muted} style={{ marginTop: 40 }} /> : messages.isError ? <EmptyState title="Messages did not load" body="Check your connection. It keeps trying." /> : <EmptyState title="Nothing here yet" body="Say hi, or tap + to send a movie, a place or a book." />}
          </View>
        }
      />

      {messages.data && (messages.isError || messages.failureCount > 0) ? <Text accessibilityLiveRegion="polite" style={{ fontSize: 13, color: colors.muted, textAlign: 'center', paddingBottom: 4 }}>Slow connection. Trying again.</Text> : null}
      {error ? <Text style={{ fontSize: 13, color: colors.accent, paddingHorizontal: 16, paddingBottom: 4 }}>{error}</Text> : null}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 10, paddingTop: 8, paddingBottom: (kbOpen ? 0 : insets.bottom) + 8 }}>
        <PressScale onPress={() => setPicking(true)} accessibilityRole="button" accessibilityLabel="Send a pick" style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card }}>
          <Ionicons name="add" size={24} color={colors.text} />
        </PressScale>
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Message"
          placeholderTextColor={colors.muted}
          autoFocus={!!draft}
          multiline
          maxLength={2000}
          accessibilityLabel="Message"
          // On a computer, Enter sends and Shift+Enter starts a new line.
          onKeyPress={(e) => {
            const k = e.nativeEvent as { key?: string; shiftKey?: boolean };
            if (Platform.OS === 'web' && k.key === 'Enter' && !k.shiftKey) {
              (e as unknown as { preventDefault?: () => void }).preventDefault?.();
              submit();
            }
          }}
          style={{ flex: 1, minHeight: 44, maxHeight: 120, fontSize: 16, color: colors.text, backgroundColor: colors.card, borderRadius: 22, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11 }}
        />
        {text.trim() ? (
          <Animated.View entering={FadeInDown.duration(140)}>
            <PressScale onPress={submit} accessibilityRole="button" accessibilityLabel="Send" style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent }}>
              <Ionicons name="arrow-up" size={22} color={colors.onAccent} />
            </PressScale>
          </Animated.View>
        ) : null}
      </View>

      <ActionSheet visible={menu} onClose={() => setMenu(false)} options={options} />
      <ActionSheet
        visible={adding}
        onClose={() => setAdding(false)}
        header={<Text style={{ fontSize: 13, fontWeight: '600', color: colors.muted, textAlign: 'center', paddingBottom: 6 }}>{outside.length ? 'Add a friend to this group' : 'All your friends are already here'}</Text>}
        options={outside.slice(0, 12).map((f) => ({ label: f.displayName, icon: 'person-add-outline' as const, onPress: () => run(repo.addToGroup(id, f.id)) }))}
      />

      <Modal visible={picking} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setPicking(false)}>
        <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 8, paddingHorizontal: 16, gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ ...display, fontSize: 22, color: colors.text }}>Send a pick</Text>
            <PressScale onPress={() => setPicking(false)} accessibilityRole="button" accessibilityLabel="Close" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="close" size={24} color={colors.text} />
            </PressScale>
          </View>
          <TitlePicker
            onPick={(item) => {
              setPicking(false);
              send.mutate({ body: '', item, id: newId() }, { onError: (e) => setError(e.message || 'Not sent. Try again.') });
            }}
          />
        </View>
      </Modal>

      <Modal visible={renaming} transparent animationType="fade" onRequestClose={() => setRenaming(false)}>
        <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'center', padding: 24 }}>
          <View style={{ backgroundColor: colors.card, borderRadius: 22, padding: 18, gap: 12 }}>
            <Text style={{ ...display, fontSize: 20, color: colors.text }}>Rename group</Text>
            <TextInput value={newName} onChangeText={setNewName} autoFocus maxLength={60} placeholder="Group name" placeholderTextColor={colors.muted} accessibilityLabel="Group name" style={{ fontSize: 17, color: colors.text, backgroundColor: colors.fill, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12 }} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <PressScale onPress={() => setRenaming(false)} accessibilityRole="button" style={{ flex: 1, minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill }}>
                <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>Cancel</Text>
              </PressScale>
              <PressScale onPress={() => { if (!newName.trim()) return; setRenaming(false); run(repo.renameGroup(id, newName.trim())); }} accessibilityRole="button" style={{ flex: 1, minHeight: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, opacity: newName.trim() ? 1 : 0.4 }}>
                <Text style={{ fontSize: 16, fontWeight: '700', color: colors.onAccent }}>Save</Text>
              </PressScale>
            </View>
          </View>
        </View>
      </Modal>
    </KeyboardSafe>
  );
}
