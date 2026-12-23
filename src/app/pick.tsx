import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { KeyboardSafe } from '@/components/KeyboardSafe';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Poster } from '@/components/Poster';
import { PressScale } from '@/components/ui';
import { Refresher } from '@/components/Refresher';
import { useMediaSearch, useSetTopTen } from '@/hooks/data';
import { useRefresh } from '@/hooks/refresh';
import { repo } from '@/lib/repo';
import { categoryLabel, type Category, type Item } from '@/lib/types';
import { useTheme } from '@/theme';

/** Search sheet that adds one item to the end of your Top 10 for a category. */
export default function Pick() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ category?: Category }>();
  // Opened without a category (a stale link, say): fall back to movies instead of crashing.
  const category: Category = params.category && params.category in categoryLabel ? params.category : 'movie';
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const cats: Category[] = [category];
  const results = useMediaSearch(q, cats);
  const setTop = useSetTopTen();
  const pull = useRefresh('media', 'trending', 'top10', 'picks');

  const add = async (it: Item) => {
    setBusy(true);
    setError('');
    try {
      const current = await repo.topTen('me', category);
      if (current.some((c) => c.id === it.id)) {
        router.back();
        return;
      }
      if (current.length >= 10) {
        setError('Your Top 10 is full. Remove one first.');
        setBusy(false);
        return;
      }
      await setTop.mutateAsync({ category, items: [...current, it] });
      router.back();
    } catch {
      setError('Could not add it. Try again.');
      setBusy(false);
    }
  };

  return (
    <KeyboardSafe style={{ flex: 1, backgroundColor: colors.bg }}>
    <ScrollView refreshControl={<Refresher {...pull} />} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 30, gap: 14 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable onPress={() => router.back()} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ fontSize: 17, color: colors.link }}>Cancel</Text></Pressable>
        <Text style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>{`Top 10 ${categoryLabel[category]}s`}</Text>
        <View style={{ width: 56 }} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.fill, borderRadius: 12, paddingHorizontal: 12, height: 44 }}>
        <Ionicons name="search" size={17} color={colors.muted} />
        <TextInput value={q} onChangeText={setQ} placeholder={`Search ${categoryLabel[category].toLowerCase()}s`} placeholderTextColor={colors.muted} autoFocus autoCorrect={false} style={{ flex: 1, fontSize: 17, color: colors.text }} />
        {results.isFetching || busy ? <ActivityIndicator size="small" color={colors.muted} /> : null}
      </View>
      {error ? <Text style={{ color: colors.accent, fontSize: 14 }}>{error}</Text> : null}
      {(results.data ?? []).length > 0 ? (
        <View style={{ backgroundColor: colors.card, borderRadius: 14, overflow: 'hidden' }}>
          {results.data!.map((it) => (
            <PressScale key={it.id} onPress={() => add(it)} disabled={busy} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingHorizontal: 14, borderBottomWidth: 0.5, borderBottomColor: colors.sep }}>
              <Poster item={it} width={36} height={50} radius={5} />
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{it.title}</Text>
                {it.subtitle ? <Text numberOfLines={1} style={{ fontSize: 13, color: colors.muted }}>{it.subtitle}</Text> : null}
              </View>
              <Ionicons name="add-circle" size={26} color={colors.accent} />
            </PressScale>
          ))}
        </View>
      ) : null}
    </ScrollView>
    </KeyboardSafe>
  );
}
