import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, ScrollView, Switch, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ActionSheet } from '@/components/ActionSheet';
import { Avatar, PressScale } from '@/components/ui';
import { useMyBirthday } from '@/hooks/data';
import { daysInMonth, monthName } from '@/lib/birthdays';
import { avatarColor, initials } from '@/lib/format';
import { setNearCity } from '@/lib/near';
import { repo } from '@/lib/repo';
import { useAuth } from '@/state/auth';
import type { Birthday } from '@/lib/types';
import { useTheme } from '@/theme';

const BIO_MAX = 160;
const HANDLE = /^[a-z0-9_]{3,24}$/;

export default function EditProfile() {
  const { colors } = useTheme();
  const bday = useMyBirthday();
  if (bday.isLoading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}>
        <ActivityIndicator color={colors.muted} />
      </View>
    );
  }
  return <Form initial={bday.data ?? null} />;
}

function Form({ initial }: { initial: Birthday | null }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const qc = useQueryClient();
  const { profile, saveProfile, refreshProfile } = useAuth();

  const [name, setName] = useState(profile?.displayName ?? '');
  const [handle, setHandle] = useState(profile?.handle ?? '');
  const [bio, setBio] = useState(profile?.bio ?? '');
  const [city, setCity] = useState(profile?.city ?? '');
  const [day, setDay] = useState(initial ? String(initial.day) : '');
  const [month, setMonth] = useState(initial?.month ?? 0);
  const [year, setYear] = useState(initial?.year ? String(initial.year) : '');
  const [showYear, setShowYear] = useState(initial?.showYear ?? false);
  const [photoMenu, setPhotoMenu] = useState(false);
  const [monthMenu, setMonthMenu] = useState(false);
  const [busyPhoto, setBusyPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');


  if (!profile) return null;

  const pickPhoto = async () => {
    setError('');
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: 'images', allowsEditing: true, aspect: [1, 1], quality: 0.7 });
    if (res.canceled) return;
    const a = res.assets[0];
    if (a.fileSize && a.fileSize > 5 * 1024 * 1024) {
      setError('That photo is over 5 MB. Pick a smaller one.');
      return;
    }
    await setPhoto({ uri: a.uri, mimeType: a.mimeType });
  };

  const setPhoto = async (file: { uri: string; mimeType?: string } | null) => {
    setBusyPhoto(true);
    try {
      await repo.setAvatar(file);
      await refreshProfile();
      qc.invalidateQueries();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update the photo.');
    } finally {
      setBusyPhoto(false);
    }
  };

  const d = Number(day);
  const y = year ? Number(year) : undefined;
  const thisYear = new Date().getFullYear();
  const bdayError =
    !day && !month && !year
      ? ''
      : !month || !day
        ? 'Pick a day and a month, or clear the birthday.'
        : !Number.isInteger(d) || d < 1 || d > daysInMonth(month, y ?? 2024)
          ? `${monthName(month)} has ${daysInMonth(month, y ?? 2024)} days.`
          : y !== undefined && (!Number.isInteger(y) || y < 1900 || y > thisYear)
            ? `Year must be between 1900 and ${thisYear}.`
            : '';
  const handleError = HANDLE.test(handle) ? '' : 'Use 3 to 24 lowercase letters, numbers or _.';
  const canSave = !!name.trim() && !handleError && !bdayError && !saving;

  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    setError('');
    try {
      if (handle !== profile.handle && !(await repo.isHandleFree(handle))) {
        setError(`@${handle} is taken. Try another.`);
        return;
      }
      await saveProfile({ handle, displayName: name.trim(), city: city.trim() || undefined, isPublic: profile.isPublic, bio: bio.trim() });
      if ((city.trim() || '') !== (profile.city ?? '') && city.trim()) setNearCity(city.trim()).catch(() => {});
      await repo.saveBirthday(month && day ? { month, day: d, year: y, showYear: !!y && showYear } : null);
      qc.invalidateQueries({ queryKey: ['my-birthday'] });
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not save. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const input = { fontSize: 17, color: colors.text, paddingVertical: 12 } as const;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8 }}>
        <PressScale onPress={() => router.back()} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
          <Text style={{ fontSize: 17, color: colors.link }}>Cancel</Text>
        </PressScale>
        <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>Edit profile</Text>
        <PressScale onPress={save} disabled={!canSave} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
          {saving ? <ActivityIndicator color={colors.text} /> : <Text style={{ fontSize: 17, fontWeight: '700', color: canSave ? colors.link : colors.muted }}>Save</Text>}
        </PressScale>
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 40, gap: 22 }}>
        <View style={{ alignItems: 'center', gap: 10 }}>
          <PressScale onPress={() => setPhotoMenu(true)} accessibilityRole="button" accessibilityLabel="Change profile photo">
            <Avatar initials={initials(name || profile.displayName)} color={avatarColor(profile.id)} size={104} uri={profile.avatarUrl} />
            <View style={{ position: 'absolute', right: 0, bottom: 0, width: 34, height: 34, borderRadius: 17, backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center', borderWidth: 3, borderColor: colors.bg }}>
              {busyPhoto ? <ActivityIndicator size="small" color={colors.bg} /> : <Ionicons name="camera" size={16} color={colors.bg} />}
            </View>
          </PressScale>
          <PressScale onPress={() => setPhotoMenu(true)} accessibilityRole="button" style={{ minHeight: 36, justifyContent: 'center' }}>
            <Text style={{ fontSize: 15, fontWeight: '600', color: colors.link }}>{profile.avatarUrl ? 'Change photo' : 'Add photo'}</Text>
          </PressScale>
        </View>

        <Card>
          <Field label="Name">
            <TextInput value={name} onChangeText={setName} placeholder="Your name" placeholderTextColor={colors.muted} accessibilityLabel="Name" maxLength={40} style={input} />
          </Field>
          <Field label="Username" error={handle ? handleError : ''}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <Text style={{ fontSize: 17, color: colors.muted }}>@</Text>
              <TextInput value={handle} onChangeText={(t) => setHandle(t.toLowerCase().replace(/\s/g, ''))} autoCapitalize="none" autoCorrect={false} accessibilityLabel="Username" maxLength={24} style={[input, { flex: 1 }]} />
            </View>
          </Field>
          <Field label="Bio" hint={`${bio.length}/${BIO_MAX}`}>
            <TextInput value={bio} onChangeText={setBio} placeholder="Movie buff, slow reader, chai first" placeholderTextColor={colors.muted} accessibilityLabel="Bio" multiline maxLength={BIO_MAX} style={[input, { minHeight: 72, textAlignVertical: 'top' }]} />
          </Field>
          <Field label="City" last>
            <TextInput value={city} onChangeText={setCity} placeholder="Where you live" placeholderTextColor={colors.muted} accessibilityLabel="City" maxLength={40} style={input} />
          </Field>
        </Card>

        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 13, fontWeight: '600', color: colors.muted, paddingHorizontal: 16 }}>BIRTHDAY</Text>
          <Card>
            <View style={{ flexDirection: 'row', gap: 10, padding: 12 }}>
              <TextInput
                value={day}
                onChangeText={(t) => setDay(t.replace(/\D/g, '').slice(0, 2))}
                placeholder="Day"
                placeholderTextColor={colors.muted}
                keyboardType="number-pad"
                accessibilityLabel="Birthday day"
                style={[input, { width: 70, textAlign: 'center', backgroundColor: colors.fill, borderRadius: 10 }]}
              />
              <PressScale onPress={() => setMonthMenu(true)} accessibilityRole="button" accessibilityLabel={`Birthday month, ${month ? monthName(month) : 'not set'}`} style={{ flex: 1, minHeight: 48, borderRadius: 10, backgroundColor: colors.fill, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14 }}>
                <Text style={{ fontSize: 17, color: month ? colors.text : colors.muted }}>{month ? monthName(month) : 'Month'}</Text>
                <Ionicons name="chevron-down" size={18} color={colors.muted} />
              </PressScale>
              <TextInput
                value={year}
                onChangeText={(t) => setYear(t.replace(/\D/g, '').slice(0, 4))}
                placeholder="Year"
                placeholderTextColor={colors.muted}
                keyboardType="number-pad"
                accessibilityLabel="Birthday year, optional"
                style={[input, { width: 84, textAlign: 'center', backgroundColor: colors.fill, borderRadius: 10 }]}
              />
            </View>
            {bdayError ? <Text style={{ fontSize: 13, color: colors.accent, paddingHorizontal: 16, paddingBottom: 10 }}>{bdayError}</Text> : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 10, borderTopWidth: 0.5, borderTopColor: colors.sep, opacity: year ? 1 : 0.5 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 16, color: colors.text }}>Show my age to friends</Text>
                <Text style={{ fontSize: 13, color: colors.muted }}>Off: friends see only the day and month.</Text>
              </View>
              <Switch value={!!year && showYear} disabled={!year} onValueChange={setShowYear} trackColor={{ true: colors.accent }} thumbColor="#FFFFFF" accessibilityLabel="Show my age to friends" />
            </View>
            {month || day || year ? (
              <PressScale
                onPress={() => {
                  setDay('');
                  setMonth(0);
                  setYear('');
                  setShowYear(false);
                }}
                accessibilityRole="button"
                style={{ minHeight: 44, paddingHorizontal: 16, justifyContent: 'center', borderTopWidth: 0.5, borderTopColor: colors.sep }}
              >
                <Text style={{ fontSize: 16, color: colors.accent }}>Clear birthday</Text>
              </PressScale>
            ) : null}
          </Card>
          <Text style={{ fontSize: 13, color: colors.muted, paddingHorizontal: 16 }}>Only your friends see your birthday. They get a reminder on the day.</Text>
        </View>

        {error ? <Text style={{ fontSize: 14, color: colors.accent, textAlign: 'center' }}>{error}</Text> : null}
      </ScrollView>

      <ActionSheet
        visible={photoMenu}
        onClose={() => setPhotoMenu(false)}
        options={[
          { label: 'Choose from library', icon: 'images-outline', onPress: pickPhoto },
          ...(profile.avatarUrl
            ? [{ label: 'Remove photo', icon: 'trash-outline' as const, destructive: true, onPress: () => setPhoto(null), confirm: { title: 'Remove photo?', message: 'Your initials show instead.', action: 'Remove' } }]
            : []),
        ]}
      />
      <ActionSheet
        visible={monthMenu}
        onClose={() => setMonthMenu(false)}
        options={Array.from({ length: 12 }, (_, i) => ({ label: monthName(i + 1), icon: month === i + 1 ? ('checkmark' as const) : undefined, onPress: () => setMonth(i + 1) }))}
      />
    </KeyboardAvoidingView>
  );
}

function Card({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  return <View style={{ backgroundColor: colors.card, borderRadius: 14, overflow: 'hidden' }}>{children}</View>;
}

function Field({ label, children, hint, error, last }: { label: string; children: ReactNode; hint?: string; error?: string; last?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ paddingHorizontal: 16, paddingTop: 10, borderBottomWidth: last ? 0 : 0.5, borderBottomColor: colors.sep }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={{ fontSize: 13, fontWeight: '600', color: colors.muted }}>{label}</Text>
        {hint ? <Text style={{ fontSize: 12, color: colors.muted }}>{hint}</Text> : null}
      </View>
      {children}
      {error ? <Text style={{ fontSize: 13, color: colors.accent, paddingBottom: 8 }}>{error}</Text> : null}
    </View>
  );
}
