import { AppMark } from '@/components/AppMark';
import { Aurora } from '@/components/fx/Aurora';
import { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GoogleButton } from '@/components/GoogleButton';
import { PressScale } from '@/components/ui';
import { useAuth } from '@/state/auth';
import { useTheme } from '@/theme';
import { enter } from '@/theme/motion';

const TILES = ['#B5653A', '#3A4A6B', '#6A8CAF', '#7A7A55', '#8A2E3B', '#4A3A6B', '#3A6B5A', '#C08A4A', '#5E9CFF', '#6E3B22', '#2E5E4E', '#9A4A6A', '#44342A', '#B33A2A', '#3B5B8A', '#7A5A2A'];

export default function SignIn() {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const tile = (width + 60 - 30) / 4;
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
  const submitCode = () => run(() => verifyCode(email.trim().toLowerCase(), code.trim()));
  const input = [styles.input, { backgroundColor: colors.card, color: colors.text, borderColor: colors.sep }];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Aurora strength={0.85} />
      <View style={[styles.wall, { opacity: 0.38, transform: [{ rotate: '-8deg' }] }]}>
        {TILES.map((c, i) => (
          <Animated.View
            key={i}
            entering={FadeIn.delay((i % 4) * 60 + Math.floor(i / 4) * 80).duration(600)}
            style={{ width: tile, height: tile * 1.45, borderRadius: 12, backgroundColor: c }}
          />
        ))}
      </View>
      <LinearGradient colors={['transparent', colors.bg]} locations={[0, 0.45]} style={styles.fade} />

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={[styles.bottom, { paddingBottom: insets.bottom + 24 }]}>
        <Animated.View entering={enter(2)}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <AppMark size={46} />
            <Text style={[styles.brand, { color: colors.text }]}>VibeCheck</Text>
          </View>
          <Text style={[styles.tagline, { color: colors.text }]}>Loved it or skip it?{'\n'}Check the vibe with your friends.</Text>
        </Animated.View>
        <Animated.View entering={enter(3)} style={{ gap: 10, marginTop: 12 }}>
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
                style={[input, { textAlign: 'center', letterSpacing: 8, fontSize: 24, fontWeight: '700' }]}
              />
              <PressScale onPress={submitCode} disabled={busy || code.length < 6} accessibilityRole="button" style={[styles.btn, { backgroundColor: colors.accent, opacity: code.length >= 6 ? 1 : 0.5 }]}>
                {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={[styles.btnText, { color: colors.onAccent }]}>Verify</Text>}
              </PressScale>
              <PressScale onPress={() => { setStep('email'); setCode(''); setError(''); }} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={[styles.btnText, { color: colors.link }]}>Use a different email</Text>
              </PressScale>
            </>
          )}
          {linkError && !error ? <Text style={{ color: colors.accent, fontSize: 14, textAlign: 'center' }}>{`That link didn't work: ${linkError}. Send a new one.`}</Text> : null}
          {error ? <Text style={{ color: colors.accent, fontSize: 14, textAlign: 'center' }}>{error}</Text> : null}
        </Animated.View>
      </KeyboardAvoidingView>
    </View>
  );
}

const styles = StyleSheet.create({
  wall: { position: 'absolute', top: -20, left: -30, right: -30, flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  fade: { position: 'absolute', left: 0, right: 0, top: 160, bottom: 0 },
  bottom: { position: 'absolute', left: 24, right: 24, bottom: 0, gap: 14 },
  brand: { fontSize: 44, fontWeight: '900', letterSpacing: -1.6 },
  tagline: { marginTop: 8, fontSize: 22, fontWeight: '600', lineHeight: 28 },
  input: { minHeight: 52, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 16, fontSize: 17 },
  btn: { minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 17, fontWeight: '600' },
  fine: { fontSize: 12, lineHeight: 18, textAlign: 'center' },
  or: { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 2 },
  orLine: { flex: 1, height: StyleSheet.hairlineWidth },
  orText: { fontSize: 13, fontWeight: '600' },
});
