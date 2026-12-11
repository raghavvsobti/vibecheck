import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Alert, Linking, ScrollView, Switch, View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, PressScale, Segmented, SectionLabel } from '@/components/ui';
import { useFriendBirthdays, useImportHistory } from '@/hooks/data';
import { remindersOn, setRemindersOn } from '@/lib/reminders';
import { useFeedLayout } from '@/state/prefs';
import { avatarColor, initials } from '@/lib/format';
import { repo } from '@/lib/repo';
import { parseNetflixCsv } from '@/lib/watchSync';
import { useAuth } from '@/state/auth';
import { display, useTheme } from '@/theme';

const modes = ['system', 'light', 'dark'] as const;

function Group({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return <View style={{ backgroundColor: colors.card, borderRadius: 14, overflow: 'hidden' }}>{children}</View>;
}

function Row({ label, detail, onPress, danger, right }: { label: string; detail?: string; onPress?: () => void; danger?: boolean; right?: ReactNode }) {
  const { colors } = useTheme();
  return (
    <PressScale onPress={onPress} disabled={!onPress} haptic={!!onPress} accessibilityRole={onPress ? 'button' : undefined} style={{ minHeight: 48, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 17, color: danger ? colors.accent : colors.text }}>{label}</Text>
        {detail ? <Text style={{ fontSize: 13, color: colors.muted, marginTop: 2 }}>{detail}</Text> : null}
      </View>
      {right}
    </PressScale>
  );
}

export default function Settings() {
  const { colors, mode, setMode } = useTheme();
  const insets = useSafeAreaInsets();
  const { profile, saveProfile, signOut, deleteAccount, demo } = useAuth();
  const importer = useImportHistory();
  const [msg, setMsg] = useState('');
  const [layout, setLayout] = useFeedLayout();
  const birthdays = useFriendBirthdays();
  const [reminders, setReminders] = useState(true);
  useEffect(() => {
    remindersOn().then(setReminders);
  }, []);

  if (!profile) return null;

  const pickCsv = async () => {
    setMsg('');
    const res = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/comma-separated-values', 'text/plain', '*/*'], copyToCacheDirectory: true });
    if (res.canceled) return;
    try {
      const text = await fetch(res.assets[0].uri).then((r) => r.text());
      const events = parseNetflixCsv(text);
      if (events.length === 0) {
        setMsg('No titles found. Use the ViewingActivity.csv file from Netflix.');
        return;
      }
      const n = await importer.mutateAsync(events);
      setMsg(n > 0 ? `Added ${n} titles. Check Activity.` : 'No matching titles found.');
    } catch {
      setMsg('Could not read that file.');
    }
  };

  const confirmDelete = () =>
    Alert.alert('Delete account?', 'This removes your profile, check-ins and lists for good.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteAccount().catch(() => Alert.alert('Could not delete. Try again.')) },
    ]);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, paddingTop: 24, paddingBottom: insets.bottom + 40, gap: 22 }}>
      <View style={{ alignItems: 'center', gap: 8 }}>
        <Avatar initials={initials(profile.displayName)} color={avatarColor(profile.id)} uri={profile.avatarUrl} size={72} />
        <Text style={{ ...display, fontSize: 22, color: colors.text }}>{profile.displayName}</Text>
        <Text style={{ fontSize: 15, color: colors.muted }}>@{profile.handle}</Text>
        <PressScale onPress={() => router.push('/edit-profile')} accessibilityRole="button" style={{ minHeight: 38, paddingHorizontal: 18, borderRadius: 10, justifyContent: 'center', backgroundColor: colors.fill, marginTop: 4 }}>
          <Text style={{ fontSize: 15, fontWeight: '600', color: colors.text }}>Edit profile</Text>
        </PressScale>
      </View>

      <View>
        <SectionLabel>Appearance</SectionLabel>
        <Segmented options={['System', 'Light', 'Dark']} value={modes.indexOf(mode)} onChange={(i) => setMode(modes[i])} />
      </View>

      <View>
        <SectionLabel>Feed layout</SectionLabel>
        <Segmented options={['Big cards', 'Compact list']} value={layout === 'compact' ? 1 : 0} onChange={(i) => setLayout(i ? 'compact' : 'expanded')} />
      </View>

      <View>
        <SectionLabel>Notifications</SectionLabel>
        <Group>
          <Row
            label="Birthday reminders"
            detail="A reminder at 9 am on each friend's birthday."
            right={
              <Switch
                value={reminders}
                onValueChange={(v) => {
                  setReminders(v);
                  setRemindersOn(v, birthdays.data ?? []);
                }}
                trackColor={{ true: colors.accent }}
                accessibilityLabel="Birthday reminders"
              />
            }
          />
        </Group>
      </View>

      <View>
        <SectionLabel>Privacy</SectionLabel>
        <Group>
          <Row
            label="Public profile"
            detail={profile.isPublic ? 'Anyone can see your Top 10 lists.' : 'Only friends can see your lists and check-ins.'}
            right={<Switch value={profile.isPublic} onValueChange={(v) => saveProfile({ handle: profile.handle, displayName: profile.displayName, city: profile.city, isPublic: v })} trackColor={{ true: colors.accent }} />}
          />
        </Group>
      </View>

      <View>
        <SectionLabel>Watch sync</SectionLabel>
        <Group>
          <Row label="Import Netflix history" detail="Netflix account > Profile > Viewing activity > Download all. Pick the CSV." onPress={pickCsv} />
        </Group>
        {msg ? <Text style={{ fontSize: 13, color: colors.muted, padding: 8 }}>{msg}</Text> : null}
      </View>

      <View>
        <SectionLabel>Account</SectionLabel>
        <Group>
          <Row label="Blocked accounts" detail="People you blocked can't find you or see your check-ins." onPress={() => router.push('/blocked')} />
          <Row label="Sign out" onPress={() => signOut().then(() => router.dismissAll())} />
          <Row label="Delete account" danger onPress={confirmDelete} />
        </Group>
      </View>

      <View style={{ gap: 6 }}>
        <Text style={{ fontSize: 12, color: colors.muted, textAlign: 'center' }}>This product uses the TMDB API but is not endorsed or certified by TMDB.</Text>
        <PressScale onPress={() => Linking.openURL('https://www.themoviedb.org')} style={{ alignItems: 'center', minHeight: 32, justifyContent: 'center' }}>
          <Text style={{ fontSize: 12, color: colors.link }}>themoviedb.org</Text>
        </PressScale>
        <Text style={{ fontSize: 12, color: colors.muted, textAlign: 'center' }}>{demo ? 'Demo mode' : repo.mode === 'supabase' ? 'Connected' : ''}</Text>
      </View>
    </ScrollView>
  );
}
