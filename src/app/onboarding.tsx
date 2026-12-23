import { Toggle } from '@/components/Toggle';
import { useEffect, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { KeyboardSafe } from '@/components/KeyboardSafe';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, PressScale, Rise } from '@/components/ui';
import { useDebounced } from '@/hooks/data';
import { avatarColor, initials, slug, validHandle } from '@/lib/format';
import { startWelcome } from '@/lib/invite';
import { repo } from '@/lib/repo';
import { useAuth } from '@/state/auth';
import { display, useTheme } from '@/theme';

export default function Onboarding() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { saveProfile } = useAuth();
  const [name, setName] = useState('');
  const [handle, setHandle] = useState('');
  const [touchedHandle, setTouchedHandle] = useState(false);
  const [city, setCity] = useState('');
  const [isPublic, setIsPublic] = useState(false);
  const [result, setResult] = useState<{ handle: string; free: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const checked = useDebounced(handle, 350);

  useEffect(() => {
    if (!validHandle(checked)) return;
    let alive = true;
    repo.isHandleFree(checked).then((f) => alive && setResult({ handle: checked, free: f })).catch(() => {});
    return () => {
      alive = false;
    };
  }, [checked]);
  const free = result && result.handle === handle ? result.free : null;

  const onName = (t: string) => {
    setName(t);
    if (!touchedHandle) setHandle(slug(t).replace(/-/g, '_').slice(0, 24));
  };
  const ok = name.trim().length >= 2 && validHandle(handle) && free !== false;
  const hint = !handle ? '' : !validHandle(handle) ? '3 to 24 letters, numbers or underscores' : free === false ? 'Taken. Try another.' : free ? 'Available' : 'Checking...';

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      // The quick start opens as soon as the app does.
      await startWelcome();
      await saveProfile({ handle, displayName: name.trim(), city: city.trim() || undefined, isPublic });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save. Try again.');
      setBusy(false);
    }
  };

  const field = [styles.input, { backgroundColor: colors.card, color: colors.text }];
  return (
    <KeyboardSafe style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: insets.top + 40, paddingBottom: insets.bottom + 30, paddingHorizontal: 24, gap: 18 }}>
        <Rise>
          <Text style={{ ...display, fontSize: 34, letterSpacing: -0.6, color: colors.text }}>Set up your profile</Text>
          <Text style={{ fontSize: 16, color: colors.muted, marginTop: 6 }}>Friends find you by name or handle.</Text>
        </Rise>
        {/* A live preview of how friends will see you. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.card, borderRadius: 20, padding: 14 }}>
          <Avatar initials={initials(name.trim() || '?')} color={avatarColor(handle || 'you')} size={56} />
          <View style={{ flex: 1 }}>
            <Text numberOfLines={1} style={{ ...display, fontSize: 21, color: name.trim() ? colors.text : colors.muted }}>{name.trim() || 'Your name'}</Text>
            <Text numberOfLines={1} style={{ fontSize: 15, color: colors.muted }}>{`@${handle || 'handle'}${city.trim() ? `, ${city.trim()}` : ''}`}</Text>
          </View>
        </View>
        <Rise index={1} style={{ gap: 10 }}>
          <TextInput value={name} onChangeText={onName} placeholder="Display name" accessibilityLabel="Display name" placeholderTextColor={colors.muted} autoComplete="name" style={field} />
          <TextInput
            value={handle}
            onChangeText={(t) => {
              setTouchedHandle(true);
              setHandle(t.toLowerCase().replace(/[^a-z0-9_]/g, ''));
            }}
            placeholder="handle"
            placeholderTextColor={colors.muted}
            autoCapitalize="none"
            autoCorrect={false}
            style={field}
          />
          {hint ? <Text style={{ fontSize: 13, color: free === false || (handle && !validHandle(handle)) ? colors.accent : colors.muted, paddingHorizontal: 4 }}>{hint}</Text> : null}
          <TextInput value={city} onChangeText={setCity} placeholder="City (optional)" placeholderTextColor={colors.muted} autoComplete="postal-address-locality" style={field} />
        </Rise>
        <Rise index={2}>
          <View style={{ backgroundColor: colors.card, borderRadius: 14, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>Public profile</Text>
              <Text style={{ fontSize: 14, color: colors.muted, marginTop: 2 }}>{isPublic ? 'Anyone can see your Top 10 lists.' : 'Only friends see your Top 10 lists and check-ins.'}</Text>
            </View>
            <Toggle value={isPublic} onValueChange={setIsPublic} trackColor={{ true: colors.accent }} />
          </View>
        </Rise>
        {error ? <Text style={{ color: colors.accent, fontSize: 14 }}>{error}</Text> : null}
        <Rise index={3}>
          <PressScale onPress={submit} disabled={!ok || busy} accessibilityRole="button" style={[styles.btn, { backgroundColor: colors.accent, opacity: ok ? 1 : 0.5 }]}>
            {busy ? <ActivityIndicator color={colors.onAccent} /> : <Text style={{ fontSize: 17, fontWeight: '800', color: colors.onAccent }}>Continue</Text>}
          </PressScale>
        </Rise>
      </ScrollView>
    </KeyboardSafe>
  );
}

const styles = StyleSheet.create({
  input: { minHeight: 52, borderRadius: 14, paddingHorizontal: 16, fontSize: 17 },
  btn: { minHeight: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
});
