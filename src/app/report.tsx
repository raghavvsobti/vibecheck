import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text, TextInput } from '@/components/Text';
import { PressScale } from '@/components/ui';
import { REPORT_REASONS, submitReport, type ReportKind, type ReportReason } from '@/lib/safety';
import { display, useTheme } from '@/theme';

const KINDS: ReportKind[] = ['profile', 'checkin', 'message', 'recommendation', 'party', 'chat', 'safety'];
export default function ReportScreen() {
  const { kind, id, subject } = useLocalSearchParams<{ kind: string; id?: string; subject?: string }>();
  const { colors } = useTheme();
  const [reason, setReason] = useState<ReportReason | null>(null);
  const [details, setDetails] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState('');
  const valid = KINDS.includes(kind as ReportKind) && (kind === 'safety' || !!id);
  const send = async () => {
    if (busy || !reason || !valid) return;
    setBusy(true); setError('');
    try { setReceipt(await submitReport(kind as ReportKind, id, reason, details)); }
    catch { setError('Your report was not sent. Please check your connection and try again.'); }
    finally { setBusy(false); }
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['bottom']}>
      <ScrollView contentContainerStyle={{ padding: 22, gap: 14 }}>
        <PressScale onPress={() => router.back()} style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.link }}>Close</Text></PressScale>
        <Text style={{ ...display, fontSize: 28, color: colors.text }}>{receipt ? 'Report received' : 'Report a concern'}</Text>
        {receipt ? <><Text style={{ color: colors.text2 }}>Thank you. Your report is in the private moderation queue. We will review it and take appropriate action.</Text><Text selectable style={{ color: colors.muted }}>Reference: {receipt}</Text><PressScale onPress={() => router.back()} style={{ padding: 15, backgroundColor: colors.accent, borderRadius: 14 }}><Text style={{ color: colors.onAccent, textAlign: 'center' }}>Done</Text></PressScale></> : <>
          <Text style={{ color: colors.text2 }}>{subject || 'Choose the reason that best describes the issue. Reports are not shown to other users.'}</Text>
          {REPORT_REASONS.map(r => <PressScale key={r} onPress={() => setReason(r)} accessibilityRole="radio" accessibilityState={{ selected: r === reason }} style={{ padding: 15, borderRadius: 14, borderWidth: 1, borderColor: r === reason ? colors.accent : colors.sep, backgroundColor: colors.card }}><Text style={{ color: colors.text }}>{r}</Text></PressScale>)}
          <TextInput multiline maxLength={1000} value={details} onChangeText={setDetails} placeholder="Optional details. Do not include passwords or attach illegal images." placeholderTextColor={colors.muted} style={{ padding: 14, minHeight: 96, backgroundColor: colors.card, color: colors.text, borderRadius: 14, textAlignVertical: 'top' }} />
          {error ? <Text style={{ color: colors.accent }}>{error}</Text> : null}
          <PressScale onPress={send} disabled={busy || !reason || !valid} accessibilityRole="button" style={{ padding: 16, opacity: reason && valid ? 1 : 0.5, backgroundColor: colors.accent, borderRadius: 14 }}>
            {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={{ textAlign: 'center', color: colors.onAccent, fontWeight: '700' }}>Submit report</Text>}
          </PressScale>
        </>}
      </ScrollView>
    </SafeAreaView>
  );
}
