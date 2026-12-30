import { openReport } from '@/lib/safety';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActionSheet, type SheetOption } from '@/components/ActionSheet';
import { ChatAvatar, chatTitle } from '@/components/ChatBits';
import { Text, TextInput } from '@/components/Text';
import { Avatar, EmptyState, PressScale } from '@/components/ui';
import { useChats } from '@/hooks/data';
import { blueTicks, newId, time } from '@/lib/chatLive';
import { avatarColor, initials } from '@/lib/format';
import { repo } from '@/lib/repo';
import type { Chat, Message, Profile } from '@/lib/types';
import { display, useTheme } from '@/theme';
import { clock, dayOf } from './format';
import { readBlue } from './Ticks';

export const EMOJI = ['👍', '❤️', '😂', '😮', '😢', '🙏'];
const MORE = ['🔥', '🎉', '👏', '💯', '😍', '🤣', '😅', '😎', '🥳', '🤩', '😋', '🤔', '🙄', '😬', '😴', '🥱', '😭', '😱', '🤯', '😡', '🤢', '🥺', '😇', '🤗', '🫶', '🤝', '👌', '✌️', '🤞', '💪', '👀', '💀', '👎', '💔', '✨', '🌟', '🍿', '🎬', '📚', '🎮', '🍕', '☕'];

/** Hold a message: react on top, everything else below. */
export function MessageMenu({ m, now, me, chat, onClose, on }: { m: Message | null; /** When the menu opened. */ now: number; me: string; chat?: Chat; onClose: () => void; on: { react: (e: string) => void; reply: () => void; forward: () => void; edit: () => void; remove: () => void; info: () => void } }) {
  const { colors } = useTheme();
  // Keep the last one while the sheet slides away.
  const [last, setLast] = useState(m);
  if (m && m !== last) setLast(m);
  const x = m ?? last;
  const [all, setAll] = useState(false);
  const close = () => {
    setAll(false);
    onClose();
  };
  const mine = x?.reactions?.find((r) => r.userId === me)?.emoji;
  const age = x ? now - time(x.createdAt) : 0;
  const options: SheetOption[] = x
    ? [
        { label: 'Reply', icon: 'arrow-undo-outline', onPress: on.reply },
        ...(x.body ? [{ label: 'Copy', icon: 'copy-outline' as const, onPress: () => void Clipboard.setStringAsync(x.body) }] : []),
        { label: 'Forward', icon: 'arrow-redo-outline', onPress: on.forward },
        ...(!x.mine && !x.deleted && repo.mode === 'supabase' ? [{ label: 'Report message', icon: 'flag-outline' as const, onPress: () => openReport('message', x.id) }, { label: 'Report sender', icon: 'person-outline' as const, onPress: () => openReport('profile', x.sender.id) }] : []),
        ...(x.mine && x.body && !x.media && !x.item && age < 15 * 60_000 ? [{ label: 'Edit', icon: 'pencil-outline' as const, onPress: on.edit }] : []),
        ...(x.mine && chat ? [{ label: 'Info', icon: 'information-circle-outline' as const, onPress: on.info }] : []),
        ...(x.mine && age < 2 * 86400_000 ? [{ label: 'Delete for everyone', icon: 'trash-outline' as const, destructive: true, onPress: on.remove, confirm: { title: 'Delete for everyone?', message: 'The chat shows a line that a message was deleted. Someone may have read it already.', action: 'Delete' } }] : []),
      ]
    : [];
  return (
    <ActionSheet
      visible={!!m}
      onClose={close}
      options={all ? [] : options}
      header={
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
          {(all ? [...EMOJI, ...MORE] : mine && !EMOJI.includes(mine) ? [mine, ...EMOJI.slice(0, 5)] : EMOJI).map((e) => (
            <PressScale key={e} onPress={() => { on.react(mine === e ? '' : e); close(); }} accessibilityRole="button" accessibilityLabel={mine === e ? `Take back ${e}` : `React ${e}`} accessibilityState={{ selected: mine === e }} style={{ width: 46, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: mine === e ? colors.fill : 'transparent' }}>
              <Text style={{ fontSize: 28, lineHeight: 36 }}>{e}</Text>
            </PressScale>
          ))}
          {all ? null : (
            <PressScale onPress={() => setAll(true)} accessibilityRole="button" accessibilityLabel="More emoji" style={{ width: 40, height: 40, marginTop: 4, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill }}>
              <Ionicons name="add" size={22} color={colors.text} />
            </PressScale>
          )}
        </View>
      }
    />
  );
}

function PersonLine({ p, note, right, onPress }: { p: Pick<Profile, 'id' | 'displayName' | 'avatarUrl'>; note?: string; right?: string; onPress?: () => void }) {
  const { colors } = useTheme();
  return (
    <PressScale haptic={false} disabled={!onPress} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52 }}>
      <Avatar initials={initials(p.displayName)} color={avatarColor(p.id)} uri={p.avatarUrl} size={38} />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{p.displayName}</Text>
        {note ? <Text style={{ fontSize: 13, color: colors.muted }}>{note}</Text> : null}
      </View>
      {right ? <Text style={{ fontSize: 22, lineHeight: 30 }}>{right}</Text> : null}
    </PressScale>
  );
}

/** Who got it and who read it. */
export function InfoSheet({ m, chat, onClose }: { m: Message | null; chat?: Chat; onClose: () => void }) {
  const { colors } = useTheme();
  const at = m ? time(m.createdAt) : 0;
  // The exact times come from the server. The ticks we have show at once.
  const { data: times } = useQuery({ queryKey: ['message-info', m?.id], queryFn: () => repo.messageInfo(m!.id), enabled: !!m, refetchInterval: 5000 });
  const when = (iso: string) => `${dayOf(iso).replace(/^(T|Y)/, (c) => c.toLowerCase())}, ${clock(iso)}`;
  const receipts = blueTicks() ? chat?.receipts : chat?.receipts?.map((r) => ({ ...r, readAt: new Date(0).toISOString(), deliveredAt: time(r.readAt) > time(r.deliveredAt) ? r.readAt : r.deliveredAt }));
  const rows = (chat?.members ?? []).map((p) => {
    const r = receipts?.find((x) => x.userId === p.id);
    const t = times?.find((x) => x.userId === p.id);
    const line = [t?.readAt && blueTicks() ? `Read ${when(t.readAt)}` : '', t?.deliveredAt ? `Delivered ${when(t.deliveredAt)}` : ''].filter(Boolean).join('\n') || undefined;
    return { p, line, read: !!r && time(r.readAt) >= at, got: !!r && Math.max(time(r.deliveredAt), time(r.readAt)) >= at };
  });
  const part = (title: string, icon: 'checkmark-done' | 'checkmark', color: string, list: typeof rows) =>
    list.length ? (
      <View style={{ paddingTop: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingBottom: 2 }}>
          <Ionicons name={icon} size={18} color={color} />
          <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text2 }}>{title}</Text>
        </View>
        {list.map((r) => <PersonLine key={r.p.id} p={r.p} note={r.line} />)}
      </View>
    ) : null;
  return (
    <ActionSheet
      visible={!!m}
      onClose={onClose}
      options={[]}
      header={
        m ? (
          <View style={{ paddingBottom: 6 }}>
            <Text style={{ ...display, fontSize: 20, color: colors.text }}>Message info</Text>
            <Text style={{ fontSize: 14, color: colors.muted }}>{`Sent ${dayOf(m.createdAt)}, ${clock(m.createdAt)}`}</Text>
            {part('Read by', 'checkmark-done', readBlue(colors.card), rows.filter((r) => r.read))}
            {part('Delivered to', 'checkmark-done', colors.muted, rows.filter((r) => r.got && !r.read))}
            {part('Sent to', 'checkmark', colors.muted, rows.filter((r) => !r.got))}
          </View>
        ) : null
      }
    />
  );
}

export function ReactionsSheet({ m, me, chat, onClose, onTakeBack }: { m: Message | null; me: string; chat?: Chat; onClose: () => void; onTakeBack: () => void }) {
  const { colors } = useTheme();
  return (
    <ActionSheet
      visible={!!m}
      onClose={onClose}
      options={[]}
      header={
        <View style={{ paddingBottom: 6 }}>
          <Text style={{ ...display, fontSize: 20, color: colors.text }}>Reactions</Text>
          {(m?.reactions ?? []).map((r) => {
            const p = chat?.members.find((x) => x.id === r.userId);
            const own = r.userId === me;
            return <PersonLine key={r.userId} p={p ?? { id: r.userId, displayName: own ? 'You' : 'Someone who left' }} note={own ? 'Tap to take it back' : undefined} right={r.emoji} onPress={own ? () => { onTakeBack(); onClose(); } : undefined} />;
          })}
        </View>
      }
    />
  );
}

/** Pick the chats a message goes to. */
export function ForwardSheet({ m, onClose, onError }: { m: Message | null; onClose: () => void; onError: (e: string) => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const chats = useChats();
  const [to, setTo] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const close = () => {
    setTo([]);
    onClose();
  };
  const send = async () => {
    if (!m || busy) return;
    setBusy(true);
    const results = await Promise.allSettled(to.map((id) => repo.sendMessage(id, { id: newId(), body: m.body, item: m.item, media: m.media?.path ? { ...m.media, url: undefined } : m.media, forwarded: true })));
    const failed = results.filter((r) => r.status === 'rejected').length;
    setBusy(false);
    close();
    chats.refetch();
    if (failed) onError(failed === to.length ? 'Not forwarded. Try again.' : `Not forwarded to ${failed} of ${to.length} chats. Try again.`);
  };
  return (
    <Modal visible={!!m} animationType="slide" presentationStyle="fullScreen" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 16, paddingRight: 8 }}>
          <Text style={{ ...display, fontSize: 22, color: colors.text }}>Forward to</Text>
          <PressScale onPress={close} accessibilityRole="button" accessibilityLabel="Close" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="close" size={24} color={colors.text} />
          </PressScale>
        </View>
        <FlatList
          data={chats.data ?? []}
          keyExtractor={(c) => c.id}
          renderItem={({ item: c }) => {
            const on = to.includes(c.id);
            return (
              <PressScale onPress={() => setTo((l) => (on ? l.filter((x) => x !== c.id) : l.length < 5 ? [...l, c.id] : l))} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={chatTitle(c)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 64 }}>
                <ChatAvatar chat={c} size={44} />
                <Text numberOfLines={1} style={{ flex: 1, fontSize: 17, fontWeight: '600', color: colors.text }}>{chatTitle(c)}</Text>
                <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={on ? colors.accent : colors.muted} />
              </PressScale>
            );
          }}
        />
        <View style={{ padding: 16, paddingBottom: insets.bottom + 12, gap: 8 }}>
          {to.length === 5 ? <Text style={{ fontSize: 13, color: colors.muted, textAlign: 'center' }}>Up to 5 chats at a time.</Text> : null}
          <PressScale onPress={send} disabled={!to.length || busy} accessibilityRole="button" style={{ minHeight: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent, opacity: to.length ? 1 : 0.4 }}>
            {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={{ fontSize: 17, fontWeight: '800', color: colors.onAccent }}>{to.length > 1 ? `Forward to ${to.length}` : 'Forward'}</Text>}
          </PressScale>
        </View>
      </View>
    </Modal>
  );
}

/** Find a message in this chat. */
export function SearchSheet({ chatId, open, onClose, onPick }: { chatId: string; open: boolean; onClose: () => void; onPick: (m: Message) => void }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const [found, setFound] = useState<{ q: string; list: Message[] } | null>(null);
  const [failed, setFailed] = useState(false);
  const words = q.trim();
  useEffect(() => {
    if (words.length < 2) return;
    let old = false;
    const t = setTimeout(() => {
      repo.searchMessages(chatId, words).then(
        (list) => { if (!old) { setFound({ q: words, list }); setFailed(false); } },
        () => { if (!old) setFailed(true); },
      );
    }, 300);
    return () => {
      old = true;
      clearTimeout(t);
    };
  }, [words, chatId]);
  const close = () => {
    setQ('');
    setFound(null);
    onClose();
  };
  return (
    <Modal visible={open} animationType="slide" presentationStyle="fullScreen" onRequestClose={close}>
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingLeft: 16, paddingRight: 8, paddingBottom: 8 }}>
          <TextInput value={q} onChangeText={setQ} autoFocus placeholder="Search this chat" placeholderTextColor={colors.muted} accessibilityLabel="Search this chat" returnKeyType="search" style={{ flex: 1, height: 44, borderRadius: 22, paddingHorizontal: 16, fontSize: 16, color: colors.text, backgroundColor: colors.card }} />
          <PressScale onPress={close} accessibilityRole="button" accessibilityLabel="Close search" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="close" size={24} color={colors.text} />
          </PressScale>
        </View>
        <FlatList
          data={words.length >= 2 ? (found?.list ?? []) : []}
          keyExtractor={(m) => m.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
          renderItem={({ item: m }) => (
            <PressScale haptic={false} onPress={() => { close(); onPick(m); }} accessibilityRole="button" style={{ paddingHorizontal: 16, paddingVertical: 10, gap: 2 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>{m.mine ? 'You' : m.sender.displayName}</Text>
                <Text style={{ fontSize: 12, color: colors.muted }}>{dayOf(m.createdAt)}</Text>
              </View>
              <Text numberOfLines={2} style={{ fontSize: 15, color: colors.text2 }}>{m.body}</Text>
            </PressScale>
          )}
          ListEmptyComponent={failed ? <EmptyState title="Search did not work" body="Check your connection and type again." /> : words.length < 2 ? undefined : found?.q === words ? <EmptyState title="No messages" body={`Nothing here says "${words}".`} /> : <ActivityIndicator color={colors.muted} style={{ marginTop: 40 }} />}
        />
      </View>
    </Modal>
  );
}

/** A photo, full screen. Pinch or double tap to zoom. */
export function PhotoViewer({ m, onClose, onReply }: { m: Message | null; onClose: () => void; onReply: (m: Message) => void }) {
  const insets = useSafeAreaInsets();
  const s = useSharedValue(1);
  const from = useSharedValue(1);
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const fx = useSharedValue(0);
  const fy = useSharedValue(0);
  const reset = () => {
    s.set(1);
    from.set(1);
    tx.set(0);
    ty.set(0);
  };
  const flat = () => {
    'worklet';
    s.value = withTiming(1);
    tx.value = withTiming(0);
    ty.value = withTiming(0);
  };
  const pinch = Gesture.Pinch().onStart(() => { from.value = s.value; }).onUpdate((e) => { s.value = Math.min(5, Math.max(0.8, from.value * e.scale)); }).onEnd(() => { if (s.value < 1.05) flat(); });
  const pan = Gesture.Pan().averageTouches(true).onStart(() => { fx.value = tx.value; fy.value = ty.value; }).onUpdate((e) => {
    if (s.value <= 1) return;
    tx.value = fx.value + e.translationX;
    ty.value = fy.value + e.translationY;
  });
  const twice = Gesture.Tap().numberOfTaps(2).onEnd(() => {
    if (s.value > 1) flat();
    else s.value = withTiming(2.5);
  });
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: s.value }] }));
  const close = () => {
    reset();
    onClose();
  };
  return (
    <Modal visible={!!m} transparent animationType="fade" statusBarTranslucent navigationBarTranslucent onRequestClose={close}>
      <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#000' }}>
        {m?.media?.url ? (
          <GestureDetector gesture={Gesture.Simultaneous(pinch, pan, twice)}>
            <Animated.View style={[{ flex: 1 }, style]}>
              <Image source={{ uri: m.media.url, cacheKey: m.media.path }} style={{ flex: 1 }} contentFit="contain" accessibilityLabel={`Photo from ${m.mine ? 'you' : m.sender.displayName}`} />
            </Animated.View>
          </GestureDetector>
        ) : null}
        <View style={{ position: 'absolute', top: insets.top + 6, left: 8, right: 8, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <PressScale onPress={close} accessibilityRole="button" accessibilityLabel="Close photo" style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.5)' }}>
            <Ionicons name="close" size={24} color="#FFF" />
          </PressScale>
          <View style={{ flex: 1, paddingLeft: 4 }}>
            <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '700', color: '#FFF' }}>{m ? (m.mine ? 'You' : m.sender.displayName) : ''}</Text>
            <Text style={{ fontSize: 13, color: 'rgba(255,255,255,0.8)' }}>{m ? `${dayOf(m.createdAt)}, ${clock(m.createdAt)}` : ''}</Text>
          </View>
          <PressScale onPress={() => { if (m) { close(); onReply(m); } }} accessibilityRole="button" accessibilityLabel="Reply to photo" style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.5)' }}>
            <Ionicons name="arrow-undo" size={20} color="#FFF" />
          </PressScale>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}
