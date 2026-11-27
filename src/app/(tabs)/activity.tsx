import { useState } from 'react';
import { Text, View } from 'react-native';
import { Link } from 'expo-router';
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Screen } from '@/components/Screen';
import { Avatar, LargeTitle, MediaBlock, PressScale, Rise, SectionLabel, Separator } from '@/components/ui';
import { useTheme, verdictLabel, verdicts, type Verdict } from '@/theme';

// The synced card comes from watch history (Netflix export, Trakt, or Android now-playing).
// See src/lib/watchSync.ts.
export default function Activity() {
  const { colors } = useTheme();
  const [choice, setChoice] = useState<Verdict | null>(null);
  const [accepted, setAccepted] = useState(false);

  return (
    <Screen>
      <Rise><LargeTitle>Activity</LargeTitle></Rise>

      <Rise index={1}>
        <Animated.View layout={LinearTransition.springify().damping(18)} style={{ backgroundColor: colors.card, borderRadius: 22, overflow: 'hidden' }}>
          <View>
            <MediaBlock color="#8A4A2A" height={150} radius={0} label="Ep. 78 · finished 11:02 PM" />
            <View style={{ position: 'absolute', left: 14, top: 12, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.55)' }}>
              <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '600' }}>From your Netflix history</Text>
            </View>
          </View>
          <View style={{ padding: 16, gap: 12 }}>
            {choice === null ? (
              <Animated.View key="ask" entering={FadeIn} exiting={FadeOut} style={{ gap: 12 }}>
                <Text style={{ fontSize: 20, fontWeight: '700', lineHeight: 25, color: colors.text }}>You finished watching Ramayan. How was it?</Text>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {verdicts.map((v) => (
                    <PressScale
                      key={v}
                      onPress={() => setChoice(v)}
                      accessibilityRole="button"
                      style={{ width: '48.5%', minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.verdictBg[v] }}
                    >
                      <Text style={{ fontSize: 16, fontWeight: '600', color: colors.verdictFg[v] }}>{verdictLabel[v]}</Text>
                    </PressScale>
                  ))}
                </View>
              </Animated.View>
            ) : (
              <Animated.View key="done" entering={FadeIn.springify()} exiting={FadeOut} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.okBg, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="checkmark" size={22} color={colors.ok} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>Posted: {verdictLabel[choice]}</Text>
                  <Text style={{ fontSize: 14, color: colors.muted }}>Aisha, Omar and 36 friends see it.</Text>
                </View>
                <PressScale onPress={() => setChoice(null)} style={{ minHeight: 44, justifyContent: 'center' }}>
                  <Text style={{ fontSize: 15, fontWeight: '600', color: colors.link }}>Undo</Text>
                </PressScale>
              </Animated.View>
            )}
          </View>
        </Animated.View>
      </Rise>

      <Rise index={2} style={{ backgroundColor: colors.card, borderRadius: 16, padding: 12, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <MediaBlock color="#3A6B5A" width={40} height={56} radius={6} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 12, fontWeight: '600', color: colors.muted }}>FROM YOUR PRIME VIDEO HISTORY</Text>
          <Text style={{ fontSize: 15, color: colors.text, marginTop: 3 }}>You watched 4 episodes of <Text style={{ fontWeight: '600' }}>Panchayat</Text>. Rate it?</Text>
        </View>
        <Link href="/check-in" asChild>
          <PressScale style={{ minHeight: 32, paddingHorizontal: 14, borderRadius: 16, justifyContent: 'center', backgroundColor: colors.fill }}>
            <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text }}>Rate</Text>
          </PressScale>
        </Link>
      </Rise>

      <Rise index={3}>
        <SectionLabel>Today</SectionLabel>
        <View style={{ backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden' }}>
          <Row avatar={['AK', '#5E9CFF']} title={<><B>Aisha</B> sent you a pick: <B>Panchayat</B></>} sub={'"You\'ll love the village chaos." · 1h'} />
          <Separator />
          <Row avatar={['OR', '#FF9F0A']} title={<><B>Omar</B> watched your pick <B>Dune: Part Two</B></>} sub="Loved it · 3h" subColor={colors.verdictFg.loved} />
          <Separator />
          <Row
            avatar={['RH', '#FF6482']}
            title={<><B>Rania</B> {accepted ? 'is now your friend' : 'wants to be friends'}</>}
            sub="3 mutual friends"
            action={
              !accepted && (
                <PressScale onPress={() => setAccepted(true)} style={{ minHeight: 32, paddingHorizontal: 14, borderRadius: 16, justifyContent: 'center', backgroundColor: colors.accent }}>
                  <Text style={{ fontSize: 14, fontWeight: '600', color: colors.onAccent }}>Accept</Text>
                </PressScale>
              )
            }
          />
        </View>
      </Rise>
    </Screen>
  );
}

function B({ children }: { children: string }) {
  return <Text style={{ fontWeight: '600' }}>{children}</Text>;
}

function Row({ avatar, title, sub, subColor, action }: { avatar: [string, string]; title: React.ReactNode; sub: string; subColor?: string; action?: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, paddingHorizontal: 16 }}>
      <Avatar initials={avatar[0]} color={avatar[1]} size={40} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, lineHeight: 20, color: colors.text }}>{title}</Text>
        <Text style={{ fontSize: 13, color: subColor ?? colors.muted, fontWeight: subColor ? '600' : '400' }}>{sub}</Text>
      </View>
      {action}
    </View>
  );
}
