import { openReport } from '@/lib/safety';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, FlatList, Modal, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActionSheet, type SheetOption } from '@/components/ActionSheet';
import { Bubble, type BubbleActions } from '@/components/chat/Bubble';
import { Composer, type ComposerState } from '@/components/chat/Composer';
import { dayOf, seenText, tagNames } from '@/components/chat/format';
import { ForwardSheet, InfoSheet, MessageMenu, PhotoViewer, ReactionsSheet, SearchSheet } from '@/components/chat/Sheets';
import { ChatAvatar, chatTitle } from '@/components/ChatBits';
import { KeyboardSafe, useKeyboardOpen } from '@/components/KeyboardSafe';
import { Text, TextInput } from '@/components/Text';
import { TitlePicker } from '@/components/TitlePicker';
import { EmptyState, PressScale } from '@/components/ui';
import { doingWord } from '@/lib/doing';
import { useChats, useChatVerdicts, useDoing, useFriends, useFriendsSeen, useMessages } from '@/hooks/data';
import { checkTail, isWhole, lookAt, newId, patchMessage, quoteOf, readLocally, tickOf, time, useTyping } from '@/lib/chatLive';
import { pickGroupPhoto } from '@/lib/groupPhoto';
import { hearRefusals, post } from '@/lib/outbox';
import { repo } from '@/lib/repo';
import type { ChatVerdict, Message, Outgoing, Profile } from '@/lib/types';
import { useAuth } from '@/state/auth';
import { display, useTheme } from '@/theme';

const NO_VERDICTS: ChatVerdict[] = [];
const NOBODY: Profile[] = [];

/** One conversation: a friend or a group. Newest message at the bottom. */
export default function ChatScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const kbOpen = useKeyboardOpen();
  const qc = useQueryClient();
  const { id, draft } = useLocalSearchParams<{ id: string; draft?: string }>();
  const { profile, demo } = useAuth();
  const me = profile?.id ?? '';
  const chats = useChats();
  const chat = chats.data?.find((c) => c.id === id);
  const messages = useMessages(id);
  const friends = useFriends();
  const verdicts = useChatVerdicts(chat, messages.data);
  const seen = useFriendsSeen();
  const doing = useDoing();
  const typists = useTyping(id);
  const [menu, setMenu] = useState(false);
  const [adding, setAdding] = useState(false);
  const [picking, setPicking] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [people, setPeople] = useState(false);
  const [searching, setSearching] = useState(false);
  const [newName, setNewName] = useState('');
  const [error, setError] = useState('');
  const [top, setTop] = useState<ComposerState>({ reply: null, edit: null });
  const [held, setHeld] = useState<Message | null>(null);
  const [heldAt, setHeldAt] = useState(0);
  const [info, setInfo] = useState<Message | null>(null);
  const [forward, setForward] = useState<Message | null>(null);
  const [photo, setPhoto] = useState<Message | null>(null);
  const [reacted, setReacted] = useState<Message | null>(null);
  const [flash, setFlash] = useState<{ id: string; n: number } | null>(null);
  const list = useRef<FlatList>(null);

  // Only what you see counts as read: this chat on top, and the app in front.
  const focused = useIsFocused();
  const [front, setFront] = useState(AppState.currentState !== 'background');
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => setFront(s === 'active'));
    return () => sub.remove();
  }, []);
  const newest = messages.data?.findLast((m) => !m.mine)?.id;
  const looking = focused && front;

  useEffect(() => {
    if (!looking) return;
    const t = setInterval(() => checkTail(qc, id).catch(() => {}), 10_000);
    return () => clearInterval(t);
  }, [id, looking, qc]);

  // The line above what is new stays where it was when you came in.
  const [divider, setDivider] = useState<{ id: string; n: number } | null | undefined>(undefined);
  const unread = chat?.unread;
  if (divider === undefined && unread !== undefined && messages.data) {
    const theirs = messages.data.filter((m) => !m.mine && !m.deleted);
    const first = unread ? theirs[Math.max(0, theirs.length - unread)] : undefined;
    setDivider(first ? { id: first.id, n: Math.min(unread, theirs.length) } : null);
  }
  const placed = divider !== undefined;
  useEffect(() => {
    if (!looking) return;
    lookAt(id);
    return () => lookAt('');
  }, [id, looking]);
  useEffect(() => {
    if (!id || !looking || !newest || !placed) return;
    readLocally(qc, id);
    // A burst of messages is one "read".
    const t = setTimeout(() => repo.markRead(id).catch(() => {}), 150);
    return () => clearTimeout(t);
  }, [id, looking, newest, placed, qc]);

  // The list is upside down: the next index is the older message. Dates are worked out once, not on every draw.
  const rows = useMemo(() => {
    const list = [...(messages.data ?? [])].reverse();
    const days = list.map((m) => dayOf(m.createdAt));
    return list.map((m, i) => {
      const above = list[i + 1];
      const below = list[i - 1];
      const startsDay = !above || days[i + 1] !== days[i];
      return { m, day: startsDay ? days[i] : null, first: !above || above.sender.id !== m.sender.id || startsDay, last: !below || below.sender.id !== m.sender.id || days[i - 1] !== days[i] };
    });
  }, [messages.data]);
  const receipts = chat?.receipts;
  const myTag = profile && chat?.isGroup ? tagNames([...chat.members, profile]).find((t) => t.id === me)?.tag : undefined;

  // Older pages, as you scroll up.
  const [older, setOlder] = useState<'idle' | 'loading' | 'done'>('idle');
  const loadOlder = async (): Promise<Message[]> => {
    const have = qc.getQueryData<Message[]>(['messages', id]) ?? [];
    const first = have.find((m) => !m.status);
    if (older !== 'idle' || !first || have.length < 100) return [];
    setOlder('loading');
    try {
      const page = await repo.messages(id, first.createdAt);
      qc.setQueryData<Message[]>(['messages', id], (now) => [...page.filter((m) => !now?.some((x) => x.id === m.id)), ...(now ?? [])]);
      setOlder(page.length < 100 ? 'done' : 'idle');
      return page;
    } catch {
      setOlder('idle');
      return [];
    }
  };

  const jump = async (to: string, at?: string) => {
    const find = () => [...(qc.getQueryData<Message[]>(['messages', id]) ?? [])].reverse().findIndex((m) => m.id === to);
    let i = find();
    // Not loaded yet: bring in everything back to it.
    if (i < 0) {
      const have = qc.getQueryData<Message[]>(['messages', id]) ?? [];
      let before = have.find((m) => !m.status)?.createdAt;
      for (let n = 0; n < 20 && i < 0 && before; n++) {
        const page: Message[] = await repo.messages(id, before).catch(() => []);
        if (!page.length) break;
        qc.setQueryData<Message[]>(['messages', id], (now) => [...page.filter((m) => !now?.some((x) => x.id === m.id)), ...(now ?? [])]);
        before = page[0].createdAt;
        i = find();
        if (at && time(before) < time(at)) break;
      }
      if (i < 0) return setError('That message is no longer here.');
      await new Promise((r) => setTimeout(r, 120));
    }
    list.current?.scrollToIndex({ index: i, viewPosition: 0.5, animated: true });
    setFlash((f) => ({ id: to, n: (f?.n ?? 0) + 1 }));
  };

  const [away, setAway] = useState(false);
  const [awayFrom, setAwayFrom] = useState<string | undefined>(undefined);
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const far = e.nativeEvent.contentOffset.y > 400;
    if (far === away) return;
    setAway(far);
    setAwayFrom(rows[0]?.m.id);
  };
  const missed = away && awayFrom ? rows.slice(0, Math.max(0, rows.findIndex((r) => r.m.id === awayFrom))).filter((r) => !r.m.mine).length : 0;
  const toBottom = () => list.current?.scrollToOffset({ offset: 0, animated: true });

  const say = (out: Outgoing) => {
    if (!profile) return;
    setError('');
    post(qc, id, out, profile);
    // You answered, so nothing above is new anymore.
    setDivider(null);
    if (away) toBottom();
  };
  useEffect(() => {
    hearRefusals((chatId, why) => {
      if (chatId === id) setError(/row-level/i.test(why) ? 'You cannot write in this chat anymore.' : why || 'Not sent. Tap the message to try again.');
    });
    return () => hearRefusals(null);
  }, [id]);
  const react = (m: Message, e: string) => {
    const was = m.reactions;
    patchMessage(qc, id, m.id, (x) => ({ ...x, reactions: [...(x.reactions ?? []).filter((r) => r.userId !== me), ...(e ? [{ userId: me, emoji: e }] : [])] }));
    repo.reactMessage(m, e).catch(() => {
      patchMessage(qc, id, m.id, (x) => ({ ...x, reactions: was }));
      setError('The reaction did not go through. Try again.');
    });
  };
  const change = (m: Message, now: Partial<Message>, call: Promise<void>) => {
    patchMessage(qc, id, m.id, (x) => ({ ...x, ...now }));
    call.then(() => qc.invalidateQueries({ queryKey: ['chats'] })).catch((e) => {
      patchMessage(qc, id, m.id, () => m);
      setError(e instanceof Error ? e.message : 'That did not work. Try again.');
    });
  };
  const clearTop = useCallback(() => setTop({ reply: null, edit: null }), []);

  // Bubbles redraw only when their own message changes, so what they call must stay the same.
  const latest = useRef({ jump, say, react });
  useEffect(() => {
    latest.current = { jump, say, react };
  });
  const act = useMemo<BubbleActions>(
    () => ({
      reply: (m) => setTop({ reply: m, edit: null }),
      menu: (m) => {
        setHeldAt(Date.now());
        setHeld(m);
      },
      retry: ({ id: mid, body, item, media, replyTo, quote, forwarded }) => latest.current.say({ id: mid, body, item, media, replyTo, quote, forwarded }),
      jump: (to) => latest.current.jump(to),
      photo: setPhoto,
      reactions: setReacted,
      heart: (m) => latest.current.react(m, m.reactions?.some((r) => r.userId === me && r.emoji === '❤️') ? '' : '❤️'),
    }),
    [me],
  );

  const run = (p: Promise<unknown>, after?: () => void) => {
    setError('');
    p.then(() => {
      qc.invalidateQueries({ queryKey: ['chats'] });
      after?.();
    }).catch((e) => setError(e instanceof Error ? e.message : 'That did not work. Try again.'));
  };
  const groupPhoto = async () => {
    const file = await pickGroupPhoto().catch(() => null);
    if (file) run(repo.setGroupPhoto(id, file));
  };
  const setPref = (p: { muted?: boolean; pinned?: boolean }) => run(repo.setChatPrefs(id, p));

  const friend = chat && !chat.isGroup ? chat.members[0] : undefined;
  const now = friend && doing.data?.friends.find((d) => d.user.id === friend.id);
  const typingNames = typists.map((u) => chat?.members.find((m) => m.id === u)?.displayName.split(' ')[0]).filter(Boolean);
  const under = typingNames.length
    ? chat?.isGroup ? `${typingNames.slice(0, 2).join(' and ')} ${typingNames.length === 1 ? 'is' : 'are'} typing…` : 'typing…'
    : chat?.isGroup ? ['You', ...chat.members.map((m) => m.displayName.split(' ')[0])].join(', ') : [seenText(friend && seen.data?.[friend.id]), now && `${doingWord[now.item.category]} ${now.item.title}`].filter(Boolean).join(', ') || undefined;

  const outside = (friends.data ?? []).filter((f) => !chat?.members.some((m) => m.id === f.id));
  const options: SheetOption[] = chat?.isGroup
    ? [
        { label: 'Add a friend', icon: 'person-add-outline', onPress: () => setAdding(true) },
        { label: 'Search', icon: 'search-outline', onPress: () => setSearching(true) },
        { label: chat.muted ? 'Unmute' : 'Mute', icon: chat.muted ? 'notifications-outline' : 'notifications-off-outline', onPress: () => setPref({ muted: !chat.muted }) },
        { label: chat.photo ? 'Change group photo' : 'Add a group photo', icon: 'image-outline', onPress: groupPhoto },
        ...(chat.photo ? [{ label: 'Remove group photo', icon: 'close-circle-outline' as const, onPress: () => run(repo.setGroupPhoto(id, null)) }] : []),
        ...(repo.mode === 'supabase' ? [{ label: 'Report group', icon: 'flag-outline' as const, onPress: () => openReport('chat', id) }] : []),
        { label: 'Rename group', icon: 'pencil-outline', onPress: () => { setNewName(chat.name ?? ''); setRenaming(true); } },
        { label: 'Leave group', icon: 'exit-outline', destructive: true, onPress: () => run(repo.leaveChat(id), () => router.back()), confirm: { title: 'Leave this group?', message: 'You stop getting its messages. A member can add you back.', action: 'Leave' } },
      ]
    : [
        { label: 'Search', icon: 'search-outline', onPress: () => setSearching(true) },
        { label: chat?.muted ? 'Unmute' : 'Mute', icon: chat?.muted ? 'notifications-outline' : 'notifications-off-outline', onPress: () => setPref({ muted: !chat?.muted }) },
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
        <PressScale haptic={false} disabled={!chat} onPress={() => (friend ? router.push(`/friend/${friend.id}`) : setPeople(true))} accessibilityRole="button" accessibilityLabel={chat ? `${chatTitle(chat)}${under ? `, ${under}` : ''}` : 'Chat'} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 48 }}>
          {chat ? <ChatAvatar chat={chat} size={38} /> : null}
          <View style={{ flex: 1, paddingLeft: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Text numberOfLines={1} accessibilityRole="header" style={{ flexShrink: 1, fontSize: 17, fontWeight: '700', color: colors.text }}>{chat ? chatTitle(chat) : 'Chat'}</Text>
              {chat?.muted ? <Ionicons name="notifications-off" size={14} color={colors.muted} accessibilityLabel="Muted" /> : null}
            </View>
            {under ? <Text numberOfLines={1} style={{ fontSize: 13, color: typingNames.length || under?.startsWith('online') ? colors.ok : colors.muted, fontWeight: typingNames.length ? '600' : '400' }}>{under}</Text> : null}
          </View>
        </PressScale>
        <PressScale onPress={() => setMenu(true)} accessibilityRole="button" accessibilityLabel="Chat options" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="ellipsis-horizontal" size={22} color={colors.text} />
        </PressScale>
      </View>

      <View style={{ flex: 1 }}>
        <FlatList
          ref={list}
          inverted
          data={rows}
          keyExtractor={(r) => r.m.id}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          contentContainerStyle={{ paddingVertical: 10 }}
          windowSize={11}
          maxToRenderPerBatch={14}
          updateCellsBatchingPeriod={30}
          onScroll={onScroll}
          scrollEventThrottle={64}
          // Stay on the message you are reading when new ones come in below.
          maintainVisibleContentPosition={{ minIndexForVisible: 0, autoscrollToTopThreshold: 120 }}
          onEndReached={() => void loadOlder()}
          onEndReachedThreshold={0.6}
          initialNumToRender={18}
          onScrollToIndexFailed={({ index, averageItemLength }) => {
            list.current?.scrollToOffset({ offset: index * averageItemLength, animated: false });
            setTimeout(() => list.current?.scrollToIndex({ index, viewPosition: 0.5, animated: false }), 150);
          }}
          renderItem={({ item: { m, day, first, last } }) => (
            <Bubble m={m} tick={m.mine && !m.deleted ? tickOf(m, receipts) : null} startsDay={day} fresh={divider && divider.id === m.id ? (divider.n === 1 ? '1 new message' : `${divider.n} new messages`) : undefined} group={!!chat?.isGroup} showName={!!chat?.isGroup && !m.mine && first} showFace={last} flash={flash && flash.id === m.id ? flash.n : 0} act={act} me={me} members={m.item || m.mentions?.length ? chat?.members : undefined} myTag={m.mentions?.length ? myTag : undefined} verdicts={m.item && verdicts.data ? (verdicts.data[m.item.id] ?? NO_VERDICTS) : undefined} />
          )}
          ListFooterComponent={older === 'loading' || (rows.length > 0 && rows.length < 25 && !isWhole(id) && !demo) ? <ActivityIndicator accessibilityLabel="Loading older messages" color={colors.muted} style={{ marginVertical: 16 }} /> : undefined}
          ListEmptyComponent={
            <View style={{ transform: [{ scaleY: -1 }] }}>
              {messages.isLoading ? <ActivityIndicator color={colors.muted} style={{ marginTop: 40 }} /> : messages.isError ? <EmptyState title="Messages did not load" body="Check your connection. It keeps trying." /> : <EmptyState title="Nothing here yet" body="Say hi, or tap + to send a photo, a movie or a place." />}
            </View>
          }
        />
        {away ? (
          <PressScale onPress={toBottom} accessibilityRole="button" accessibilityLabel={missed ? `${missed} new, go to the newest message` : 'Go to the newest message'} style={{ position: 'absolute', right: 14, bottom: 12, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.sep }}>
            <Ionicons name="chevron-down" size={24} color={colors.text} />
            {missed ? (
              <View style={{ position: 'absolute', top: -8, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent }}>
                <Text style={{ fontSize: 12, fontWeight: '800', color: colors.onAccent }}>{missed > 99 ? '99+' : missed}</Text>
              </View>
            ) : null}
          </PressScale>
        ) : null}
      </View>

      {messages.data && (messages.isError || messages.failureCount > 0) ? <Text accessibilityLiveRegion="polite" style={{ fontSize: 13, color: colors.muted, textAlign: 'center', paddingBottom: 4 }}>Slow connection. Trying again.</Text> : null}
      {error ? <Text accessibilityLiveRegion="polite" style={{ fontSize: 13, color: colors.accent, paddingHorizontal: 16, paddingBottom: 4 }}>{error}</Text> : null}
      <Composer key={id} chatId={id} people={chat?.isGroup ? chat.members : NOBODY} draft={draft} state={top} clear={clearTop} send={say} onEdit={(m, body) => change(m, { body, editedAt: new Date().toISOString() }, repo.editMessage(m.id, body))} onPick={() => setPicking(true)} onError={setError} bottom={(kbOpen ? 0 : insets.bottom) + 8} />

      <MessageMenu
        m={held}
        now={heldAt}
        me={me}
        chat={chat}
        onClose={() => setHeld(null)}
        on={{
          react: (e) => held && react(held, e),
          reply: () => held && setTop({ reply: held, edit: null }),
          forward: () => setForward(held),
          edit: () => held && setTop({ reply: null, edit: held }),
          info: () => setInfo(held),
          remove: () => held && change(held, { deleted: true, body: '', media: undefined, item: undefined, quote: undefined, replyTo: undefined, reactions: [] }, repo.deleteMessage(held)),
        }}
      />
      <InfoSheet m={info} chat={chat} onClose={() => setInfo(null)} />
      <ReactionsSheet m={reacted} me={me} chat={chat} onClose={() => setReacted(null)} onTakeBack={() => reacted && react(reacted, '')} />
      <ForwardSheet m={forward} onClose={() => setForward(null)} onError={setError} />
      <SearchSheet chatId={id} open={searching} onClose={() => setSearching(false)} onPick={(m) => jump(m.id, m.createdAt)} />
      <PhotoViewer m={photo} onClose={() => setPhoto(null)} onReply={(m) => setTop({ reply: m, edit: null })} />
      <ActionSheet
        visible={people}
        onClose={() => setPeople(false)}
        header={<Text style={{ fontSize: 13, fontWeight: '600', color: colors.muted, textAlign: 'center' }}>{`${(chat?.members.length ?? 0) + 1} people, you included`}</Text>}
        options={(chat?.members ?? []).slice(0, 10).map((p) => ({ label: `${p.displayName}${seen.data?.[p.id]?.online ? ', online' : ''}`, icon: 'person-outline' as const, onPress: () => router.push(`/friend/${p.id}`) }))}
      />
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
              say({ id: newId(), body: '', item, ...(top.reply ? { replyTo: top.reply.id, quote: quoteOf(top.reply) } : {}) });
              clearTop();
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
