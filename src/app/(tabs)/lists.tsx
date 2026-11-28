import Ionicons from '@expo/vector-icons/Ionicons';
import { Link } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';
import { Poster } from '@/components/Poster';
import { Screen } from '@/components/Screen';
import { EmptyState, LargeTitle, PressScale, Rise, SectionLabel, Segmented, usePop } from '@/components/ui';
import { useLists, useSetDone } from '@/hooks/data';
import { listKinds, type ListEntry } from '@/lib/types';
import { useTheme } from '@/theme';

export default function Lists() {
  const { colors } = useTheme();
  const [tab, setTab] = useState(0);
  const { data, isLoading, isRefetching, refetch } = useLists(listKinds[tab].kind);
  const rows = data ?? [];

  return (
    <Screen onRefresh={refetch} refreshing={isRefetching}>
      <Rise><LargeTitle>Lists</LargeTitle></Rise>
      <Rise index={1}><Segmented options={listKinds.map((k) => k.label)} value={tab} onChange={setTab} /></Rise>
      <Rise index={2}>
        {isLoading ? (
          <ActivityIndicator color={colors.muted} style={{ marginTop: 30 }} />
        ) : rows.length === 0 ? (
          <EmptyState title="Nothing saved yet" body="Tap Add to list on a friend's pick and it shows up here." />
        ) : (
          <>
            <SectionLabel>{`${rows.length} saved`}</SectionLabel>
            <Animated.View key={tab} entering={FadeIn.duration(250)} layout={LinearTransition} style={{ backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden' }}>
              {rows.map((r) => <ListRow key={r.item.id} entry={r} />)}
            </Animated.View>
            <Text style={{ fontSize: 13, color: colors.muted, paddingHorizontal: 16, paddingTop: 8 }}>Tick an item when you finish it.</Text>
          </>
        )}
      </Rise>
    </Screen>
  );
}

function ListRow({ entry }: { entry: ListEntry }) {
  const { colors } = useTheme();
  const setDone = useSetDone();
  const { item } = entry;
  const on = !!entry.doneAt;
  const pop = usePop(on);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingHorizontal: 16, borderBottomWidth: 0.5, borderBottomColor: colors.sep, opacity: on ? 0.5 : 1 }}>
      <PressScale onPress={() => setDone.mutate({ id: item.id, done: !on })} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`Mark ${item.title} done`} style={{ width: 44, height: 44, marginLeft: -10, alignItems: 'center', justifyContent: 'center' }}>
        <Animated.View style={[{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: on ? colors.accent : colors.muted, backgroundColor: on ? colors.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }, pop]}>
          {on && <Ionicons name="checkmark" size={14} color="#FFFFFF" />}
        </Animated.View>
      </PressScale>
      <Poster item={item} width={40} height={54} radius={6} />
      <Link href={`/item/${item.id}`} asChild>
        <PressScale haptic={false} style={{ flex: 1 }}>
          <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{item.title}</Text>
          {item.subtitle ? <Text numberOfLines={1} style={{ fontSize: 13, color: colors.muted, marginTop: 2 }}>{item.subtitle}</Text> : null}
          {entry.recommendedBy ? <Text style={{ fontSize: 13, color: colors.link, marginTop: 3 }}>{`${entry.recommendedBy.displayName.split(' ')[0]} recommended`}</Text> : null}
        </PressScale>
      </Link>
    </View>
  );
}
