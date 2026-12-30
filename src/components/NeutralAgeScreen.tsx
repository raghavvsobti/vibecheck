import { useEffect, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text, TextInput } from '@/components/Text';
import { PressScale } from '@/components/ui';
import { display, useTheme } from '@/theme';

export type AgeBand = '13-15' | '16-17' | '18+';
const BLOCK_KEY = 'vibecheck-age-ineligible-v1';
export function NeutralAgeScreen({ onContinue, onSignOut }: { onContinue: (band: AgeBand) => void; onSignOut?: () => void }) {
  const { colors } = useTheme();
  const [month, setMonth] = useState('');
  const [day, setDay] = useState('');
  const [year, setYear] = useState('');
  const [blocked, setBlocked] = useState<boolean | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { AsyncStorage.getItem(BLOCK_KEY).then(value => setBlocked(value === '1')).catch(() => setBlocked(null)); }, []);
  const next = async () => {
    const m = Number(month), d = Number(day), y = Number(year);
    const date = new Date(y, m - 1, d);
    const now = new Date();
    if (year.length !== 4 || !month || !day || y < 1900 || date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d || date > now) {
      setError('Enter a valid date.'); return;
    }
    const age = now.getFullYear() - y - (now.getMonth() < m - 1 || (now.getMonth() === m - 1 && now.getDate() < d) ? 1 : 0);
    // Do not transmit or retain a date of birth. Only the account's age band is recorded.
    setMonth(''); setDay(''); setYear('');
    if (age < 13) {
      setBlocked(true);
      await AsyncStorage.setItem(BLOCK_KEY, '1').catch(() => {});
      return;
    }
    onContinue(age < 16 ? '13-15' : age < 18 ? '16-17' : '18+');
  };
  const style = { color: colors.text, backgroundColor: colors.card, borderRadius: 12, padding: 14, fontSize: 18, flex: 1 };
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24, gap: 18 }}>
      <Text style={{ ...display, fontSize: 30, color: colors.text }}>{blocked ? 'VibeCheck is not available' : 'When were you born?'}</Text>
      {blocked === null ? <Text style={{ color: colors.muted }}>Checking eligibility…</Text> : blocked ? <Text style={{ color: colors.text2 }}>You cannot continue to use VibeCheck on this device.</Text> : <>
        <Text style={{ color: colors.text2 }}>We use your age to set appropriate account safety controls. Your full date of birth is not saved.</Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TextInput accessibilityLabel="Birth month" placeholder="MM" placeholderTextColor={colors.muted} keyboardType="number-pad" maxLength={2} value={month} onChangeText={setMonth} style={style} />
          <TextInput accessibilityLabel="Birth day" placeholder="DD" placeholderTextColor={colors.muted} keyboardType="number-pad" maxLength={2} value={day} onChangeText={setDay} style={style} />
          <TextInput accessibilityLabel="Birth year" placeholder="YYYY" placeholderTextColor={colors.muted} keyboardType="number-pad" maxLength={4} value={year} onChangeText={setYear} style={{ ...style, flex: 1.5 }} />
        </View>
        {!!error && <Text style={{ color: colors.accent }}>{error}</Text>}
        <PressScale onPress={next} style={{ padding: 15, backgroundColor: colors.accent, borderRadius: 14 }}><Text style={{ color: colors.onAccent, textAlign: 'center', fontWeight: '700' }}>Continue</Text></PressScale>
      </>}
      {onSignOut && <PressScale onPress={onSignOut} style={{ padding: 12 }}><Text style={{ color: colors.link, textAlign: 'center' }}>Sign out</Text></PressScale>}
    </ScrollView>
  </SafeAreaView>;
}
