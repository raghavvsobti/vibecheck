import { useState } from 'react';
import { Pressable, Switch, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import Animated, { FadeIn } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Avatar, MediaBlock, PressScale, Segmented, SectionLabel, Separator, usePop } from '@/components/ui';
import { itemById } from '@/data/mock';
import { useTheme, verdictLabel, verdicts, type Verdict } from '@/theme';

const KINDS: [string, string][] = [['Watched', 'ramayan'], ['Read', 'atomic'], ['Played', 'eldenring'], ['Visited', 'taj'], ['Did', 'kyoto']];

export default function CheckInSheet() {
  const { colors } = useTheme();
  const [kind, setKind] = useState(0);
  const [verdict, setVerdict] = useState<Verdict>('loved');
  const [note, setNote] = useState('');
  const [isPublic, setPublic] = useState(false);
  const item = itemById(KINDS[kind][1]);

  // TODO: insert into checkins, then send recommendations to the picked friends.
  const post = () => router.back();

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingHorizontal: 16, paddingTop: 8, gap: 18 }}>
      <View style={{ width: 36, height: 5, borderRadius: 3, backgroundColor: colors.sep, alignSelf: 'center' }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable onPress={() => router.back()} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ fontSize: 17, color: colors.link }}>Cancel</Text></Pressable>
        <Text style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>Check In</Text>
        <Pressable onPress={post} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ fontSize: 17, fontWeight: '600', color: colors.link }}>Post</Text></Pressable>
      </View>

      <Segmented options={KINDS.map((k) => k[0])} value={kind} onChange={setKind} />

      <Animated.View key={item.id} entering={FadeIn.duration(250)} style={{ backgroundColor: colors.card, borderRadius: 14, padding: 12, flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <MediaBlock color={item.color} width={52} height={72} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>{item.title}</Text>
          <Text style={{ fontSize: 13, color: colors.muted, marginTop: 3 }}>{item.meta}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.muted} />
      </Animated.View>

      <View>
        <SectionLabel>Your verdict</SectionLabel>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {verdicts.map((v) => <VerdictButton key={v} v={v} selected={v === verdict} onPress={() => setVerdict(v)} />)}
        </View>
      </View>

      <View style={{ backgroundColor: colors.card, borderRadius: 14, overflow: 'hidden' }}>
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="Add a note for your friends"
          placeholderTextColor={colors.muted}
          multiline
          accessibilityLabel="Note"
          style={{ minHeight: 64, paddingHorizontal: 16, paddingTop: 14, fontSize: 17, color: colors.text }}
        />
        <Separator />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, minHeight: 48 }}>
          <Text style={{ fontSize: 17, color: colors.text }}>Recommend to</Text>
          <View style={{ flexDirection: 'row' }}>
            <Avatar initials="AK" color="#5E9CFF" size={30} />
            <View style={{ marginLeft: -8 }}><Avatar initials="OR" color="#FF9F0A" size={30} /></View>
          </View>
        </View>
        <Separator />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, minHeight: 48 }}>
          <Text style={{ fontSize: 17, color: colors.text }}>Share publicly</Text>
          <Switch value={isPublic} onValueChange={setPublic} accessibilityLabel="Share publicly" />
        </View>
      </View>
      <Text style={{ fontSize: 13, color: colors.muted, paddingHorizontal: 16, marginTop: -10 }}>
        {isPublic ? 'Anyone with your public profile sees this.' : 'Only your friends see this check-in.'}
      </Text>
    </View>
  );
}

function VerdictButton({ v, selected, onPress }: { v: Verdict; selected: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const pop = usePop(selected);
  return (
    <Animated.View style={[{ width: '48%' }, selected ? pop : null]}>
      <PressScale
        onPress={onPress}
        accessibilityRole="radio"
        accessibilityState={{ selected }}
        style={{ minHeight: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? colors.verdictSolid[v] : colors.card }}
      >
        <Text style={{ fontSize: 17, fontWeight: '600', color: selected ? '#FFFFFF' : colors.text }}>{verdictLabel[v]}</Text>
      </PressScale>
    </Animated.View>
  );
}
