import Ionicons from '@expo/vector-icons/Ionicons';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Platform, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { ActionSheet } from '@/components/ActionSheet';
import { Text, TextInput } from '@/components/Text';
import { PressScale } from '@/components/ui';
import { newId, quoteOf } from '@/lib/chatLive';
import { draftOf, keepDraft } from '@/lib/chatStore';
import { repo } from '@/lib/repo';
import type { Media, Message, Outgoing } from '@/lib/types';
import { useTheme } from '@/theme';
import { QuoteBox } from './Bubble';
import { mayRecord, VoiceRecorder } from './Voice';

/** Phone photos are 4 to 12 MB. In a chat 1600 pixels is plenty. */
type Shot = { uri: string; width: number; height: number };
async function shrink(a: Shot): Promise<Media & { mimeType: string }> {
  const big = Math.max(a.width, a.height) > 1600;
  const ctx = ImageManipulator.manipulate(a.uri);
  if (big) ctx.resize(a.width >= a.height ? { width: 1600 } : { height: 1600 });
  const out = await (await ctx.renderAsync()).saveAsync({ compress: 0.75, format: SaveFormat.JPEG });
  return { kind: 'image', url: out.uri, w: out.width, h: out.height, mimeType: 'image/jpeg' };
}

export type ComposerState = { reply: Message | null; edit: Message | null };

/** Text field with everything around it: attach, reply, edit, voice, send. */
export function Composer({ chatId, draft, state, clear, send, onEdit, onPick, onError, bottom }: { chatId: string; draft?: string; state: ComposerState; clear: () => void; send: (out: Outgoing) => void; onEdit: (m: Message, body: string) => void; onPick: () => void; onError: (e: string) => void; bottom: number }) {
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
    if (Date.now() - told.current > 4000) {
      told.current = Date.now();
      repo.setTyping(chatId, true).catch(() => {});
    }
    if (quiet.current) clearTimeout(quiet.current);
    quiet.current = setTimeout(stopTyping, 5000);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => stopTyping, [chatId]);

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
    send(out({ body }));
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
        send(out({ body: caption, media: await shrink(a) }));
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
            <TextInput
              ref={input}
              value={text}
              onChangeText={typed}
              placeholder="Message"
              placeholderTextColor={colors.muted}
              autoFocus={!!draft}
              multiline
              maxLength={2000}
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
              style={{ flex: 1, minHeight: 44, maxHeight: 120, fontSize: 16, color: colors.text, backgroundColor: colors.card, borderRadius: 22, paddingHorizontal: 16, paddingTop: 11, paddingBottom: 11 }}
            />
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
