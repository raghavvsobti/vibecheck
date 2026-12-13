import { Toggle } from '@/components/Toggle';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as DocumentPicker from 'expo-document-picker';
import { useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import Animated, { FadeIn } from 'react-native-reanimated';
import { PressScale, SectionLabel, Segmented } from './ui';
import { useItemDetails } from '@/hooks/data';
import { PLATFORMS, bookFormatLabel, type BookFormat, type CheckInInput, type Item } from '@/lib/types';
import { useTheme } from '@/theme';

export type Details = Pick<CheckInInput, 'inTheatre' | 'platform' | 'bookFormat' | 'file'>;

const CUSTOM_KEY = 'nextflix-custom-platforms';
const FORMATS: BookFormat[] = ['physical', 'kindle', 'pdf'];

/** Extra questions for a check-in: theatre or platform for movies and TV, format and file for books. */
export function CheckInDetails({ item, value, onChange }: { item: Item; value: Details; onChange: (d: Details) => void }) {
  const { colors } = useTheme();
  const isScreen = item.category === 'movie' || item.category === 'tv';
  const details = useItemDetails(item.id);
  const [custom, setCustom] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState('');
  const [pickError, setPickError] = useState('');

  useEffect(() => {
    AsyncStorage.getItem(CUSTOM_KEY)
      .then((v) => setCustom(v ? (JSON.parse(v) as string[]) : []))
      .catch(() => {});
  }, []);

  // Services that actually stream this title come first, then the usual ones, then your own.
  const platforms = useMemo(() => {
    const streaming = (details.data?.providers ?? []).filter((p) => p.type === 'flatrate').map((p) => p.name);
    return [...new Set([...streaming, ...PLATFORMS, ...custom, ...(value.platform ? [value.platform] : [])])];
  }, [details.data, custom, value.platform]);

  const addPlatform = () => {
    const name = draft.trim().slice(0, 40);
    if (!name) return setAdding(false);
    const next = [...new Set([...custom, name])];
    setCustom(next);
    AsyncStorage.setItem(CUSTOM_KEY, JSON.stringify(next)).catch(() => {});
    onChange({ ...value, platform: name });
    setDraft('');
    setAdding(false);
  };

  const pickFile = async () => {
    setPickError('');
    const res = await DocumentPicker.getDocumentAsync({ type: ['application/pdf', 'application/epub+zip'], copyToCacheDirectory: true });
    if (res.canceled) return;
    const f = res.assets[0];
    if ((f.size ?? 0) > 50 * 1024 * 1024) return setPickError('That file is over 50 MB. Pick a smaller one.');
    onChange({ ...value, file: { uri: f.uri, name: f.name, mimeType: f.mimeType ?? undefined } });
  };

  if (isScreen) {
    return (
      <View style={{ gap: 12 }}>
        {item.category === 'movie' ? (
          <View style={{ backgroundColor: colors.card, borderRadius: 14, paddingHorizontal: 16, minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Ionicons name="film-outline" size={20} color={colors.text} />
            <Text style={{ flex: 1, fontSize: 17, color: colors.text }}>Watched in a theatre</Text>
            <Toggle value={!!value.inTheatre} onValueChange={(v) => onChange({ ...value, inTheatre: v, platform: v ? undefined : value.platform })} trackColor={{ true: colors.accent }} accessibilityLabel="Watched in a theatre" />
          </View>
        ) : null}
        {!value.inTheatre ? (
          <View>
            <SectionLabel>Where did you watch it?</SectionLabel>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {platforms.map((p) => {
                const on = value.platform === p;
                return (
                  <PressScale key={p} onPress={() => onChange({ ...value, platform: on ? undefined : p })} accessibilityRole="radio" accessibilityState={{ selected: on }} style={{ minHeight: 38, paddingHorizontal: 14, borderRadius: 19, justifyContent: 'center', backgroundColor: on ? colors.chip : colors.card }}>
                    <Text style={{ fontSize: 15, fontWeight: on ? '700' : '500', color: on ? colors.onChip : colors.text }}>{p}</Text>
                  </PressScale>
                );
              })}
              {adding ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 38, paddingLeft: 14, paddingRight: 4, borderRadius: 19, backgroundColor: colors.card }}>
                  <TextInput value={draft} onChangeText={setDraft} placeholder="Platform name" placeholderTextColor={colors.muted} autoFocus onSubmitEditing={addPlatform} returnKeyType="done" maxLength={40} style={{ minWidth: 110, fontSize: 15, color: colors.text, paddingVertical: 6 }} />
                  <PressScale onPress={addPlatform} accessibilityLabel="Add platform" style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent }}>
                    <Ionicons name="checkmark" size={16} color={colors.onAccent} />
                  </PressScale>
                </View>
              ) : (
                <PressScale onPress={() => setAdding(true)} accessibilityRole="button" style={{ minHeight: 38, paddingHorizontal: 14, borderRadius: 19, flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: colors.sep, borderStyle: 'dashed' }}>
                  <Ionicons name="add" size={16} color={colors.muted} />
                  <Text style={{ fontSize: 15, color: colors.muted }}>Add platform</Text>
                </PressScale>
              )}
            </View>
          </View>
        ) : null}
      </View>
    );
  }

  if (item.category === 'book') {
    const fmt = value.bookFormat;
    return (
      <View style={{ gap: 12 }}>
        <View>
          <SectionLabel>How did you read it?</SectionLabel>
          <Segmented options={['Physical', 'Kindle', 'PDF / ebook']} value={fmt ? FORMATS.indexOf(fmt) : -1} onChange={(i) => onChange({ ...value, bookFormat: FORMATS[i], file: FORMATS[i] === 'pdf' ? value.file : undefined })} />
        </View>
        {fmt === 'pdf' ? (
          <Animated.View entering={FadeIn.duration(200)} style={{ backgroundColor: colors.card, borderRadius: 14, padding: 14, gap: 10 }}>
            {value.file ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <Ionicons name="document-text-outline" size={26} color={colors.text} />
                <Text numberOfLines={2} style={{ flex: 1, fontSize: 15, color: colors.text }}>{value.file.name}</Text>
                <PressScale onPress={() => onChange({ ...value, file: undefined })} accessibilityLabel="Remove file" style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="close-circle" size={22} color={colors.muted} />
                </PressScale>
              </View>
            ) : (
              <PressScale onPress={pickFile} accessibilityRole="button" style={{ minHeight: 46, borderRadius: 12, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill }}>
                <Ionicons name="cloud-upload-outline" size={20} color={colors.text} />
                <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>Upload PDF or EPUB</Text>
              </PressScale>
            )}
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'flex-start' }}>
              <Ionicons name="lock-closed" size={13} color={colors.muted} style={{ marginTop: 2 }} />
              <Text style={{ flex: 1, fontSize: 13, lineHeight: 18, color: colors.muted }}>Private. Only you can open this file, from your history. Optional, up to 50 MB.</Text>
            </View>
            {pickError ? <Text style={{ fontSize: 13, color: colors.accent }}>{pickError}</Text> : null}
          </Animated.View>
        ) : fmt ? (
          <Text style={{ fontSize: 13, color: colors.muted, paddingHorizontal: 16 }}>{`Shows as "${bookFormatLabel[fmt]}" in your history.`}</Text>
        ) : null}
      </View>
    );
  }
  return null;
}
