import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Text } from '@/components/Text';
import { PressScale } from './ui';
import { repo } from '@/lib/repo';
import type { Category, Item } from '@/lib/types';
import { useTheme } from '@/theme';

/** "Can't find it? Add 'Desert safari' yourself." For things no source lists. */
export function AddCustom({ q, category, onAdded, near }: { q: string; category: Category; onAdded: (item: Item) => void; near?: string }) {
  const { colors } = useTheme();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const name = q.trim();
  if (name.length < 2) return null;
  const add = async () => {
    setBusy(true);
    setError('');
    try {
      onAdded(await repo.addCustom(category, name.replace(/^\w/, (c) => c.toUpperCase()), undefined, near?.split(',')[0]));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not add it.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ gap: 4 }}>
      <PressScale onPress={add} disabled={busy} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.sep }}>
        {busy ? <ActivityIndicator color={colors.muted} /> : <Ionicons name="add-circle-outline" size={22} color={colors.link} />}
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 15, color: colors.text }}>
            {"Can't find it? Add "}<Text style={{ fontWeight: '700' }}>{`"${name}"`}</Text>
          </Text>
          <Text style={{ fontSize: 13, color: colors.muted }}>Saved as your own entry. Friends see it too.</Text>
        </View>
      </PressScale>
      {error ? <Text style={{ fontSize: 13, color: colors.accent, paddingHorizontal: 4 }}>{error}</Text> : null}
    </View>
  );
}
