import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BricolageGrotesque_800ExtraBold } from '@expo-google-fonts/bricolage-grotesque/800ExtraBold';
import { InstrumentSans_400Regular } from '@expo-google-fonts/instrument-sans/400Regular';
import { InstrumentSans_500Medium } from '@expo-google-fonts/instrument-sans/500Medium';
import { InstrumentSans_600SemiBold } from '@expo-google-fonts/instrument-sans/600SemiBold';
import { InstrumentSans_700Bold } from '@expo-google-fonts/instrument-sans/700Bold';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, useWindowDimensions, View } from 'react-native';
import { Text } from '@/components/Text';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { enableFreeze } from 'react-native-screens';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '@/state/auth';
import { useLocationBeacon } from '@/state/location';
import { FRAME_MAX, framed } from '@/lib/frame';
import { display, ink, ThemeProvider, useTheme } from '@/theme';

// Screens you are not looking at stop re-rendering, which keeps scrolling smooth on the one you are.
enableFreeze(true);

function RootStack() {
  const { colors, isDark } = useTheme();
  const { status, retry, loadError, signOut } = useAuth();
  useLocationBeacon(status === 'ready');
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
          <Stack.Screen name="story/[id]" options={{ animation: 'fade' }} />
          <Stack.Screen name="blocked" options={{ presentation: 'modal' }} />
          <Stack.Screen name="chats/index" />
          <Stack.Screen name="chats/[id]" />
          <Stack.Screen name="chats/new" options={{ presentation: 'modal' }} />
          <Stack.Screen name="map" options={{ animation: 'fade' }} />
          <Stack.Screen name="item/[id]" />
          <Stack.Screen name="friend/[id]" />
        </Stack.Protected>
      </Stack>
    </>
  );
}

/**
 * On a wide browser window, keep the app a phone-sized column in the middle, with the VibeCheck wordmark beside it.
 * Phones, and narrow browser windows, get the full width as before.
 */
function WebFrame({ children }: { children: ReactNode }) {
  const { width } = useWindowDimensions();
  const { colors } = useTheme();
  if (!framed(width)) return <>{children}</>;
  return (
    <View style={{ flex: 1, flexDirection: 'row', justifyContent: 'center', backgroundColor: colors.card }}>
      {width >= 1100 ? (
        <View style={{ flex: 1, alignItems: 'flex-end', justifyContent: 'center', paddingRight: 48, maxWidth: 360 }}>
          <View style={{ gap: 10, maxWidth: 260 }}>
            <Text style={{ ...display, fontSize: 44, lineHeight: 44, color: ink.magenta }}>vibe</Text>
            <Text style={{ ...display, fontSize: 44, lineHeight: 44, color: colors.text, marginTop: -10 }}>check</Text>
            <Text style={{ fontSize: 16, lineHeight: 22, color: colors.muted }}>What your friends loved, liked and skipped. Same account as the phone app.</Text>
          </View>
        </View>
      ) : null}
      <View style={{ width: FRAME_MAX, maxWidth: '100%', borderLeftWidth: 1, borderRightWidth: 1, borderColor: colors.sep, overflow: 'hidden', backgroundColor: colors.bg }}>{children}</View>
      {width >= 1100 ? <View style={{ flex: 1, maxWidth: 360 }} /> : null}
    </View>
  );
}

export default function RootLayout() {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { staleTime: 20_000, retry: 1 } } }));
  // Titles and stickers use the display face. If it fails to load, the app still opens with the system font.
  const [fontsReady, fontError] = useFonts({ Bricolage: BricolageGrotesque_800ExtraBold, Body: InstrumentSans_400Regular, BodyMedium: InstrumentSans_500Medium, BodySemi: InstrumentSans_600SemiBold, BodyBold: InstrumentSans_700Bold });
  if (!fontsReady && !fontError) return <View style={{ flex: 1, backgroundColor: '#0F1226' }} />;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <ThemeProvider>
          <QueryClientProvider client={client}>
            <AuthProvider>
              <WebFrame>
                <RootStack />
              </WebFrame>
            </AuthProvider>
          </QueryClientProvider>
        </ThemeProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
