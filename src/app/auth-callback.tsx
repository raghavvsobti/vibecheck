import { router } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Text } from '@/components/Text';
import { useAuth } from '@/state/auth';
import { useTheme } from '@/theme';

// On web, closes the Google popup and hands the result back to the window that opened it. No-op on phones.
WebBrowser.maybeCompleteAuthSession();

/** The email sign-in link and the Google sign-in redirect land here. AuthProvider reads the session from the link; this screen waits, then moves on. */
export default function AuthCallback() {
  const { colors } = useTheme();
  const { status, linkError } = useAuth();

  useEffect(() => {
    if (linkError || status === 'ready' || status === 'needsProfile') {
      const t = setTimeout(() => router.replace('/'), 300);
      return () => clearTimeout(t);
    }
  }, [status, linkError]);

  // Never strand someone here: if nothing happens, go back to the start.
  useEffect(() => {
    const t = setTimeout(() => router.replace('/'), 8000);
    return () => clearTimeout(t);
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: 14 }}>
      <ActivityIndicator color={colors.accent} />
      <Text style={{ fontSize: 15, color: colors.muted }}>Signing you in</Text>
    </View>
  );
}
