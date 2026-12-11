import { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { Avatar, PressScale, SectionLabel } from './ui';
import { daysInMonth } from '@/lib/birthdays';
import { avatarColor, initials } from '@/lib/format';
import type { Profile } from '@/lib/types';
import { useTheme } from '@/theme';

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
  const [d, m, y] = value.doneOn ? value.doneOn.split('-').reverse() : ['', '', ''];
  const [day, setDay] = useState(custom ? String(Number(d)) : '');
  const [month, setMonth] = useState(custom ? String(Number(m)) : '');
  const [year, setYear] = useState(custom ? y : String(new Date().getFullYear()));

  const tryDate = (dd: string, mm: string, yy: string) => {
    const D = Number(dd), M = Number(mm), Y = Number(yy);
    const ok = M >= 1 && M <= 12 && Y >= 1950 && D >= 1 && D <= daysInMonth(M, Y) && new Date(Y, M - 1, D) <= new Date();
    onChange({ ...value, doneOn: ok ? iso(new Date(Y, M - 1, D)) : undefined });
  };
  const dateError = picking && day && month && year.length === 4 && !value.doneOn ? 'Pick a real date, not in the future.' : '';

  const chip = (label: string, on: boolean, onPress: () => void) => (
    <PressScale key={label} haptic={false} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ minHeight: 38, paddingHorizontal: 16, borderRadius: 19, justifyContent: 'center', borderWidth: 1, borderColor: on ? colors.text : colors.sep, backgroundColor: on ? colors.text : 'transparent' }}>
      <Text style={{ fontSize: 15, fontWeight: '600', color: on ? colors.bg : colors.text }}>{label}</Text>
    </PressScale>
  );
  const box = { fontSize: 17, color: colors.text, backgroundColor: colors.fill, borderRadius: 10, paddingVertical: 10, textAlign: 'center' as const };

  return (
    <View style={{ gap: 18 }}>
      <View style={{ gap: 8 }}>
        <SectionLabel>When</SectionLabel>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {chip('Today', !picking && (!value.doneOn || value.doneOn === today), () => { setPicking(false); onChange({ ...value, doneOn: undefined }); })}
          {chip('Yesterday', !picking && value.doneOn === yesterday, () => { setPicking(false); onChange({ ...value, doneOn: yesterday }); })}
          {chip('Pick a date', picking, () => { setPicking(true); tryDate(day, month, year); })}
        </View>
        {picking ? (
          <View style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput value={day} onChangeText={(t) => { const v = t.replace(/\D/g, '').slice(0, 2); setDay(v); tryDate(v, month, year); }} placeholder="DD" placeholderTextColor={colors.muted} keyboardType="number-pad" accessibilityLabel="Day" style={[box, { width: 64 }]} />
              <TextInput value={month} onChangeText={(t) => { const v = t.replace(/\D/g, '').slice(0, 2); setMonth(v); tryDate(day, v, year); }} placeholder="MM" placeholderTextColor={colors.muted} keyboardType="number-pad" accessibilityLabel="Month" style={[box, { width: 64 }]} />
              <TextInput value={year} onChangeText={(t) => { const v = t.replace(/\D/g, '').slice(0, 4); setYear(v); tryDate(day, month, v); }} placeholder="YYYY" placeholderTextColor={colors.muted} keyboardType="number-pad" accessibilityLabel="Year" style={[box, { width: 84 }]} />
            </View>
            {dateError ? <Text style={{ fontSize: 13, color: colors.accent, paddingHorizontal: 4 }}>{dateError}</Text> : null}
          </View>
        ) : null}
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
