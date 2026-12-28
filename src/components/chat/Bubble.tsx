import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { memo, useEffect, useRef } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { interpolate, runOnJS, useAnimatedStyle, useSharedValue, withDelay, withSequence, withTiming } from 'react-native-reanimated';
import { Text } from '@/components/Text';
import { Avatar } from '@/components/ui';
import type { Tick } from '@/lib/chatLive';
import { GONE, mediaName } from '@/lib/chatText';
import { avatarColor, initials } from '@/lib/format';
import type { ChatVerdict, Message, Profile, Quote } from '@/lib/types';
import { useTheme } from '@/theme';
import { ItemCard } from './ItemCard';
import { clock, isBigEmoji, tagNames } from './format';
import { Ticks, tickWords } from './Ticks';
import { VoiceNote } from './Voice';

export type BubbleActions = { reply: (m: Message) => void; menu: (m: Message) => void; retry: (m: Message) => void; jump: (id: string) => void; photo: (m: Message) => void; reactions: (m: Message) => void; heart: (m: Message) => void };

const REPLY_AT = 56;
const thump = () => {
  if (Platform.OS !== 'web') Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
};

/** Text with links you tap, and the names of tagged people standing out. */
function Linked({ text, color, tags }: { text: string; color: string; tags: string[] }) {
  const names = [...tags].sort((a, b) => b.length - a.length).map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const parts = text.split(new RegExp(`((?:https?:\\/\\/|www\\.)[^\\s<>]+[^\\s<>.,!?)\\]'"]${names.length ? `|@(?:${names.join('|')})` : ''})`, 'gi'));
  return parts.map((p, i) =>
    !(i % 2) ? (
      p
    ) : p.startsWith('@') ? (
      <Text key={i} style={{ color, fontWeight: '700' }}>
        {p}
      </Text>
    ) : (
      <Text key={i} accessibilityRole="link" onPress={() => Linking.openURL(/^https?:/i.test(p) ? p : `https://${p}`).catch(() => {})} style={{ color, textDecorationLine: 'underline' }}>
        {p}
      </Text>
    ),
  );
}

export function QuoteBox({ quote, bg, color, bar, onPress }: { quote: Quote; bg: string; color: string; bar: string; onPress?: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={`Reply to ${quote.name}: ${quote.text}`} style={{ flexDirection: 'row', borderRadius: 12, overflow: 'hidden', backgroundColor: bg, minWidth: 130 }}>
      <View style={{ width: 4, backgroundColor: bar }} />
      <View style={{ flexShrink: 1, flexGrow: 1, paddingHorizontal: 10, paddingVertical: 7 }}>
        <Text numberOfLines={1} style={{ fontSize: 13, fontWeight: '700', color: bar }}>{quote.name}</Text>
        <Text numberOfLines={2} style={{ fontSize: 14, lineHeight: 18, color, opacity: 0.85 }}>{quote.text}</Text>
      </View>
      {quote.url ? <Image source={{ uri: quote.url }} style={{ width: 48, alignSelf: 'stretch' }} contentFit="cover" /> : null}
    </Pressable>
  );
}

function BubbleBase({ m, tick, showName, showFace, startsDay, fresh, group, flash, act, verdicts, members, me, myTag }: { m: Message; tick: Tick | null; showName: boolean; showFace: boolean; startsDay: string | null; /** The line above what came in since you last looked. */ fresh?: string; group: boolean; flash: number; act: BubbleActions; verdicts?: ChatVerdict[]; members?: Profile[]; me: string; /** How others tag you. */ myTag?: string }) {
  const { colors } = useTheme();
  const bg = m.mine ? colors.accent : colors.card;
  const fg = m.mine ? colors.onAccent : colors.text;
  const soft = m.mine ? colors.onAccent : colors.muted;
  const shade = m.mine ? 'rgba(0,0,0,0.14)' : colors.fill;
  const tail = m.mine ? { borderBottomRightRadius: 6 } : { borderBottomLeftRadius: 6 };
  const big = !m.deleted && !m.media && !m.quote && isBigEmoji(m.body);
  const image = m.media?.kind === 'image' && !m.deleted ? m.media : null;
  const ratio = image?.w && image.h ? Math.min(1.6, Math.max(0.65, image.w / image.h)) : 1;
  const free = !m.deleted && !m.status;
  const tags = m.mentions?.length ? ['Everyone', ...tagNames(members ?? []).filter((t) => m.mentions!.includes(t.id)).map((t) => t.tag), ...(m.mentions.includes(me) && myTag ? [myTag] : [])] : [];
  const stuck = m.status === 'failed' || m.status === 'waiting';

  // Slide right to reply.
  const x = useSharedValue(0);
  const armed = useSharedValue(false);
  const pan = Gesture.Pan()
    .enabled(free)
    .activeOffsetX(16)
    .failOffsetX(-12)
    .failOffsetY([-12, 12])
    .onUpdate((e) => {
      x.value = Math.max(0, e.translationX > REPLY_AT ? REPLY_AT + (e.translationX - REPLY_AT) * 0.2 : e.translationX);
      if (!armed.value && e.translationX > REPLY_AT) {
        armed.value = true;
        runOnJS(thump)();
      } else if (armed.value && e.translationX < REPLY_AT * 0.8) armed.value = false;
    })
    .onFinalize(() => {
      if (armed.value) runOnJS(act.reply)(m);
      armed.value = false;
      x.value = withTiming(0, { duration: 180 });
    });
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const arrow = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [8, REPLY_AT], [0, 1], 'clamp'), transform: [{ scale: interpolate(x.value, [8, REPLY_AT], [0.5, 1], 'clamp') }] }));

  // Lights up when you jump here from a quote.
  const glow = useSharedValue(0);
  useEffect(() => {
    if (flash) glow.set(withSequence(withTiming(1, { duration: 150 }), withDelay(700, withTiming(0, { duration: 500 }))));
  }, [flash, glow]);
  const lit = useAnimatedStyle(() => ({ opacity: glow.value * 0.35 }));

  const menu = () => {
    if (stuck) return act.retry(m);
    if (!free) return;
    thump();
    act.menu(m);
  };
  // Two quick taps: a heart.
  const lastTap = useRef(0);
  const tap = () => {
    if (stuck) return act.retry(m);
    const now = Date.now();
    if (free && now - lastTap.current < 280) {
      lastTap.current = 0;
      thump();
      act.heart(m);
    } else lastTap.current = now;
  };
  const what = m.deleted ? GONE : [m.quote ? `Reply to ${m.quote.name}: ${m.quote.text}.` : '', m.item ? `Shared ${m.item.title}.` : '', m.media ? mediaName[m.media.kind] : '', m.body].filter(Boolean).join(' ');
  const counts = [...(m.reactions ?? []).reduce((c, r) => c.set(r.emoji, (c.get(r.emoji) ?? 0) + 1), new Map<string, number>())];

  const meta = (over: boolean) => (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 3 }, over ? { position: 'absolute', right: 8, bottom: 7, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2 } : null]}>
      {m.editedAt ? <Text style={{ fontSize: 11, color: over ? '#FFF' : soft, opacity: over ? 1 : 0.8 }}>Edited</Text> : null}
      <Text style={{ fontSize: 11, color: over ? '#FFF' : soft, opacity: over ? 1 : 0.8 }}>{clock(m.createdAt)}</Text>
      {tick ? <Ticks tick={tick} on={over ? '#000000' : big ? colors.bg : bg} color={over ? '#FFF' : big ? colors.muted : soft} size={15} /> : null}
    </View>
  );

  return (
    <View>
      {startsDay ? (
        <View style={{ alignSelf: 'center', marginTop: 14, marginBottom: 8, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12, backgroundColor: colors.fill }}>
          <Text style={{ fontSize: 12, fontWeight: '600', color: colors.text2 }}>{startsDay}</Text>
        </View>
      ) : null}
      {fresh ? (
        <View style={{ marginTop: 10, marginBottom: 6, paddingVertical: 6, backgroundColor: colors.fill }}>
          <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text2, textAlign: 'center' }}>{fresh}</Text>
        </View>
      ) : null}
      <GestureDetector gesture={pan} touchAction="pan-y" userSelect="text">
        <View style={{ marginTop: showName ? 10 : 3, marginBottom: counts.length ? 16 : 0 }}>
          <Animated.View pointerEvents="none" style={[{ position: 'absolute', left: 14, top: 0, bottom: 0, justifyContent: 'center' }, arrow]}>
            <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="arrow-undo" size={16} color={colors.text} />
            </View>
          </Animated.View>
          <Animated.View style={[{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, justifyContent: m.mine ? 'flex-end' : 'flex-start', paddingHorizontal: 12 }, slide]}>
            {!m.mine && group ? <View style={{ width: 28 }}>{showFace ? <Avatar initials={initials(m.sender.displayName)} color={avatarColor(m.sender.id)} uri={m.sender.avatarUrl} size={28} /> : null}</View> : null}
            <View style={{ maxWidth: '80%', gap: 3, alignItems: m.mine ? 'flex-end' : 'flex-start' }}>
              {showName ? <Text style={{ fontSize: 12, fontWeight: '600', color: colors.muted, paddingHorizontal: 6 }}>{m.sender.displayName.split(' ')[0]}</Text> : null}
              {m.item && !m.deleted ? (
                <ItemCard
                  item={m.item}
                  verdicts={verdicts}
                  members={members}
                  me={me}
                  onHold={menu}
                  foot={
                    m.body ? null : (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
                        <Text style={{ fontSize: 11, color: colors.muted }}>{clock(m.createdAt)}</Text>
                        {tick ? <Ticks tick={tick} on={colors.card} color={colors.muted} size={15} /> : null}
                      </View>
                    )
                  }
                />
              ) : null}
              {m.body || m.media || m.deleted || !m.item ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  {Platform.OS === 'web' && free && m.mine ? <MenuButton onPress={menu} /> : null}
                  <Pressable
                    onLongPress={menu}
                    delayLongPress={280}
                    onPress={tap}
                    {...(Platform.OS === 'web' ? { onContextMenu: (e: { preventDefault: () => void }) => { e.preventDefault(); menu(); } } : null)}
                    accessible={m.media?.kind !== 'audio'}
                    accessibilityLabel={`${m.mine ? 'You' : m.sender.displayName}: ${what}, ${clock(m.createdAt)}${tick ? `, ${tickWords[tick]}` : ''}`}
                    accessibilityHint={free ? 'Tap twice for a heart. Hold for reactions, reply and more' : undefined}
                    accessibilityActions={free ? [{ name: 'longpress', label: 'Message options' }] : undefined}
                    onAccessibilityAction={menu}
                    style={[{ flexShrink: 1, borderRadius: 20, overflow: 'hidden', backgroundColor: big ? 'transparent' : bg }, big ? null : tail]}
                  >
                    {m.forwarded && !m.deleted ? (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 14, paddingTop: 8 }}>
                        <Ionicons name="arrow-redo-outline" size={13} color={soft} />
                        <Text style={{ fontSize: 12, fontStyle: 'italic', color: soft, opacity: 0.85 }}>Forwarded</Text>
                      </View>
                    ) : null}
                    {m.quote && !m.deleted ? (
                      <View style={{ padding: 6, paddingBottom: 0 }}>
                        <QuoteBox quote={m.quote} bg={shade} color={fg} bar={m.mine ? colors.onAccent : colors.link} onPress={() => act.jump(m.quote!.id)} />
                      </View>
                    ) : null}
                    {image ? (
                      <Pressable onPress={() => (stuck ? act.retry(m) : act.photo(m))} onLongPress={menu} delayLongPress={280} accessibilityRole="imagebutton" accessibilityLabel="Open photo" style={{ padding: 4 }}>
                        <View style={{ width: 236, height: Math.round(236 / ratio), borderRadius: 17, overflow: 'hidden', backgroundColor: shade, alignItems: 'center', justifyContent: 'center' }}>
                          {image.url ? <Image source={{ uri: image.url, cacheKey: image.path }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} contentFit="cover" cachePolicy="memory-disk" transition={120} /> : <Ionicons name="image-outline" size={34} color={soft} />}
                          {m.status === 'sending' ? <ActivityIndicator color="#FFF" size="large" /> : null}
                          {!m.body ? meta(true) : null}
                        </View>
                      </Pressable>
                    ) : null}
                    {m.media?.kind === 'audio' && !m.deleted ? (
                      <View style={{ paddingHorizontal: 8, paddingTop: 6, paddingBottom: m.body ? 0 : 6 }}>
                        <VoiceNote media={m.media} color={fg} track={shade} meta={m.body ? undefined : meta(false)} />
                      </View>
                    ) : null}
                    {m.deleted ? (
                      <View style={{ paddingHorizontal: 14, paddingVertical: 9, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8 }}>
                        <Ionicons name="ban-outline" size={15} color={soft} />
                        <Text style={{ fontSize: 15, fontStyle: 'italic', color: soft }}>{GONE}</Text>
                        {meta(false)}
                      </View>
                    ) : m.body ? (
                      <View style={{ paddingHorizontal: big ? 4 : 14, paddingTop: image ? 4 : 8, paddingBottom: big ? 20 : 8 }}>
                        <Text style={{ fontSize: big ? 42 : 16, lineHeight: big ? 50 : 21, color: fg }}>
<<<<<<< HEAD
                          <Linked text={m.body} color={m.mine ? colors.onAccent : colors.link} tags={tags} />
                          {/* Holds a place at the end of the last line, so the time fits next to it when there is room. */}
                          {big ? null : <Text style={{ fontSize: 11, color: 'transparent' }}>{`\u00A0\u00A0\u00A0${m.editedAt ? 'Edited\u00A0' : ''}${clock(m.createdAt).replace(' ', '\u00A0')}${tick ? '\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0' : ''}`}</Text>}
=======
                          <Linked text={m.body} color={m.mine ? colors.onAccent : colors.link} />
                          {/* Holds a place at the end of the last line, so the time fits next to it when there is room.
                              In the bubble's own color: inside other text, Android draws "transparent" as visible. */}
                          {big ? null : <Text style={{ fontSize: 11, color: bg }}>{`\u00A0\u00A0\u00A0${m.editedAt ? 'Edited\u00A0' : ''}${clock(m.createdAt).replace(' ', '\u00A0')}${tick ? '\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0' : ''}`}</Text>}
>>>>>>> main
                        </Text>
                        <View pointerEvents="none" style={{ position: 'absolute', right: big ? 4 : 12, bottom: big ? 2 : 7 }}>{meta(false)}</View>
                      </View>
                    ) : null}
                    <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.text }, lit]} />
                  </Pressable>
                  {Platform.OS === 'web' && free && !m.mine ? <MenuButton onPress={menu} /> : null}
                </View>
              ) : null}
              {stuck ? <Text style={{ fontSize: 12, fontWeight: '600', color: colors.muted }}>{m.status === 'failed' ? 'Not sent. Tap to try again.' : 'Sends when you have a signal'}</Text> : null}
              {counts.length ? (
                <Pressable onPress={() => act.reactions(m)} accessibilityRole="button" accessibilityLabel={`Reactions: ${counts.map(([e, n]) => `${n} ${e}`).join(', ')}`} hitSlop={8} style={[{ position: 'absolute', bottom: -15, flexDirection: 'row', alignItems: 'center', gap: 3, height: 25, borderRadius: 13, paddingHorizontal: 7, backgroundColor: colors.card, borderWidth: 2, borderColor: colors.bg, left: m.mine && Platform.OS === 'web' ? 42 : 10 }]}>
                  {counts.slice(0, 4).map(([e]) => <Text key={e} style={{ fontSize: 13 }}>{e}</Text>)}
                  {(m.reactions?.length ?? 0) > 1 ? <Text style={{ fontSize: 12, fontWeight: '700', color: colors.text2 }}>{m.reactions!.length}</Text> : null}
                </Pressable>
              ) : null}
            </View>
          </Animated.View>
        </View>
      </GestureDetector>
    </View>
  );
}

/** On a computer there is nothing to hold down, so each message has a small button. */
function MenuButton({ onPress }: { onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel="Message options" style={(s) => ({ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', opacity: (s as { hovered?: boolean }).hovered ? 1 : 0.35 })}>
      <Ionicons name="chevron-down" size={16} color={colors.muted} />
    </Pressable>
  );
}

export const Bubble = memo(BubbleBase);
