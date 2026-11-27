import { useState } from 'react';
import { Text, View } from 'react-native';
import { Link, router, useLocalSearchParams } from 'expo-router';
import Animated, { FadeIn } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Screen } from '@/components/Screen';
import { Avatar, MediaBlock, PressScale, Rise, Segmented } from '@/components/ui';
import { friendById, tasteMatch, topTen } from '@/data/mock';
import { useTheme } from '@/theme';

const CATS = ['Movies', 'TV', 'Books', 'Places', 'Games'] as const;
const ART = ['#3A4A6B', '#6B3A4A', '#5A5A3A', '#3A6B5A', '#4A3A6B'];

export default function FriendProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const friend = friendById(id);
  const { colors } = useTheme();
  const [cat, setCat] = useState(0);
  const first = friend.name.split(' ')[0];
  const list = (topTen[friend.id] ?? topTen.aisha)[CATS[cat]];

  return (
    <View style={{ flex: 1 }}>
      <Screen tabs={false} gap={18} style={{ paddingTop: 70 }}>
        <Rise style={{ alignItems: 'center', gap: 8 }}>
          <Avatar initials={friend.initials} color={friend.color} size={92} />
          <Text style={{ fontSize: 28, fontWeight: '800', letterSpacing: -0.6, color: colors.text, marginTop: 4 }}>{friend.name}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name={friend.isPublic ? 'globe-outline' : 'lock-closed-outline'} size={14} color={colors.muted} />
            <Text style={{ fontSize: 15, color: colors.muted }}>{friend.isPublic ? 'Public' : 'Private'} profile · {friend.city}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
            <PressScale style={{ minHeight: 36, paddingHorizontal: 18, borderRadius: 18, justifyContent: 'center', backgroundColor: colors.fill }}>
              <Text style={{ fontSize: 15, fontWeight: '600', color: colors.text }}>Friends</Text>
            </PressScale>
            <Link href="/check-in" asChild>
              <PressScale style={{ minHeight: 36, paddingHorizontal: 18, borderRadius: 18, justifyContent: 'center', backgroundColor: colors.accent }}>
                <Text style={{ fontSize: 15, fontWeight: '600', color: colors.onAccent }}>Send a pick</Text>
              </PressScale>
            </Link>
          </View>
        </Rise>

        <Rise index={1} style={{ flexDirection: 'row', backgroundColor: colors.card, borderRadius: 16, paddingVertical: 14 }}>
          <Stat value="214" label="Check-ins" />
          <Stat value="38" label="Friends" divider />
          <Stat value={`${tasteMatch[CATS[cat]]}%`} label="Taste match" highlight />
        </Rise>

        <Rise index={2}><Segmented options={[...CATS]} value={cat} onChange={setCat} /></Rise>

        <Rise index={3}>
          <Text style={{ fontSize: 22, fontWeight: '800', color: colors.text, paddingHorizontal: 4, paddingBottom: 8 }}>{`${first}'s Top 10 ${CATS[cat]}`}</Text>
          <Animated.View key={cat} entering={FadeIn.duration(250)} style={{ backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden' }}>
            {list.map(([title, sub], i) => (
              <View key={title} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 16, borderBottomWidth: 0.5, borderBottomColor: colors.sep }}>
                <Text style={{ width: 26, fontSize: 22, fontWeight: '800', color: colors.link }}>{i + 1}</Text>
                <MediaBlock color={ART[cat]} width={30} height={40} radius={4} />
                <Text style={{ flex: 1, fontSize: 16, color: colors.text }}>{title}</Text>
                <Text style={{ fontSize: 14, color: colors.muted }}>{sub}</Text>
              </View>
            ))}
          </Animated.View>
        </Rise>
      </Screen>

      <PressScale onPress={() => router.back()} accessibilityLabel="Back" style={{ position: 'absolute', top: 54, left: 16, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill }}>
        <Ionicons name="chevron-back" size={20} color={colors.text} />
      </PressScale>
    </View>
  );
}

function Stat({ value, label, divider, highlight }: { value: string; label: string; divider?: boolean; highlight?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', borderLeftWidth: divider ? 0.5 : 0, borderRightWidth: divider ? 0.5 : 0, borderColor: colors.sep }}>
      <Text style={{ fontSize: 22, fontWeight: '700', color: highlight ? colors.link : colors.text }}>{value}</Text>
      <Text style={{ fontSize: 12, color: colors.muted }}>{label}</Text>
    </View>
  );
}
