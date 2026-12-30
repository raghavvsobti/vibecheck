import { POLICY_LINKS, openPolicy, openReport } from '@/lib/safety';
import { ask, tell } from '@/lib/dialog';
import { Toggle } from '@/components/Toggle';
import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { Linking, Platform, Pressable, ScrollView, View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, PressScale, Segmented, SectionLabel } from '@/components/ui';
import { Refresher } from '@/components/Refresher';
import { ChatPrivacyRows } from '@/components/chat/PrivacyRows';
import { NudgeRow } from '@/components/Nudges';
import { NoticeRows } from '@/components/Notices';
import { useFriendBirthdays, useImportHistory } from '@/hooks/data';
import { useRefresh } from '@/hooks/refresh';
import { remindersOn, setRemindersOn } from '@/lib/reminders';
import { useFeedLayout } from '@/state/prefs';
import { avatarColor, initials } from '@/lib/format';
import { repo } from '@/lib/repo';
import { useShareLocation } from '@/state/location';
import { parseNetflixCsv } from '@/lib/watchSync';
import { useAuth } from '@/state/auth';
import Ionicons from '@expo/vector-icons/Ionicons';
import { stickerTilt } from '@/components/fx/shapes';
import { dark, display, light, themes, useTheme, verdictPacks, verdicts } from '@/theme';
import { Image } from 'expo-image';
import { BUILD, checkForUpdate, installUpdate, updatesSupported, useAppUpdate } from '@/lib/appUpdate';


function Group({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return <View style={{ backgroundColor: colors.card, borderRadius: 14, overflow: 'hidden' }}>{children}</View>;
}

function Row({ label, detail, onPress, danger, right }: { label: string; detail?: string; onPress?: () => void; danger?: boolean; right?: ReactNode }) {
  const { colors } = useTheme();
  const box = { minHeight: 48, paddingHorizontal: 16, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12 } as const;
  const inside = (
    <>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 17, color: danger ? colors.accent : colors.text }}>{label}</Text>
        {detail ? <Text style={{ fontSize: 13, color: colors.muted, marginTop: 2 }}>{detail}</Text> : null}
      </View>
      {right}
    </>
  );
  // A row that only holds a switch is not a button. As a switched-off button, it made screen readers call the switch disabled.
  if (!onPress) return <View style={box}>{inside}</View>;
  return (
    <PressScale onPress={onPress} accessibilityRole="button" style={box}>
      {inside}
    </PressScale>
  );
}

export default function Settings() {
  const { colors, choice, setChoice, verdictPack, setVerdictPack } = useTheme();
  const insets = useSafeAreaInsets();
  const { profile, saveProfile, signOut, deleteAccount, demo } = useAuth();
  const base = useRefresh('birthdays', 'my-birthday');
  // Pulling here also looks for a new version of the app.
  const pull = { ...base, onRefresh: () => Promise.all([base.onRefresh(), checkForUpdate(true)]).then(() => {}) };
  const importer = useImportHistory();
  const [msg, setMsg] = useState('');
  const [layout, setLayout] = useFeedLayout();
  const [sharing, setSharing] = useShareLocation();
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
    ask('Delete account?', 'This removes your profile, check-ins and lists for good.', 'Delete', () => deleteAccount().catch(() => tell('Could not delete', 'Try again.')));

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
    {/* Android has a back gesture, iPhone and the web do not. Every full-screen sheet gets a visible way out. */}
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 8 }}>
      <Text accessibilityRole="header" style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>Settings</Text>
      <Pressable onPress={() => router.back()} accessibilityRole="button" style={{ minHeight: 44, minWidth: 60, alignItems: 'flex-end', justifyContent: 'center' }}>
        <Text style={{ fontSize: 17, fontWeight: '700', color: colors.link }}>Done</Text>
      </Pressable>
    </View>
    <ScrollView refreshControl={<Refresher {...pull} />} style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 16, paddingTop: 8, paddingBottom: insets.bottom + 40, gap: 22 }}>
      <View style={{ alignItems: 'center', gap: 8 }}>
        <Avatar initials={initials(profile.displayName)} color={avatarColor(profile.id)} uri={profile.avatarUrl} size={72} />
        <Text style={{ ...display, fontSize: 22, color: colors.text }}>{profile.displayName}</Text>
        <Text style={{ fontSize: 15, color: colors.muted }}>@{profile.handle}</Text>
        <PressScale onPress={() => router.push('/edit-profile')} accessibilityRole="button" style={{ minHeight: 38, paddingHorizontal: 18, borderRadius: 10, justifyContent: 'center', backgroundColor: colors.fill, marginTop: 4 }}>
          <Text style={{ fontSize: 15, fontWeight: '600', color: colors.text }}>Edit profile</Text>
        </PressScale>
      </View>

      <View>
        <SectionLabel>Theme</SectionLabel>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 2, paddingBottom: 4 }}>
          <ThemeSwatch name="Auto" note="Follows your phone" picked={choice === 'system'} onPress={() => setChoice('system')} bg={dark.bg} wall={dark.wall} accent={dark.accent} split={light.bg} />
          {themes.map((t) => (
            <ThemeSwatch key={t.id} name={t.name} note={t.note} picked={choice === t.id} onPress={() => setChoice(t.id)} bg={t.colors.bg} wall={t.colors.wall} accent={t.colors.accent} />
          ))}
        </ScrollView>
      </View>

      <View>
        <SectionLabel>Verdict style</SectionLabel>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 2, paddingBottom: 4 }}>
          {verdictPacks.map((p) => {
            const picked = p.id === verdictPack;
            return (
              <PressScale key={p.id} onPress={() => setVerdictPack(p.id)} accessibilityRole="radio" accessibilityState={{ selected: picked }} accessibilityLabel={`${p.name} verdicts. ${verdicts.map((v) => p.label[v]).join(', ')}`} style={{ width: 168, gap: 8 }}>
                <View style={{ height: 92, borderRadius: 18, backgroundColor: colors.card, borderWidth: 3, borderColor: picked ? colors.accent : colors.sep, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
                  {verdicts.map((v) => (
                    <Image key={v} source={p.art[v]} style={{ width: 38, height: 38, transform: [{ rotate: `${stickerTilt[v]}deg` }] }} contentFit="contain" />
                  ))}
                  {picked ? (
                    <View style={{ position: 'absolute', right: 6, bottom: 6, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
                      <Ionicons name="checkmark" size={15} color={colors.onAccent} />
                    </View>
                  ) : null}
                </View>
                <View>
                  <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{p.name}</Text>
                  <Text numberOfLines={1} style={{ fontSize: 12, color: colors.muted }}>{p.note}</Text>
                </View>
              </PressScale>
            );
          })}
        </ScrollView>
        <Text style={{ fontSize: 13, color: colors.muted, paddingTop: 6, paddingHorizontal: 2 }}>Changes the words and stickers on your phone. Friends see your check-ins in their own style.</Text>
      </View>

      <View>
        <SectionLabel>Feed layout</SectionLabel>
        <Segmented options={['Big cards', 'Compact list']} value={layout === 'compact' ? 1 : 0} onChange={(i) => setLayout(i ? 'compact' : 'expanded')} />
      </View>

      {/* Birthday reminders run on the phone itself. Browsers cannot do them, so the website hides that switch. */}
      {Platform.OS !== 'web' || !demo ? (
      <View>
        <SectionLabel>Notifications</SectionLabel>
        <Group>
          {demo ? null : <NoticeRows Row={Row} />}
          {demo ? null : <NudgeRow Row={Row} />}
          {Platform.OS === 'web' ? null : (
          <Row
            label="Birthday reminders"
            detail="A reminder at 9 am on each friend's birthday."
            right={
              <Toggle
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
          )}
        </Group>
      </View>
      ) : null}

      <View>
        <SectionLabel>Privacy</SectionLabel>
        <Group>
          <Row
            label="Public profile"
            detail={profile.isPublic ? 'Anyone can see your Top 10 lists.' : 'Only friends can see your lists and check-ins.'}
            right={<Toggle value={profile.isPublic} onValueChange={(v) => saveProfile({ handle: profile.handle, displayName: profile.displayName, city: profile.city, isPublic: v })} trackColor={{ true: colors.accent }} />}
          />
          <ChatPrivacyRows Row={Row} />
          <Row
            label="Share my location with friends"
            detail={sharing ? 'Friends see the area you are in on the map, while the app is open. It hides 8 hours after you close it.' : 'Off. Nobody sees where you are (ghost mode).'}
            right={
              <Toggle
                value={sharing}
                onValueChange={(v) =>
                  setSharing(v).then((ok) => {
                    if (!ok) tell('Location is off', Platform.OS === 'web' ? 'Allow location for this site in your browser, then turn this on.' : 'Allow location for VibeCheck in your phone settings, then turn this on.');
                  })
                }
                trackColor={{ true: colors.accent }}
                accessibilityLabel="Share my location with friends"
              />
            }
          />
        </Group>
      </View>

      <View>
        <SectionLabel>Friends and picks</SectionLabel>
        <Group>
          <Row label="Invite friends" detail="Send a link. Whoever accepts it is your friend right away." onPress={() => router.push('/invite')} />
          <Row label="Tune my picks" detail="Change the genres, languages and food you like." onPress={() => router.push('/taste')} />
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
          <Row label="Sign out" onPress={() => (sharing ? setSharing(false) : Promise.resolve(true)).then(() => signOut()).then(() => router.dismissAll())} />
          <Row label="Delete account" danger onPress={confirmDelete} />
        </Group>
      </View>

      <View>
        <SectionLabel>Safety and support</SectionLabel>
        <Group>
          {!demo ? <Row label="Report a safety concern" onPress={() => openReport('safety')} /> : null}
          <Row label="Terms and community guidelines" onPress={() => openPolicy(POLICY_LINKS.terms)} />
          <Row label="Privacy policy" onPress={() => openPolicy(POLICY_LINKS.privacy)} />
          <Row label="Account deletion help" onPress={() => openPolicy(POLICY_LINKS.deletion)} />
        </Group>
      </View>

      {updatesSupported ? <UpdateRow /> : null}

      <View style={{ gap: 6 }}>
        <Text style={{ fontSize: 12, color: colors.muted, textAlign: 'center' }}>This product uses the TMDB API but is not endorsed or certified by TMDB.</Text>
        <PressScale onPress={() => Linking.openURL('https://www.themoviedb.org')} style={{ alignItems: 'center', minHeight: 32, justifyContent: 'center' }}>
          <Text style={{ fontSize: 12, color: colors.link }}>themoviedb.org</Text>
        </PressScale>
        <Text style={{ fontSize: 12, color: colors.muted, textAlign: 'center' }}>{demo ? 'Demo mode' : repo.mode === 'supabase' ? 'Connected' : ''}</Text>
      </View>
    </ScrollView>
    </View>
  );
}

/** A small preview of a theme: its background, a wall block and an action dot. */
function ThemeSwatch({ name, note, picked, onPress, bg, wall, accent, split }: { name: string; note: string; picked: boolean; onPress: () => void; bg: string; wall: string; accent: string; split?: string }) {
  const { colors } = useTheme();
  return (
    <PressScale onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected: picked }} accessibilityLabel={`${name} theme. ${note}`} style={{ width: 124, gap: 8 }}>
      <View style={{ height: 92, borderRadius: 18, overflow: 'hidden', backgroundColor: bg, borderWidth: 3, borderColor: picked ? colors.accent : colors.sep }}>
        {split ? <View style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: '50%', backgroundColor: split }} /> : null}
        <View style={{ margin: 10, height: 34, borderRadius: 10, backgroundColor: wall }} />
        <View style={{ position: 'absolute', left: 10, bottom: 10, width: 44, height: 16, borderRadius: 8, backgroundColor: accent }} />
        {picked ? (
          <View style={{ position: 'absolute', right: 8, bottom: 8, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="checkmark" size={16} color={colors.onAccent} />
          </View>
        ) : null}
      </View>
      <View>
        <Text numberOfLines={1} style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>{name}</Text>
        <Text numberOfLines={1} style={{ fontSize: 12, color: colors.muted }}>{note}</Text>
      </View>
    </PressScale>
  );
}

/** App version, with a check for a newer build. Tapping it installs one when there is. */
function UpdateRow() {
  const { colors } = useTheme();
  const { state } = useAppUpdate();
  const ready = state.phase === 'available' || state.phase === 'failed';
  const detail =
    state.phase === 'checking'
      ? 'Checking for updates'
      : state.phase === 'current'
        ? "You're on the latest build. Tap to check again."
        : state.phase === 'offline'
          ? "Couldn't reach GitHub. Tap to try again."
          : state.phase === 'downloading'
            ? `Downloading build ${state.release.build}, ${Math.round(state.progress * 100)}%`
            : state.phase === 'installing'
              ? 'Opening the installer'
              : ready
                ? `Build ${state.release.build} is ready. Tap to update.`
                : 'Tap to check for updates.';
  return (
    <View>
      <SectionLabel>App</SectionLabel>
      <Group>
        <Row
          label={`Build ${BUILD}`}
          detail={detail}
          onPress={() => (ready ? installUpdate() : checkForUpdate(true))}
          right={ready ? <View style={{ paddingHorizontal: 12, minHeight: 30, borderRadius: 15, justifyContent: 'center', backgroundColor: colors.accent }}><Text style={{ fontSize: 14, fontWeight: '700', color: colors.onAccent }}>Update</Text></View> : null}
        />
      </Group>
    </View>
  );
}
