import { useState } from 'react';
import { Text, View } from 'react-native';
import { Link } from 'expo-router';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Screen } from '@/components/Screen';
import { LargeTitle, MediaBlock, PressScale, Rise, Segmented, SectionLabel, usePop } from '@/components/ui';
import { itemById, lists, type ListKind } from '@/data/mock';
import { useSaved } from '@/state/saved';
import { useTheme } from '@/theme';

const KINDS: [string, ListKind][] = [['Watch', 'watch'], ['Read', 'read'], ['Play', 'play'], ['Visit', 'visit']];

export default function Lists() {
  const { colors } = useTheme();
  const [tab, setTab] = useState(0);
  const rows = lists[KINDS[tab][1]];

  return (
    <Screen>
      <Rise><LargeTitle>Lists</LargeTitle></Rise>
      <Rise index={1}><Segmented options={KINDS.map((k) => k[0])} value={tab} onChange={setTab} /></Rise>
      <Rise index={2}>
        <SectionLabel>{`${rows.length} saved · sorted by friend score`}</SectionLabel>
        <Animated.View key={tab} entering={FadeIn.duration(250)} layout={LinearTransition} style={{ backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden' }}>
          {rows.map((r) => <ListRow key={r.itemId} itemId={r.itemId} from={r.from} />)}
        </Animated.View>
        <Text style={{ fontSize: 13, color: colors.muted, paddingHorizontal: 16, paddingTop: 8 }}>Tick an item to check in and rate it.</Text>
      </Rise>
    </Screen>
  );
}

function ListRow({ itemId, from }: { itemId: string; from: string }) {
  const { colors } = useTheme();
  const { done, toggleDone } = useSaved();
  const item = itemById(itemId);
  const on = done.has(itemId);
  const pop = usePop(on);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingHorizontal: 16, borderBottomWidth: 0.5, borderBottomColor: colors.sep, opacity: on ? 0.5 : 1 }}>
      <PressScale onPress={() => toggleDone(itemId)} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`Mark ${item.title} done`} style={{ width: 44, height: 44, marginLeft: -10, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={[{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: on ? colors.accent : colors.muted, backgroundColor: on ? colors.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }, pop]}>
          {on && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
        </Animated.View>
      </PressScale>
      <MediaBlock color={item.color} width={40} height={54} radius={6} />
      <Link href={`/item/${item.id}`} asChild>
        <PressScale haptic={false} style={{ flex: 1 }}>
          <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{item.title}</Text>
          <Text style={{ fontSize: 13, color: colors.muted, marginTop: 2 }}>{item.meta}</Text>
          <Text style={{ fontSize: 13, color: colors.link, marginTop: 3 }}>{from}</Text>
        </PressScale>
      </Link>
    </View>
  );
}
