import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Sticker } from '@/components/fx/Sticker';
import { Sunburst } from '@/components/fx/Sunburst';
import { Poster } from '@/components/Poster';
import { Text } from '@/components/Text';
import { Avatar, EmptyState, PressScale } from '@/components/ui';
import { Refresher } from '@/components/Refresher';
import { useAllHistory, useMatches, useProfileView } from '@/hooks/data';
import { useRefresh } from '@/hooks/refresh';
import { avatarColor, initials } from '@/lib/format';
import { blend } from '@/lib/home';
import { categoryLabel, type Item, type Verdict } from '@/lib/types';
import { compare } from '@/lib/vibe';
import { useAuth } from '@/state/auth';
import { display, ink, useTheme } from '@/theme';

function Row({ item, verdict, action }: { item: Item; verdict?: Verdict; action: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
      <PressScale haptic={false} onPress={() => router.push(`/item/${item.id}`)} accessibilityRole="button" accessibilityLabel={`${item.title}, open details`} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Poster item={item} width={46} height={62} radius={8} />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>{item.title}</Text>
          <Text numberOfLines={1} style={{ fontSize: 13, color: colors.muted }}>{[categoryLabel[item.category], item.subtitle].filter(Boolean).join(', ')}</Text>
        </View>
        {verdict ? <Sticker verdict={verdict} size={34} /> : null}
      </PressScale>
      {action}
    </View>
  );
}

function Section({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ backgroundColor: colors.card, borderRadius: 22, padding: 14 }}>
      <Text accessibilityRole="header" style={{ ...display, fontSize: 21, letterSpacing: -0.4, color: colors.text }}>{title}</Text>
      <Text style={{ fontSize: 13, color: colors.muted, marginBottom: 4 }}>{note}</Text>
      {children}
    </View>
  );
}

/** You and one friend, blended: what both want, what each can show the other, and one pick when you cannot decide. */
export default function BlendScreen() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { profile: me } = useAuth();
  const view = useProfileView(id);
  const mine = useAllHistory('me');
  const theirs = useAllHistory(id);
  const matches = useMatches();
  const pull = useRefresh('profile', 'history', 'matches');
  const [lucky, setLucky] = useState<Item | null>(null);

  const friend = view.data?.profile;
  const first = friend?.displayName.split(' ')[0] ?? 'Friend';
  const loading = mine.isLoading || theirs.isLoading || view.isLoading;
  const b = useMemo(
    () => blend(mine.data, theirs.data, (matches.data ?? []).filter((m) => m.friend.id === id).map((m) => m.item)),
    [mine.data, theirs.data, matches.data, id],
  );
  const pct = useMemo(() => compare(mine.data, theirs.data).pct, [mine.data, theirs.data]);
  // The pool for "Pick for us": things neither of you has done first, then what your friend loved.
  const pool = [...b.together, ...b.fromThem.map((c) => c.item)];
  const plan = (item: Item) => router.push({ pathname: '/party/new', params: { itemId: item.id, invite: id } });
  const small = (label: string, onPress: () => void, primary = false) => (
    <PressScale onPress={onPress} accessibilityRole="button" style={{ minHeight: 38, paddingHorizontal: 14, borderRadius: 19, justifyContent: 'center', backgroundColor: primary ? colors.accent : colors.fill }}>
      <Text style={{ fontSize: 14, fontWeight: '700', color: primary ? colors.onAccent : colors.text }}>{label}</Text>
    </PressScale>
  );
  const empty = !loading && !pool.length && !b.fromMe.length && !b.again.length;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView refreshControl={<Refresher {...pull} offset={insets.top} />} contentContainerStyle={{ paddingBottom: insets.bottom + 32 }} showsVerticalScrollIndicator={false}>
        <View style={{ height: 250 + insets.top, overflow: 'hidden', justifyContent: 'flex-end', padding: 18 }}>
          <Sunburst color={colors.wall} />
          <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
            <View style={{ borderRadius: 40, borderWidth: 3, borderColor: ink.chalk }}>
              <Avatar initials={initials(me?.displayName ?? 'You')} color={avatarColor(me?.id ?? 'me')} uri={me?.avatarUrl} size={68} />
            </View>
            <View style={{ borderRadius: 40, borderWidth: 3, borderColor: ink.chalk, marginLeft: -18 }}>
              <Avatar initials={initials(friend?.displayName ?? '?')} color={avatarColor(id)} uri={friend?.avatarUrl} size={68} />
            </View>
            {pct !== null ? (
              <View style={{ marginLeft: 12, paddingHorizontal: 12, height: 34, borderRadius: 17, justifyContent: 'center', backgroundColor: ink.mango, transform: [{ rotate: '-4deg' }] }}>
                <Text style={{ ...display, fontSize: 18, color: ink.black }}>{`${pct}% match`}</Text>
              </View>
            ) : null}
          </View>
          <Text accessibilityRole="header" style={{ ...display, fontSize: 36, lineHeight: 38, letterSpacing: -1.2, color: '#FFFFFF' }}>{`You + ${first}`}</Text>
          <Text style={{ fontSize: 16, fontWeight: '600', color: 'rgba(255,255,255,0.85)' }}>What to do together, from both your tastes.</Text>
        </View>
        <PressScale onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back" style={{ position: 'absolute', top: insets.top + 8, left: 12, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.3)' }}>
          <Ionicons name="chevron-back" size={24} color="#FFFFFF" />
        </PressScale>

        <View style={{ padding: 16, gap: 14 }}>
          {loading ? <ActivityIndicator color={colors.accent} style={{ marginTop: 30 }} /> : null}
          {empty ? <EmptyState title="Nothing to blend yet" body={`Check in a few things, and ask ${first} to do the same. Then come back.`} /> : null}

          {pool.length > 1 ? (
            <PressScale onPress={() => setLucky(pool[Math.floor(Math.random() * pool.length)])} accessibilityRole="button" style={{ minHeight: 56, borderRadius: 28, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: ink.magenta }}>
              <Ionicons name="dice" size={20} color="#FFFFFF" />
              <Text style={{ fontSize: 17, fontWeight: '800', color: '#FFFFFF' }}>{lucky ? 'Pick another' : 'Pick for us'}</Text>
            </PressScale>
          ) : null}
          {lucky ? (
            <Animated.View key={lucky.id} entering={ZoomIn.duration(220)} style={{ backgroundColor: colors.card, borderRadius: 22, overflow: 'hidden' }}>
              <Poster item={lucky} height={170} radius={0} backdrop />
              <View style={{ padding: 14, gap: 10 }}>
                <Text numberOfLines={2} style={{ ...display, fontSize: 24, lineHeight: 27, color: colors.text }}>{lucky.title}</Text>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {small('Plan it', () => plan(lucky), true)}
                  {small('Open', () => router.push(`/item/${lucky.id}`))}
                </View>
              </View>
            </Animated.View>
          ) : null}

          {b.together.length ? (
            <Section title="You both saved" note="Neither of you has done these yet.">
              {b.together.map((item) => <Row key={item.id} item={item} action={small('Plan it', () => plan(item), true)} />)}
            </Section>
          ) : null}
          {b.fromThem.length ? (
            <Section title={`${first} can show you`} note={`${first} rated these well. New to you.`}>
              {b.fromThem.map((c) => <Row key={c.id} item={c.item} verdict={c.verdict} action={small('Plan it', () => plan(c.item))} />)}
            </Section>
          ) : null}
          {b.fromMe.length ? (
            <Section title={`You can show ${first}`} note={`You rated these well. New to ${first}.`}>
              {b.fromMe.map((c) => <Row key={c.id} item={c.item} verdict={c.verdict} action={small('Send', () => router.push({ pathname: '/send', params: { itemId: c.item.id, to: id } }))} />)}
            </Section>
          ) : null}
          {b.again.length ? (
            <Section title="Both loved" note="Worth doing again, together this time.">
              {b.again.map((item) => <Row key={item.id} item={item} verdict="loved" action={small('Plan it', () => plan(item))} />)}
            </Section>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}
