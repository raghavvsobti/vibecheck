import Ionicons from '@expo/vector-icons/Ionicons';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Platform, ScrollView, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { ActionSheet } from '@/components/ActionSheet';
import { Text, TextInput } from '@/components/Text';
import { Avatar, PressScale } from '@/components/ui';
import { newId, quoteOf } from '@/lib/chatLive';
import { draftOf, keepDraft } from '@/lib/chatStore';
import { avatarColor, initials } from '@/lib/format';
import { shrinkPhoto, type Shot } from '@/lib/photo';
import { repo } from '@/lib/repo';
import type { Media, Message, Outgoing, Profile } from '@/lib/types';
import { useTheme } from '@/theme';
import { QuoteBox } from './Bubble';
import { tagNames } from './format';
import { PasteImages } from './PasteImages';
import { mayRecord, VoiceRecorder } from './Voice';

async function toMedia(a: Shot): Promise<Media & { mimeType: string }> {
  const p = await shrinkPhoto(a);
  return { kind: 'image', url: p.uri, w: p.width, h: p.height, mimeType: p.mimeType };
}

const ago = (at: number) => Date.now() - at;

export type ComposerState = { reply: Message | null; edit: Message | null };

/** Text field with everything around it: attach, reply, edit, voice, send. */
export function Composer({ chatId, people, draft, state, clear, send, onEdit, onPick, onError, bottom }: { chatId: string; /** In a group: who you tag with @. */ people: Profile[]; draft?: string; state: ComposerState; clear: () => void; send: (out: Outgoing) => void; onEdit: (m: Message, body: string) => void; onPick: () => void; onError: (e: string) => void; bottom: number }) {
  const { colors } = useTheme();
  const [text, setText] = useState(() => draft ?? draftOf(chatId));
  const [attach, setAttach] = useState(false);
  const [recording, setRecording] = useState(false);
  const [busy, setBusy] = useState(false);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const { reply, edit } = state;

  // Replying puts the cursor in the field. Editing also fills it, and gives back what you were writing after.
  const before = useRef('');
  const editing = useRef<string | null>(null);
  useEffect(() => {
    if (edit && editing.current !== edit.id) {
      if (!editing.current) before.current = text;
      editing.current = edit.id;
      setText(edit.body);
    } else if (!edit && editing.current) {
      editing.current = null;
      setText(before.current);
    }
    if (edit || reply) setTimeout(() => input.current?.focus(), 80);
    // Only when what you reply to or edit changes, not on each letter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edit?.id, reply?.id]);

  // "typing": at most every 4 seconds, and off again when you stop, send or leave.
  const told = useRef(0);
  const quiet = useRef<ReturnType<typeof setTimeout> | null>(null);
  const stopTyping = () => {
    if (quiet.current) clearTimeout(quiet.current);
    if (!told.current) return;
    told.current = 0;
    repo.setTyping(chatId, false).catch(() => {});
  };
  const typed = (t: string) => {
    setText(t);
    if (edit) return;
    keepDraft(chatId, t);
    if (!t.trim()) return stopTyping();
    if (ago(told.current) > 4000) {
      told.current = ago(0);
      repo.setTyping(chatId, true).catch(() => {});
    }
    if (quiet.current) clearTimeout(quiet.current);
    quiet.current = setTimeout(stopTyping, 5000);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => stopTyping, [chatId]);

  // "@" and the start of a name, right before the cursor.
  const [cursor, setCursor] = useState(0);
  const before2 = text.slice(0, cursor || text.length);
  const asked = people.length && !edit ? /(?:^|\s)@([^\s@]*)$/.exec(before2)?.[1].toLowerCase() : undefined;
  const tags = people.length ? [...tagNames(people), { id: 'all', tag: 'Everyone' }] : [];
  const found = asked === undefined ? [] : tags.filter((t) => t.tag.toLowerCase().startsWith(asked) || people.find((p) => p.id === t.id)?.displayName.toLowerCase().includes(asked));
  const tag = (name: string) => {
    const start = before2.length - (asked?.length ?? 0);
    const next = `${text.slice(0, start)}${name} ${text.slice(before2.length).replace(/^\s/, '')}`;
    typed(next);
    setCursor(start + name.length + 1);
    input.current?.focus();
  };
  const tagged = (body: string) => {
    const has = (t: string) => new RegExp(`(^|\\s)@${t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w])`, 'i').test(body);
    if (!tags.length || !body.includes('@')) return undefined;
    if (has('Everyone')) return people.map((p) => p.id);
    const ids = tags.filter((t) => t.id !== 'all' && has(t.tag)).map((t) => t.id);
    return ids.length ? ids : undefined;
  };

  const out = (o: Partial<Outgoing>): Outgoing => ({ id: newId(), body: '', ...(reply ? { replyTo: reply.id, quote: quoteOf(reply) } : {}), ...o });
  const submit = () => {
    const body = text.trim();
    if (!body) return;
    // The message itself ends "typing" on the other side.
    if (quiet.current) clearTimeout(quiet.current);
    told.current = 0;
    if (edit) {
      if (body !== edit.body) onEdit(edit, body);
      return clear();
    }
    setText('');
    keepDraft(chatId, '');
    send(out({ body, mentions: tagged(body) }));
    clear();
  };
  const photo = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', quality: 1, allowsMultipleSelection: true, selectionLimit: 10 });
    if (!res.canceled) await sendPhotos(res.assets);
  };
  const camera = async () => {
    const p = await ImagePicker.requestCameraPermissionsAsync();
    if (!p.granted) return onError('The camera is off. Allow it for VibeCheck in your phone settings.');
    const res = await ImagePicker.launchCameraAsync({ mediaTypes: 'images', quality: 1 });
    if (!res.canceled) await sendPhotos(res.assets);
  };
  const sendPhotos = async (assets: Shot[]) => {
    setBusy(true);
    // What you typed goes with the first photo.
    let caption = text.trim();
    for (const a of assets) {
      try {
        send(out({ body: caption, media: await toMedia(a) }));
        if (caption) {
          setText('');
          keepDraft(chatId, '');
        }
        caption = '';
        clear();
      } catch {
        onError('That photo did not open. Try another one.');
      }
    }
    setBusy(false);
  };
  const record = async () => {
    if (await mayRecord()) setRecording(true);
  };

  // On a computer: paste a picture straight into the chat.
  const paste = useRef(sendPhotos);
  useEffect(() => {
    paste.current = sendPhotos;
  });
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onPaste = async (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])].filter((f) => f.type.startsWith('image/'));
      if (!files.length) return;
      e.preventDefault();
      const shots = await Promise.all(files.map(async (f) => {
        const pic = await createImageBitmap(f).catch(() => null);
        return pic ? { uri: URL.createObjectURL(f), width: pic.width, height: pic.height } : null;
      }));
      paste.current(shots.filter((x): x is Shot => !!x));
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  }, []);

  const round = { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' } as const;
  const top = edit ?? reply;
  return (
    <View style={{ paddingTop: 6, paddingBottom: bottom }}>
      {top && !recording ? (
        <Animated.View entering={FadeInDown.duration(160)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingLeft: 12, paddingRight: 6, paddingBottom: 6 }}>
          <View style={{ flex: 1 }}>
            <QuoteBox quote={edit ? { ...quoteOf(edit), name: 'Edit message' } : quoteOf(top)} bg={colors.card} color={colors.text} bar={colors.link} />
          </View>
          <PressScale onPress={clear} accessibilityRole="button" accessibilityLabel={edit ? 'Stop editing' : 'Do not reply'} style={round}>
            <Ionicons name="close" size={22} color={colors.muted} />
          </PressScale>
        </Animated.View>
      ) : null}
      {found.length && !recording ? (
        <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 216, marginHorizontal: 10, marginBottom: 6, borderRadius: 18, backgroundColor: colors.card }}>
          {found.map((t) => {
            const p = people.find((x) => x.id === t.id);
            return (
              <PressScale key={t.id} haptic={false} onPress={() => tag(t.tag)} accessibilityRole="button" accessibilityLabel={`Tag ${p?.displayName ?? 'everyone'}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 52, paddingHorizontal: 14 }}>
                {p ? <Avatar initials={initials(p.displayName)} color={avatarColor(p.id)} uri={p.avatarUrl} size={34} /> : <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill }}><Ionicons name="people" size={18} color={colors.text} /></View>}
                <Text numberOfLines={1} style={{ flex: 1, fontSize: 16, fontWeight: '600', color: colors.text }}>{p?.displayName ?? 'Everyone'}</Text>
              </PressScale>
            );
          })}
        </ScrollView>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 10 }}>
        {recording ? (
          <VoiceRecorder
            onCancel={() => setRecording(false)}
            onDone={(media) => {
              setRecording(false);
              send(out({ media }));
              clear();
            }}
          />
        ) : (
          <>
            {edit ? null : (
              <PressScale onPress={() => setAttach(true)} disabled={busy} accessibilityRole="button" accessibilityLabel="Attach a photo or a pick" style={{ ...round, backgroundColor: colors.card }}>
                {busy ? <ActivityIndicator color={colors.text} /> : <Ionicons name="add" size={24} color={colors.text} />}
              </PressScale>
            )}
            <PasteImages style={{ flex: 1 }} onImage={(p) => sendPhotos([p])}>
            <TextInput
              ref={input}
              value={text}
              onChangeText={typed}
              placeholder="Message"
              placeholderTextColor={colors.muted}
              autoFocus={!!draft}
              multiline
              maxLength={2000}
              onSelectionChange={(e) => setCursor(e.nativeEvent.selection.start)}
              accessibilityLabel="Message"
              // On a computer, Enter sends and Shift+Enter starts a new line.
              onKeyPress={(e) => {
                const k = e.nativeEvent as { key?: string; shiftKey?: boolean };
                if (Platform.OS !== 'web') return;
                if (k.key === 'Enter' && !k.shiftKey) {
                  (e as unknown as { preventDefault?: () => void }).preventDefault?.();
                  submit();
                } else if (k.key === 'Escape' && top) clear();
              }}
              style={{ width: '100%', minHeight: 44, maxHeight: 120, fontSize: 16, color: colors.text, backgroundColor: colors.card, borderRadius: 22, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11 }}
            />
            </PasteImages>
            {text.trim() || edit ? (
              <Animated.View key="send" entering={FadeIn.duration(120)}>
                <PressScale onPress={submit} accessibilityRole="button" accessibilityLabel={edit ? 'Save' : 'Send'} style={{ ...round, backgroundColor: colors.accent, opacity: text.trim() ? 1 : 0.4 }}>
                  <Ionicons name={edit ? 'checkmark' : 'arrow-up'} size={22} color={colors.onAccent} />
                </PressScale>
              </Animated.View>
            ) : (
              <Animated.View key="mic" entering={FadeIn.duration(120)}>
                <PressScale onPress={record} accessibilityRole="button" accessibilityLabel="Record a voice message" style={{ ...round, backgroundColor: colors.card }}>
                  <Ionicons name="mic-outline" size={23} color={colors.text} />
                </PressScale>
              </Animated.View>
            )}
          </>
        )}
      </View>
      <ActionSheet
        visible={attach}
        onClose={() => setAttach(false)}
        header={<Text style={{ fontSize: 13, fontWeight: '600', color: colors.muted, textAlign: 'center' }}>Send something</Text>}
        options={[
          ...(Platform.OS === 'web' ? [] : [{ label: 'Camera', icon: 'camera-outline' as const, onPress: camera }]),
          { label: 'Photo', icon: 'image-outline', onPress: photo },
          { label: 'Movie, place or book', icon: 'film-outline', onPress: onPick },
        ]}
      />
    </View>
  );
}
