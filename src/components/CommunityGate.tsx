import { useEffect, useState, type ReactNode } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ActivityIndicator, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '@/components/Text';
import { PressScale } from '@/components/ui';
import { NeutralAgeScreen, type AgeBand } from '@/components/NeutralAgeScreen';
import { useAuth } from '@/state/auth';
import { POLICY_LINKS, TERMS_VERSION, openPolicy } from '@/lib/safety';
import { supabase } from '@/lib/supabase';
import { display, useTheme } from '@/theme';

export function CommunityGate({ children }: { children: ReactNode }) {
  const { status, profile, demo, signOut } = useAuth();
  const { colors } = useTheme();
  const needsConsent = !demo && (status === 'ready' || status === 'needsProfile');
  const key = status + ':' + (profile?.id || '');
  const [result, setResult] = useState<{ key: string; accepted: boolean; uid: string; error?: boolean }>();
  const [attempt, setAttempt] = useState(0);
  const [ageBand, setAgeBand] = useState<AgeBand>();
  const [checkedUid, setCheckedUid] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    if (!needsConsent || !supabase) return;
    const db = supabase;
    (async () => {
      const session = (await db.auth.getSession()).data.session;
      if (!session) throw Error('Sign in again');
      const uid = session.user.id;
      const cache = 'vibecheck-terms:' + TERMS_VERSION + ':' + uid;
      // Only cache consent confirmed by the backend; never grant consent from a local toggle.
      const known = (await AsyncStorage.getItem(cache)) === 'yes';
      const { data, error } = await db.rpc('community_terms_status');
      if (!active) return;
      if (error && !known) { setResult({ key, uid, accepted: false, error: true }); return; }
      const accepted = error ? known : data === TERMS_VERSION;
      setResult({ key, uid, accepted });
      if (accepted) { setAgeBand(undefined); setCheckedUid(undefined); await AsyncStorage.setItem(cache, 'yes'); }
      else await AsyncStorage.removeItem(cache);
    })().catch(() => { if (active) setResult({ key, uid: '', accepted: false, error: true }); });
    return () => { active = false; };
  }, [key, needsConsent, attempt]);
  // New accounts pass the neutral screen before email or Google sign-in.
  if (!demo && status === 'signedOut' && !ageBand) return <NeutralAgeScreen onContinue={setAgeBand} />;
  if (!needsConsent) return <>{children}</>;
  const current = result?.key === key ? result : undefined;
  if (current?.accepted) return <>{children}</>;
  if (current && !current.error && !ageBand) return <NeutralAgeScreen onContinue={setAgeBand} onSignOut={() => { setAgeBand(undefined); setCheckedUid(undefined); signOut(); }} />;
  const checked = !!current?.uid && checkedUid === current.uid;
  const accept = async () => {
    if (!checked || !ageBand || !supabase || !current?.uid || busy) return;
    setBusy(true); setError('');
    try {
      const { error } = await supabase.rpc('accept_community_terms', { terms_version: TERMS_VERSION, declared_age_band: ageBand });
      if (error) throw error;
      await AsyncStorage.setItem('vibecheck-terms:' + TERMS_VERSION + ':' + current.uid, 'yes');
      setResult({ ...current, accepted: true }); setAgeBand(undefined); setCheckedUid(undefined);
    } catch { setError('Could not save your acceptance. Try again.'); }
    finally { setBusy(false); }
  };
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 24, justifyContent: 'center', gap: 16 }}>
        <Text style={{ ...display, fontSize: 30, color: colors.text }}>Keep VibeCheck safe</Text>
        {!current ? <ActivityIndicator color={colors.accent} /> : current.error ? <>
          <Text style={{ color: colors.text2 }}>We could not verify your account’s community agreement. Try again when connected.</Text>
          <PressScale onPress={() => setAttempt(n => n + 1)} style={{ padding: 14, backgroundColor: colors.accent, borderRadius: 14 }}><Text style={{ color: colors.onAccent }}>Try again</Text></PressScale>
        </> : <>
          <Text style={{ color: colors.text2, lineHeight: 22 }}>Respect other people. Harassment, discrimination, threats, fraud, illegal sexual content and child sexual abuse or exploitation are prohibited. You can report inappropriate content or accounts and block users.</Text>
          <PressScale onPress={() => openPolicy(POLICY_LINKS.terms)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.link }}>Read the Terms and Community Guidelines</Text></PressScale>
          <PressScale onPress={() => openPolicy(POLICY_LINKS.privacy)} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ color: colors.link }}>Privacy policy</Text></PressScale>
          <PressScale onPress={() => setCheckedUid(checked ? undefined : current.uid)} accessibilityRole="checkbox" accessibilityState={{ checked }} style={{ padding: 14, backgroundColor: colors.card, borderRadius: 14 }}><Text style={{ color: colors.text }}>{checked ? '☑' : '☐'} I agree to the Terms and Community Guidelines.</Text></PressScale>
          {error ? <Text style={{ color: colors.accent }}>{error}</Text> : null}
          <PressScale onPress={accept} disabled={!checked || busy} style={{ padding: 15, backgroundColor: colors.accent, borderRadius: 14, opacity: checked ? 1 : 0.5 }}><Text style={{ color: colors.onAccent, fontWeight: '700', textAlign: 'center' }}>{busy ? 'Saving…' : 'Agree and continue'}</Text></PressScale>
        </>}
        <PressScale onPress={() => { setAgeBand(undefined); signOut(); }} style={{ padding: 10 }}><Text style={{ color: colors.link, textAlign: 'center' }}>Sign out</Text></PressScale>
        <PressScale onPress={() => openPolicy(POLICY_LINKS.deletion)} style={{ padding: 10 }}><Text style={{ color: colors.muted, textAlign: 'center' }}>Account deletion help</Text></PressScale>
      </ScrollView>
    </SafeAreaView>
  );
}
