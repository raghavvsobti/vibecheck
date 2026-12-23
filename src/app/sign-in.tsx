import { AppMark } from '@/components/AppMark';
import { Sticker } from '@/components/fx/Sticker';
import { Sunburst } from '@/components/fx/Sunburst';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { KeyboardSafe } from '@/components/KeyboardSafe';
import Animated, { ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GoogleButton } from '@/components/GoogleButton';
import { PressScale } from '@/components/ui';
import { pendingInvite } from '@/lib/invite';
import { useAuth } from '@/state/auth';
import { display, useTheme, type Verdict } from '@/theme';

const WALL: { v: Verdict; x: `${number}%`; y: `${number}%`; size: number }[] = [
  { v: 'loved', x: '8%', y: '20%', size: 136 },
  { v: 'liked', x: '58%', y: '14%', size: 104 },
  { v: 'timepass', x: '50%', y: '54%', size: 124 },
  { v: 'skip', x: '12%', y: '62%', size: 86 },
];

export default function SignIn() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { demo, sendCode, verifyCode, signInWithGoogle, startDemo, linkError } = useAuth();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [error, setError] = useState('');

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError('');
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const submitEmail = () =>
    run(async () => {
      await sendCode(email.trim().toLowerCase());
      setStep('code');
    });
  const google = async () => {
    setGoogleBusy(true);
    setError('');
    try {
      await signInWithGoogle();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Google sign-in failed. Try again.');
    } finally {
      setGoogleBusy(false);
    }
  };
  const [invited, setInvited] = useState(false);
  useEffect(() => {
    pendingInvite().then((c) => setInvited(!!c));
  }, []);
  const submitCode = () => run(() => verifyCode(email.trim().toLowerCase(), code.trim()));
  const input = [styles.input, { backgroundColor: colors.card, color: colors.text, borderColor: colors.sep }];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '60%', overflow: 'hidden' }}>
        <Sunburst color={colors.wall} origin={{ x: 0.5, y: 0.55 }} spin />
        {WALL.map((w, i) => (
          <Animated.View key={w.v} entering={ZoomIn.delay(250 + i * 140).springify().damping(9).stiffness(170)} style={{ position: 'absolute', left: w.x, top: w.y }}>
            <Sticker verdict={w.v} size={w.size} shine={w.v === 'loved'} />
          </Animated.View>
        ))}
      </View>

      <KeyboardSafe style={[styles.bottom, { bottom: insets.bottom + 24 }]}>
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <AppMark size={46} />
            <Text style={[styles.brand, { color: colors.text }]}>VibeCheck</Text>
          </View>
          <Text style={[styles.tagline, { color: colors.text }]}>Loved it or skip it?{'\n'}Your friends already know.</Text>
        </View>
        <View style={{ gap: 10, marginTop: 12 }}>
          {demo ? (
            <>
              <PressScale onPress={() => run(startDemo)} accessibilityRole="button" style={[styles.btn, { backgroundColor: colors.accent }]}>
                {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={[styles.btnText, { color: colors.onAccent }]}>Try the demo</Text>}
              </PressScale>
              <Text style={[styles.fine, { color: colors.muted }]}>Demo mode. Data stays on this device. Add your Supabase keys to .env for real accounts.</Text>
            </>
          ) : step === 'email' ? (
            <>
              <GoogleButton onPress={google} busy={googleBusy} disabled={busy} />
              <View style={styles.or}>
                <View style={[styles.orLine, { backgroundColor: colors.sep }]} />
                <Text style={[styles.orText, { color: colors.muted }]}>or</Text>
                <View style={[styles.orLine, { backgroundColor: colors.sep }]} />
              </View>
              <TextInput
                value={email}
                onChangeText={setEmail}
                placeholder="you@email.com"
                placeholderTextColor={colors.muted}
                autoCapitalize="none"
                autoComplete="email"
                keyboardType="email-address"
                textContentType="emailAddress"
                returnKeyType="go"
                onSubmitEditing={submitEmail}
                style={input}
              />
              <PressScale onPress={submitEmail} disabled={busy || googleBusy || !email.includes('@')} accessibilityRole="button" style={[styles.btn, { backgroundColor: colors.accent, opacity: email.includes('@') ? 1 : 0.5 }]}>
                {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={[styles.btnText, { color: colors.onAccent }]}>Email me a code</Text>}
              </PressScale>
            </>
          ) : (
            <>
              <Text style={[styles.fine, { color: colors.muted }]}>{`Check ${email}. Tap the link in the email on this phone, or type the code if it shows one.`}</Text>
              <TextInput
                value={code}
                onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 8))}
                placeholder="Code"
                placeholderTextColor={colors.muted}
                keyboardType="number-pad"
                textContentType="oneTimeCode"
                autoComplete="one-time-code"
                autoFocus
                style={[input, { textAlign: 'center', letterSpacing: 8, ...display, fontSize: 24 }]}
              />
              <PressScale onPress={submitCode} disabled={busy || code.length < 6} accessibilityRole="button" style={[styles.btn, { backgroundColor: colors.accent, opacity: code.length >= 6 ? 1 : 0.5 }]}>
                {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={[styles.btnText, { color: colors.onAccent }]}>Verify</Text>}
              </PressScale>
              <PressScale onPress={() => { setStep('email'); setCode(''); setError(''); }} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={[styles.btnText, { color: colors.link }]}>Use a different email</Text>
              </PressScale>
            </>
          )}
          {invited ? <Text style={{ color: colors.text, fontSize: 15, fontWeight: '600', textAlign: 'center' }}>{"Your friend's invite is waiting. Sign in to open it."}</Text> : null}
          {linkError && !error ? <Text style={{ color: colors.accent, fontSize: 14, textAlign: 'center' }}>{`That link didn't work: ${linkError}. Send a new one.`}</Text> : null}
          {error ? <Text style={{ color: colors.accent, fontSize: 14, textAlign: 'center' }}>{error}</Text> : null}
        </View>
      </KeyboardSafe>
    </View>
  );
}

const styles = StyleSheet.create({
  bottom: { position: 'absolute', left: 24, right: 24, bottom: 0, gap: 14 },
  brand: { fontFamily: 'Bricolage', fontSize: 46, letterSpacing: -1.8 },
  tagline: { marginTop: 8, fontSize: 22, fontWeight: '600', lineHeight: 28 },
  input: { minHeight: 52, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16, fontSize: 17 },
  btn: { minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 17, fontWeight: '600' },
  fine: { fontSize: 12, lineHeight: 18, textAlign: 'center' },
  or: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 2 },
  orLine: { flex: 1, height: StyleSheet.hairlineWidth },
  orText: { fontSize: 13, fontWeight: '600' },
});
