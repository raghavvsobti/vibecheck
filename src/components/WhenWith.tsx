import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { Avatar, PressScale, SectionLabel } from './ui';
import { DateSheet, PickerField, dateLabel } from './DatePicker';
import { avatarColor, initials } from '@/lib/format';
import type { Profile } from '@/lib/types';
import { useTheme } from '@/theme';

// Rough answers for people who do not remember the date. Each maps to a date that far back.
const ROUGH: [string, number][] = [
  ['Last week', 7],
  ['Last month', 30],
  ['A few months ago', 100],
  ['Last year', 365],
  ['Long time ago', 1100],
];

export type WhenWithValue = { doneOn?: string; withIds: string[]; withText?: string };

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const daysAgo = (n: number) => iso(new Date(Date.now() - n * 86400000));

/** When it happened (Today, Yesterday or a date) and who you were with. Both optional. */
export function WhenWith({ value, onChange, friends }: { value: WhenWithValue; onChange: (v: WhenWithValue) => void; friends: Profile[] }) {
  const { colors } = useTheme();
  const today = daysAgo(0);
  const yesterday = daysAgo(1);
  const custom = !!value.doneOn && value.doneOn !== today && value.doneOn !== yesterday;
  const [picking, setPicking] = useState(custom);
  const [open, setOpen] = useState(false);
  const [rough, setRough] = useState<string | null>(null);

  const chip = (label: string, on: boolean, onPress: () => void) => (
    <PressScale key={label} haptic={false} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ minHeight: 38, paddingHorizontal: 16, borderRadius: 19, justifyContent: 'center', borderWidth: 1, borderColor: on ? colors.text : colors.sep, backgroundColor: on ? colors.text : 'transparent' }}>
      <Text style={{ fontSize: 15, fontWeight: '600', color: on ? colors.bg : colors.text }}>{label}</Text>
    </PressScale>
  );
  
  return (
    <View style={{ gap: 18 }}>
      <View style={{ gap: 8 }}>
        <SectionLabel>When</SectionLabel>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {chip('Today', !picking && !rough && (!value.doneOn || value.doneOn === today), () => { setPicking(false); setRough(null); onChange({ ...value, doneOn: undefined }); })}
          {chip('Yesterday', !picking && !rough && value.doneOn === yesterday, () => { setPicking(false); setRough(null); onChange({ ...value, doneOn: yesterday }); })}
          {ROUGH.map(([label, n]) => chip(label, !picking && rough === label, () => { setPicking(false); setRough(label); onChange({ ...value, doneOn: daysAgo(n) }); }))}
          {chip('Exact date', picking, () => { setPicking(true); setRough(null); setOpen(true); })}
        </View>
        {picking ? (
          <PickerField label="Date" value={custom && value.doneOn ? dateLabel(new Date(value.doneOn + 'T00:00:00')) : undefined} placeholder="Pick the date" onPress={() => setOpen(true)} />
        ) : null}
        <DateSheet visible={open} onClose={() => setOpen(false)} value={value.doneOn ? new Date(value.doneOn + 'T00:00:00') : null} max={new Date()} title="When did it happen?" onPick={(d) => onChange({ ...value, doneOn: iso(d) })} />
      </View>

      <View style={{ gap: 8 }}>
        <SectionLabel>With (optional)</SectionLabel>
        {friends.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 12, paddingHorizontal: 2 }}>
            {friends.map((f) => {
              const on = value.withIds.includes(f.id);
              return (
                <PressScale
                  key={f.id}
                  haptic={false}
                  onPress={() => onChange({ ...value, withIds: on ? value.withIds.filter((x) => x !== f.id) : [...value.withIds, f.id] })}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  accessibilityLabel={`With ${f.displayName}`}
                  style={{ alignItems: 'center', gap: 4, width: 60 }}
                >
                  <View style={{ borderRadius: 27, borderWidth: 2, borderColor: on ? colors.text : 'transparent', padding: 2 }}>
                    <Avatar initials={initials(f.displayName)} color={avatarColor(f.id)} uri={f.avatarUrl} size={44} />
                  </View>
                  <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: on ? '700' : '500', color: on ? colors.text : colors.muted }}>{f.displayName.split(' ')[0]}</Text>
                </PressScale>
              );
            })}
          </ScrollView>
        ) : null}
        <TextInput
          value={value.withText ?? ''}
          onChangeText={(t) => onChange({ ...value, withText: t })}
          placeholder="Others, like Mom or college gang"
          placeholderTextColor={colors.muted}
          accessibilityLabel="Who else you were with"
          maxLength={60}
          style={{ fontSize: 16, color: colors.text, backgroundColor: colors.card, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12 }}
        />
      </View>
    </View>
  );
}
