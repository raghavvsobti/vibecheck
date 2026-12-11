import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BricolageGrotesque_800ExtraBold } from '@expo-google-fonts/bricolage-grotesque/800ExtraBold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ActivityIndicator, Pressable, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '@/state/auth';
import { display, ThemeProvider, useTheme } from '@/theme';

function RootStack() {
  const { colors, isDark } = useTheme();
  const { status, retry, loadError, signOut } = useAuth();
  if (status === 'loading') {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  if (status === 'offline' || status === 'serverError') {
    const offline = status === 'offline';
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 32 }}>
        <Text style={{ ...display, fontSize: 20, color: colors.text, textAlign: 'center' }}>{offline ? 'You are offline' : 'Something is wrong on the server'}</Text>
        <Text style={{ fontSize: 15, color: colors.muted, textAlign: 'center' }}>
          {offline ? 'Check your connection. You are still signed in.' : 'You are signed in, but your profile could not load. Send this message to whoever runs the app:'}
        </Text>
        {loadError ? (
          <Text selectable style={{ fontSize: 13, color: colors.text, textAlign: 'center', backgroundColor: colors.card, borderRadius: 10, padding: 12, overflow: 'hidden' }}>
            {loadError}
          </Text>
        ) : null}
        <Pressable onPress={retry} style={{ minHeight: 44, paddingHorizontal: 22, borderRadius: 12, justifyContent: 'center', backgroundColor: colors.accent, marginTop: 4 }}>
          <Text style={{ fontSize: 16, fontWeight: '600', color: colors.onAccent }}>Try again</Text>
        </Pressable>
        <Pressable onPress={signOut} style={{ minHeight: 44, paddingHorizontal: 22, justifyContent: 'center' }}>
          <Text style={{ fontSize: 15, color: colors.muted }}>Sign out</Text>
        </Pressable>
      </View>
    );
  }
  return (
    <>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Screen name="auth-callback" options={{ animation: 'fade' }} />
        <Stack.Protected guard={status === 'signedOut'}>
          <Stack.Screen name="sign-in" options={{ animation: 'fade' }} />
        </Stack.Protected>
        <Stack.Protected guard={status === 'needsProfile'}>
          <Stack.Screen name="onboarding" options={{ animation: 'fade' }} />
        </Stack.Protected>
        <Stack.Protected guard={status === 'ready'}>
          <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
          <Stack.Screen name="check-in" options={{ presentation: 'modal' }} />
          <Stack.Screen name="settings" options={{ presentation: 'modal' }} />
          <Stack.Screen name="edit-profile" options={{ presentation: 'modal' }} />
          <Stack.Screen name="party/new" options={{ presentation: 'modal' }} />
          <Stack.Screen name="pick" options={{ presentation: 'modal' }} />
          <Stack.Screen name="send" options={{ presentation: 'modal' }} />
          <Stack.Screen name="recap" options={{ animation: 'fade' }} />
          <Stack.Screen name="blocked" options={{ presentation: 'modal' }} />
          <Stack.Screen name="item/[id]" />
          <Stack.Screen name="friend/[id]" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 20_000, retry: 1 } } }));
  // Titles and stickers use the display face. If it fails to load, the app still opens with the system font.
  const [fontsReady, fontError] = useFonts({ Bricolage: BricolageGrotesque_800ExtraBold });
  if (!fontsReady && !fontError) return <View style={{ flex: 1, backgroundColor: '#0F1226' }} />;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <QueryClientProvider client={client}>
            <AuthProvider>
              <RootStack />
            </AuthProvider>
          </QueryClientProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
