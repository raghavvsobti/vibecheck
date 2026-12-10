import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import * as Sharing from 'expo-sharing';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState, type ComponentRef } from 'react';
import { Platform, ScrollView, Share, Text, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { captureRef } from 'react-native-view-shot';
import { Aurora } from './fx/Aurora';
import { GlowRing } from './fx/GlowRing';
import { Poster } from './Poster';
import { PressScale } from './ui';
import { useAllHistory, useFriendsPicks, useMyItems } from '@/hooks/data';
import { topCategories, type Profile, type Verdict } from '@/lib/types';
import { compare, persona, surprisePool, vibeCheck, weekStreak } from '@/lib/vibe';
import { useTheme, verdictLabel } from '@/theme';
import { DUR, ease } from '@/theme/motion';

type IconName = keyof typeof Ionicons.glyphMap;
const catLabel = (c: string) => topCategories.find((t) => t.category === c)?.label ?? 'Activities';

/** Small all-caps label used on the vibe cards. */
function Eyebrow({ children, color }: { children: string; color: string }) {
  return <Text style={{ fontSize: 11, fontWeight: '800', letterSpacing: 1.4, color }}>{children.toUpperCase()}</Text>;
}

/** The score ring and one-line result for an item, from friends' verdicts. */
export function VibeCheckHeader({ counts }: { counts: Record<Verdict, number> }) {
  const { colors } = useTheme();
  const v = vibeCheck(counts);
  const ring = !v ? undefined : v.tone === 'pass' ? [colors.glow[2], colors.ok, colors.glow[2]] : v.tone === 'mixed' ? [colors.verdictFg.timepass, colors.glow[1], colors.verdictFg.timepass] : [colors.glow[1], colors.muted, colors.glow[1]];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
      <GlowRing value={v ? v.pct / 100 : 0} size={84} stroke={8} colors={ring}>
        <Text style={{ fontSize: 22, fontWeight: '800', color: colors.text }}>{v ? `${v.pct}` : '?'}</Text>
      </GlowRing>
      <View style={{ flex: 1, gap: 3 }}>
        <Eyebrow color={colors.muted}>Vibe check</Eyebrow>
        <Text style={{ fontSize: 21, fontWeight: '800', letterSpacing: -0.3, color: colors.text }}>{v ? v.label : 'Not checked yet'}</Text>
        <Text style={{ fontSize: 14, lineHeight: 19, color: colors.text2 }}>{v ? v.line : 'No friend has rated this. Be the first to check it.'}</Text>
      </View>
    </View>
  );
}

/** Your vibe type, built from what you check in. On your own profile you can share it as a picture. */
export function VibeTypeCard({ profile, isSelf }: { profile: Profile; isSelf: boolean }) {
  const { colors } = useTheme();
  const all = useAllHistory(profile.id);
  const p = useMemo(() => persona(all.data), [all.data]);
  const streak = useMemo(() => weekStreak(all.data), [all.data]);
  const cardRef = useRef<ComponentRef<typeof View>>(null);
  if (all.isLoading) return null;
  const first = profile.displayName.split(' ')[0];
  const text = `${isSelf ? 'My' : `${first}'s`} vibe type on VibeCheck: ${p.title}. ${p.tone}. ${p.top.slice(0, 3).map((t) => `${t.count} ${catLabel(t.category)}`).join(', ')}.`;
  const share = async () => {
    try {
      if (Platform.OS === 'web' || !(await Sharing.isAvailableAsync())) throw new Error('no image share');
      const uri = await captureRef(cardRef, { format: 'png', quality: 0.95, result: 'tmpfile', handleGLSurfaceViewOnAndroid: true });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'My vibe card', UTI: 'public.png' });
    } catch {
      await Share.share({ message: text }).catch(() => {});
    }
  };
  return (
    <View style={{ gap: 10 }}>
      <View ref={cardRef} collapsable={false} style={{ borderRadius: 22, overflow: 'hidden', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.sep }}>
        <Aurora strength={0.5} animated={false} />
        <View style={{ padding: 18, gap: 14 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={p.icon as IconName} size={28} color={colors.onAccent} />
            </View>
            <View style={{ flex: 1 }}>
              <Eyebrow color={colors.text2}>{isSelf ? 'Your vibe type' : `${first}'s vibe type`}</Eyebrow>
              <Text style={{ fontSize: 28, fontWeight: '900', letterSpacing: -0.8, color: colors.text }}>{p.title}</Text>
              <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text2 }}>{p.tone}</Text>
              {streak >= 2 ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 4 }}>
                  <Ionicons name="flame" size={14} color={colors.verdictFg.timepass} />
                  <Text style={{ fontSize: 13, fontWeight: '800', color: colors.verdictFg.timepass }}>{`${streak} week streak`}</Text>
                </View>
              ) : null}
            </View>
          </View>
          {p.top.length ? (
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {p.top.slice(0, 3).map((t) => (
                <View key={t.category} style={{ flex: 1, paddingVertical: 10, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.28)', alignItems: 'center' }}>
                  <Text style={{ fontSize: 22, fontWeight: '800', color: colors.text }}>{t.count}</Text>
                  <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: colors.text2 }}>{catLabel(t.category)}</Text>
                </View>
              ))}
            </View>
          ) : null}
          <Text style={{ fontSize: 12, fontWeight: '700', color: colors.text2 }}>{`VibeCheck · @${profile.handle}`}</Text>
        </View>
      </View>
      {isSelf ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <PressScale onPress={() => router.push('/recap')} accessibilityRole="button" style={{ flex: 1, minHeight: 46, borderRadius: 14, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent }}>
            <Ionicons name="play" size={16} color={colors.onAccent} />
            <Text style={{ fontSize: 15, fontWeight: '800', color: colors.onAccent }}>{`My ${new Date().getFullYear()} recap`}</Text>
          </PressScale>
          {p.total >= 3 ? (
            <PressScale onPress={share} accessibilityRole="button" style={{ flex: 1, minHeight: 46, borderRadius: 14, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill }}>
              <Ionicons name="share-social-outline" size={18} color={colors.text} />
              <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>Share card</Text>
            </PressScale>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** How your verdicts line up with a friend's: a match score, what you both loved and where you clash. */
export function VibeMatchCard({ friend }: { friend: Profile }) {
  const { colors } = useTheme();
  const mine = useAllHistory('me');
  const theirs = useAllHistory(friend.id);
  const c = useMemo(() => compare(mine.data, theirs.data), [mine.data, theirs.data]);
  if (mine.isLoading || theirs.isLoading) return null;
  const first = friend.displayName.split(' ')[0];
  const word = c.pct === null ? 'No overlap yet' : c.pct >= 80 ? 'Same vibe' : c.pct >= 55 ? 'Close vibes' : 'Opposite vibes';
  return (
    <View style={{ borderRadius: 22, overflow: 'hidden', backgroundColor: colors.card, padding: 16, gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
        <GlowRing value={(c.pct ?? 0) / 100} size={84} stroke={8}>
          <Text style={{ fontSize: 20, fontWeight: '800', color: colors.text }}>{c.pct === null ? '?' : `${c.pct}%`}</Text>
        </GlowRing>
        <View style={{ flex: 1, gap: 3 }}>
          <Eyebrow color={colors.muted}>{`You and ${first}`}</Eyebrow>
          <Text style={{ fontSize: 21, fontWeight: '800', letterSpacing: -0.3, color: colors.text }}>{word}</Text>
          <Text style={{ fontSize: 14, lineHeight: 19, color: colors.text2 }}>
            {c.shared ? `You both checked ${c.shared} ${c.shared === 1 ? 'thing' : 'things'}. You agree on ${c.bothLoved.length}.` : `Check in the same things as ${first} to see your match.`}
          </Text>
        </View>
      </View>
      {c.bothLoved.length ? (
        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>You both liked</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {c.bothLoved.slice(0, 12).map((it) => (
              <PressScale key={it.id} haptic={false} onPress={() => router.push(`/item/${it.id}`)} accessibilityLabel={it.title}>
                <Poster item={it} width={66} height={96} radius={8} />
              </PressScale>
            ))}
          </ScrollView>
        </View>
      ) : null}
      {c.clash.length ? (
        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>You clash on</Text>
          {c.clash.slice(0, 3).map(({ item, mine: m, theirs: t }) => (
            <PressScale key={item.id} haptic={false} onPress={() => router.push(`/item/${item.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Poster item={item} width={36} height={52} radius={6} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: '600', color: colors.text }}>{item.title}</Text>
                <Text numberOfLines={1} style={{ fontSize: 13, color: colors.muted }}>
                  <Text style={{ color: colors.verdictFg[m] }}>{`You: ${verdictLabel[m]}`}</Text>
                  {'  ·  '}
                  <Text style={{ color: colors.verdictFg[t] }}>{`${first}: ${verdictLabel[t]}`}</Text>
                </Text>
              </View>
            </PressScale>
          ))}
        </View>
      ) : null}
    </View>
  );
}

/** Pick for me: spins through friends' favourites you have not tried and lands on one. */
export function PickForMe() {
  const { colors } = useTheme();
  const picks = useFriendsPicks();
  const mine = useMyItems();
  const pool = useMemo(() => surprisePool(picks.data ?? [], new Set((mine.data ?? []).map((m) => m.itemId))), [picks.data, mine.data]);
  const [index, setIndex] = useState<number | null>(null);
  const [spinning, setSpinning] = useState(false);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearInterval(timer.current);
  }, []);
  if (pool.length < 2) return null;

  const spin = () => {
    if (spinning) return;
    setSpinning(true);
    let ticks = 0;
    const total = 14;
    timer.current = setInterval(() => {
      ticks += 1;
      setIndex(Math.floor(Math.random() * pool.length));
      if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
      if (ticks >= total) {
        if (timer.current) clearInterval(timer.current);
        setSpinning(false);
        if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      }
    }, 95);
  };
  const pick = index === null ? null : pool[index % pool.length];

  return (
    <View style={{ borderRadius: 22, overflow: 'hidden', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.sep }}>
      <Aurora strength={0.45} animated={false} />
      <View style={{ padding: 16, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Eyebrow color={colors.text2}>Cannot decide?</Eyebrow>
            <Text style={{ fontSize: 22, fontWeight: '900', letterSpacing: -0.4, color: colors.text }}>Pick for me</Text>
            <Text style={{ fontSize: 14, color: colors.text2 }}>{`One of ${pool.length} things your friends liked.`}</Text>
          </View>
          <PressScale onPress={spin} disabled={spinning} accessibilityRole="button" accessibilityLabel="Pick for me" style={{ minHeight: 48, paddingHorizontal: 20, borderRadius: 24, flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: colors.accent, opacity: spinning ? 0.7 : 1 }}>
            <Ionicons name="dice" size={20} color={colors.onAccent} />
            <Text style={{ fontSize: 16, fontWeight: '800', color: colors.onAccent }}>{pick ? 'Again' : 'Spin'}</Text>
          </PressScale>
        </View>
        {pick ? (
          <PressScale key={spinning ? 'spin' : pick.item.id} haptic={false} disabled={spinning} onPress={() => router.push(`/item/${pick.item.id}`)} accessibilityRole="button" accessibilityLabel={`Open ${pick.item.title}`}>
            <Animated.View entering={spinning ? FadeIn.duration(60) : ZoomIn.duration(DUR.slow).easing(ease)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: 16, backgroundColor: 'rgba(0,0,0,0.32)' }}>
              <Poster item={pick.item} width={54} height={78} radius={8} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text numberOfLines={2} style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>{pick.item.title}</Text>
                {!spinning ? <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '600', color: colors.verdictFg[pick.verdict] }}>{`${pick.by} ${pick.verdict === 'loved' ? 'loved it' : 'liked it'}`}</Text> : null}
              </View>
              {!spinning ? <Ionicons name="chevron-forward" size={18} color={colors.text2} /> : null}
            </Animated.View>
          </PressScale>
        ) : null}
      </View>
    </View>
  );
}
