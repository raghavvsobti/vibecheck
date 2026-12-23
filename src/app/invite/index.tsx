import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Sticker } from '@/components/fx/Sticker';
import { KeyboardSafe } from '@/components/KeyboardSafe';
import { Text, TextInput } from '@/components/Text';
import { PressScale, RetryButton, SectionLabel } from '@/components/ui';
import { Refresher } from '@/components/Refresher';
import { useInvite } from '@/hooks/data';
import { useRefresh } from '@/hooks/refresh';
import { ask, tell } from '@/lib/dialog';
import { inviteLink, readCode, shareInvite } from '@/lib/invite';
import { repo } from '@/lib/repo';
import { useAuth } from '@/state/auth';
import { display, useTheme } from '@/theme';

/** Your invite link, and a place to paste a friend's. Also the last step of the quick start. */
export default function Invite() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { profile } = useAuth();
  const { welcome } = useLocalSearchParams<{ welcome?: string }>();
  const invite = useInvite();
  const pull = useRefresh('invite');
  const [paste, setPaste] = useState('');
  const code = readCode(paste);
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  const renew = () =>
    ask('Turn off your link?', 'Links you already sent stop working. You get a new one. Friends you have stay.', 'New link', () => {
      repo
        .resetInvite()
        .then((i) => qc.setQueryData(['invite'], i))
        .catch(() => tell('That did not work', 'Check your connection and try again.'));
    });

  return (
    <KeyboardSafe style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView refreshControl={<Refresher {...pull} />} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 30, gap: 22 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end' }}>
          <PressScale onPress={close} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ fontSize: 17, fontWeight: '600', color: colors.link }}>{welcome ? 'Later' : 'Done'}</Text>
          </PressScale>
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
          <Sticker verdict="loved" size={92} />
          <Sticker verdict="skip" size={78} />
        </View>
        <View style={{ gap: 8 }}>
          <Text accessibilityRole="header" style={{ ...display, fontSize: 36, lineHeight: 37, letterSpacing: -1.2, color: colors.text }}>Whose taste do you trust?</Text>
          <Text style={{ fontSize: 16, lineHeight: 23, color: colors.text2 }}>Send them your link. When they accept, you are friends right away and their ratings shape your picks.</Text>
        </View>

        {invite.isError ? (
          <View style={{ alignItems: 'center', gap: 6 }}>
            <Text style={{ fontSize: 15, color: colors.muted }}>Could not make your link.</Text>
            <RetryButton onPress={() => invite.refetch()} />
          </View>
        ) : (
          <View style={{ gap: 10 }}>
            <PressScale disabled={!invite.data} onPress={() => invite.data && shareInvite(invite.data.code, profile?.displayName)} accessibilityRole="button" style={{ minHeight: 56, borderRadius: 28, flexDirection: 'row', gap: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent }}>
              {invite.data ? <Ionicons name="share-outline" size={21} color={colors.onAccent} /> : <ActivityIndicator color={colors.onAccent} />}
              <Text style={{ fontSize: 17, fontWeight: '800', color: colors.onAccent }}>Share your link</Text>
            </PressScale>
            {invite.data ? (
              <Text selectable style={{ fontSize: 13, color: colors.muted, textAlign: 'center' }}>{inviteLink(invite.data.code).replace('https://', '')}</Text>
            ) : null}
            <Text style={{ fontSize: 13, lineHeight: 18, color: colors.muted, textAlign: 'center' }}>Anyone with this link can become your friend and see your check-ins. It lasts 14 days.</Text>
          </View>
        )}

        <View>
          <SectionLabel>{"Got a friend's link?"}</SectionLabel>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TextInput value={paste} onChangeText={setPaste} placeholder="Paste the link or code" placeholderTextColor={colors.muted} accessibilityLabel="Paste an invite link or code" autoCapitalize="none" autoCorrect={false} style={{ flex: 1, minHeight: 50, borderRadius: 14, paddingHorizontal: 16, fontSize: 16, backgroundColor: colors.card, color: colors.text }} />
            <PressScale disabled={!code} onPress={() => code && router.push(`/invite/${code}`)} accessibilityRole="button" style={{ minHeight: 50, paddingHorizontal: 20, borderRadius: 25, justifyContent: 'center', backgroundColor: code ? colors.chip : colors.fill }}>
              <Text style={{ fontSize: 16, fontWeight: '700', color: code ? colors.onChip : colors.muted }}>Open</Text>
            </PressScale>
          </View>
        </View>

        {welcome ? null : (
          <PressScale onPress={renew} disabled={!invite.data} accessibilityRole="button" style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 15, fontWeight: '600', color: colors.link }}>Turn off my link and get a new one</Text>
          </PressScale>
        )}
      </ScrollView>
    </KeyboardSafe>
  );
}
