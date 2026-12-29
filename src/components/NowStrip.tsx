import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useState } from 'react';
import { Modal, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActionSheet } from '@/components/ActionSheet';
import { Sticker } from '@/components/fx/Sticker';
import { Poster } from '@/components/Poster';
import { Text } from '@/components/Text';
import { TitlePicker, type Source } from '@/components/TitlePicker';
import { Avatar, PressScale } from '@/components/ui';
import { useDoing, useDoingActions } from '@/hooks/data';
import { tell } from '@/lib/dialog';
import { doingWord } from '@/lib/doing';
import { avatarColor, initials } from '@/lib/format';
import type { Doing, Item } from '@/lib/types';
import { display, useTheme, verdictLabel, verdicts } from '@/theme';

const since = (iso: string) => {
  const m = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
  return m < 1 ? 'just now' : m < 60 ? `for ${m} min` : `for ${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
};
const FROM: Source[] = [
  { label: 'Watch list', kind: 'list', cats: ['movie', 'tv'], list: 'watch' },
  { label: 'Places', kind: 'list', cats: ['food', 'place', 'experience', 'adventure', 'country'], list: 'visit' },
  { label: 'Books', kind: 'list', cats: ['book'], list: 'read' },
  { label: 'Games', kind: 'list', cats: ['game'], list: 'play' },
];
const oops = () => tell('That did not work', 'Check your connection and try again.');

/** Home: what you are on, and what friends are on, right now. */
export function NowStrip() {
  const { colors } = useTheme();
  const { data } = useDoing();
  const { start } = useDoingActions();
  const insets = useSafeAreaInsets();
  const [picking, setPicking] = useState(false);
  if (!data) return null;
  return (
    <>
      <View style={{ gap: 10 }}>
        {data.mine ? (
          <Mine d={data.mine} />
        ) : (
          <PressScale onPress={() => setPicking(true)} accessibilityRole="button" accessibilityLabel="What are you up to? Tell your friends." style={{ height: 68, borderRadius: 22, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 10, borderWidth: 1.5, borderStyle: 'dashed', borderColor: colors.sep }}>
            <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill }}>
              <Ionicons name="add" size={22} color={colors.text} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{"I'm on..."}</Text>
              <Text style={{ fontSize: 13, color: colors.muted }}>Watching, eating, visiting</Text>
            </View>
          </PressScale>
        )}
        {data.friends.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 10, paddingHorizontal: 16 }}>
            {data.friends.map((d) => (
              <PressScale key={d.id} haptic={false} onPress={() => router.push(`/item/${d.item.id}`)} accessibilityRole="button" accessibilityLabel={`${d.user.displayName} is ${doingWord[d.item.category]} ${d.item.title}`} style={{ height: 68, maxWidth: 270, borderRadius: 22, paddingLeft: 10, paddingRight: 8, flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card }}>
                <Avatar initials={initials(d.user.displayName)} color={avatarColor(d.user.id)} uri={d.user.avatarUrl} size={40} />
                <Words top={`${d.user.displayName.split(' ')[0]} is ${doingWord[d.item.category]}`} title={d.item.title} />
                <Poster item={d.item} width={36} height={52} radius={9} />
              </PressScale>
            ))}
          </ScrollView>
        ) : null}
      </View>
      <Modal visible={picking} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => setPicking(false)}>
        <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 8, paddingHorizontal: 16, gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Text style={{ ...display, fontSize: 22, color: colors.text }}>What are you on?</Text>
            <PressScale onPress={() => setPicking(false)} accessibilityRole="button" accessibilityLabel="Close" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="close" size={24} color={colors.text} />
            </PressScale>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
          <TitlePicker
            sources={FROM}
            onPick={(item) => {
              setPicking(false);
              start.mutate(item, { onError: oops });
            }}
          />
          </ScrollView>
        </View>
      </Modal>
    </>
  );
}

function Words({ top, title, on }: { top: string; title: string; on?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexShrink: 1, minWidth: 90 }}>
      <Text numberOfLines={1} style={{ fontSize: 13, color: on ?? colors.muted }}>{top}</Text>
      <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: '700', color: on ?? colors.text }}>{title}</Text>
    </View>
  );
}

function Mine({ d }: { d: Doing }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  return (
    <>
      <PressScale onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`You are ${doingWord[d.item.category]} ${d.item.title}. Tap when you are done.`} style={{ height: 68, borderRadius: 22, paddingLeft: 8, paddingRight: 16, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.accent }}>
        <Poster item={d.item} width={36} height={52} radius={9} />
        <Words top={`You are ${doingWord[d.item.category]}, ${since(d.startedAt)}`} title={d.item.title} on={colors.onAccent} />
      </PressScale>
      <DoneSheet d={d} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

/** Finished early: say how it was, or just stop. */
function DoneSheet({ d, open, onClose }: { d: Doing; open: boolean; onClose: () => void }) {
  const { colors } = useTheme();
  const { answer, stop } = useDoingActions();
  return (
    <ActionSheet
      visible={open}
      onClose={onClose}
      header={
        <View style={{ gap: 14, paddingBottom: 6 }}>
          <View>
            <Text style={{ ...display, fontSize: 20, color: colors.text, textAlign: 'center' }}>Done? How was it?</Text>
            <Text numberOfLines={1} style={{ fontSize: 14, color: colors.muted, textAlign: 'center' }}>{d.item.title}</Text>
          </View>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {verdicts.map((v) => (
              <PressScale key={v} onPress={() => { onClose(); answer.mutate({ id: d.id, verdict: v }, { onError: oops }); }} accessibilityRole="button" accessibilityLabel={verdictLabel[v]} style={{ flex: 1, minHeight: 84, borderRadius: 18, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: colors.verdictBg[v] }}>
                <Sticker verdict={v} size={42} />
                <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '700', color: colors.verdictFg[v] }}>{verdictLabel[v]}</Text>
              </PressScale>
            ))}
          </View>
        </View>
      }
      options={[
        { label: 'Open the title', icon: 'information-circle-outline', onPress: () => router.push(`/item/${d.item.id}`) },
        { label: 'Stop, and do not ask', icon: 'close-circle-outline', onPress: () => stop.mutate({ id: d.id, ask: false }, { onError: oops }) },
      ]}
    />
  );
}

/** On a title's page. */
export function NowPill({ item }: { item: Item }) {
  const { colors } = useTheme();
  const { data } = useDoing();
  const { start } = useDoingActions();
  const [open, setOpen] = useState(false);
  const mine = data?.mine?.item.id === item.id ? data.mine : undefined;
  const word = doingWord[item.category];
  const label = mine ? `You are ${word === 'eating at' ? 'eating here' : word === 'visiting' ? 'here' : word}` : word === 'eating at' ? "I'm eating here" : word === 'visiting' ? "I'm here now" : `I'm ${word} it`;
  return (
    <>
      <PressScale onPress={() => (mine ? setOpen(true) : start.mutate(item, { onError: oops }))} disabled={start.isPending} accessibilityRole="button" accessibilityState={{ selected: !!mine }} accessibilityLabel={mine ? `${label}. Tap when you are done.` : `${label}. Tell your friends.`} style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: mine ? colors.accent : colors.card }}>
        <Ionicons name={mine ? 'radio-button-on' : 'radio-button-off'} size={18} color={mine ? colors.onAccent : colors.text} />
        <Text style={{ fontSize: 15, fontWeight: '700', color: mine ? colors.onAccent : colors.text }}>{label}</Text>
      </PressScale>
      {mine ? <DoneSheet d={mine} open={open} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

/** In the check-in: no verdict yet, because you are still on it. */
export function StillOnIt({ item }: { item: Item }) {
  const { colors } = useTheme();
  const { data } = useDoing();
  const { start } = useDoingActions();
  if (!data || data.mine?.item.id === item.id) return null;
  const word = doingWord[item.category];
  const text = word === 'eating at' ? "I'm still eating here" : word === 'visiting' ? "I'm still here" : `I'm still ${word} it`;
  return (
    <PressScale onPress={() => start.mutate(item, { onSuccess: () => router.back(), onError: oops })} disabled={start.isPending} accessibilityRole="button" style={{ minHeight: 60, borderRadius: 18, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card }}>
      <Ionicons name="time-outline" size={22} color={colors.text} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>{text}</Text>
        <Text style={{ fontSize: 13, color: colors.muted }}>Friends see it now. We ask how it was in 4 hours.</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.muted} />
    </PressScale>
  );
}
