import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Sunburst } from '@/components/fx/Sunburst';
import { Text } from '@/components/Text';
import { Avatar, EmptyState, PressScale, RetryButton } from '@/components/ui';
import { useAcceptInvite, useInviteFrom } from '@/hooks/data';
import { avatarColor, initials } from '@/lib/format';
import { dropInvite, keepInvite, readCode } from '@/lib/invite';
import { useAuth } from '@/state/auth';
import { display, ink, useTheme } from '@/theme';

/**
 * An invite link opens here. It always asks before making you friends: a link on some web page can open this screen too.
 * Signed out, the code waits until you have an account.
 */
export default function InviteFrom() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { status } = useAuth();
  const code = readCode(String(useLocalSearchParams<{ code: string }>().code ?? '')) ?? '';
  const ready = status === 'ready';
  const from = useInviteFrom(code, ready);
  const accept = useAcceptInvite();

  useEffect(() => {
    if (ready || status === 'loading') return;
    (code ? keepInvite(code) : Promise.resolve()).then(() => router.replace('/'));
  }, [ready, status, code]);

  // Back to the Home that is already open, not a second one on top of it.
  const leave = () => dropInvite().then(() => router.dismissTo('/'));
  const who = from.data;
  const first = who?.displayName.split(' ')[0] ?? '';
  const button = { minHeight: 54, borderRadius: 27, alignItems: 'center' as const, justifyContent: 'center' as const };

  if (!ready || from.isLoading) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }
  if (from.isError || !who) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, justifyContent: 'center', padding: 24 }}>
        <EmptyState
          title={from.isError ? 'Could not open the invite' : 'This invite has ended'}
          body={from.isError ? 'Check your connection.' : 'Links last 14 days. Ask your friend for a new one.'}
          action={from.isError ? <RetryButton onPress={() => from.refetch()} /> : null}
        />
        <PressScale onPress={leave} accessibilityRole="button" style={button}>
          <Text style={{ fontSize: 16, fontWeight: '600', color: colors.link }}>Go to Home</Text>
        </PressScale>
      </View>
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: ink.magenta, paddingTop: insets.top, paddingBottom: insets.bottom + 20 }}>
      <Sunburst color={ink.magenta} rayOpacity={0.12} origin={{ x: 0.5, y: 0.36 }} spin />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 28 }}>
        <View style={{ borderRadius: 70, borderWidth: 5, borderColor: ink.chalk }}>
          <Avatar initials={initials(who.displayName)} color={avatarColor(who.id)} uri={who.avatarUrl} size={116} />
        </View>
        <Text style={{ ...display, fontSize: 36, lineHeight: 38, letterSpacing: -1, color: '#FFFFFF', textAlign: 'center' }}>{who.already ? `You and ${first} are friends` : `${first} wants to vibe check with you`}</Text>
        <Text style={{ fontSize: 16, fontWeight: '600', color: '#FFFFFF', textAlign: 'center' }}>{who.already ? `@${who.handle}` : `@${who.handle}. Friends see each other's check-ins and lists.`}</Text>
        {accept.error ? <Text style={{ fontSize: 14, fontWeight: '700', color: '#FFFFFF', textAlign: 'center' }}>{accept.error.message}</Text> : null}
      </View>
      <View style={{ paddingHorizontal: 20, gap: 6 }}>
        <PressScale
          disabled={accept.isPending}
          onPress={() => (who.already ? leave() : accept.mutate(code, { onSuccess: () => leave().then(() => router.push(`/friend/${who.id}`)) }))}
          accessibilityRole="button"
          style={[button, { backgroundColor: ink.black }]}
        >
          {accept.isPending ? <ActivityIndicator color="#FFFFFF" /> : <Text style={{ fontSize: 17, fontWeight: '800', color: '#FFFFFF' }}>{who.already ? 'Done' : 'Be friends'}</Text>}
        </PressScale>
        {who.already ? null : (
          <PressScale onPress={leave} accessibilityRole="button" style={button}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: '#FFFFFF' }}>Not now</Text>
          </PressScale>
        )}
      </View>
    </View>
  );
}
