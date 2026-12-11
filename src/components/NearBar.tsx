import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { PressScale } from './ui';
import { useNear } from '@/hooks/data';
import { setNearCity } from '@/lib/near';
import { useTheme } from '@/theme';

/** "Near Shimla, India · Change": the area restaurants and activities are found around. */
export function NearBar() {
  const { colors } = useTheme();
  const near = useNear();
  const [editing, setEditing] = useState(false);
  const [city, setCity] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const save = async () => {
    if (city.trim().length < 2) return;
    setBusy(true);
    setError('');
    const found = await setNearCity(city).catch(() => null);
    setBusy(false);
    if (!found) setError(`Could not find "${city.trim()}". Try a bigger city nearby.`);
    else {
      setEditing(false);
      setCity('');
    }
  };

  if (editing || !near) {
    return (
      <View style={{ gap: 6 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.card, borderRadius: 12, paddingLeft: 12, height: 44 }}>
          <Ionicons name="location-outline" size={18} color={colors.muted} />
          <TextInput
            value={city}
            onChangeText={setCity}
            onSubmitEditing={save}
            placeholder={near ? 'Search near which city?' : 'Which city are you in?'}
            placeholderTextColor={colors.muted}
            accessibilityLabel="City to search near"
            returnKeyType="search"
            autoFocus={editing}
            style={{ flex: 1, fontSize: 16, color: colors.text }}
          />
          {busy ? (
            <ActivityIndicator color={colors.muted} style={{ marginRight: 12 }} />
          ) : (
            <PressScale onPress={save} accessibilityRole="button" style={{ height: 44, paddingHorizontal: 14, justifyContent: 'center' }}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: colors.link }}>Set</Text>
            </PressScale>
          )}
        </View>
        {error ? <Text style={{ fontSize: 13, color: colors.accent, paddingHorizontal: 4 }}>{error}</Text> : null}
      </View>
    );
  }
  return (
    <PressScale onPress={() => setEditing(true)} accessibilityRole="button" accessibilityLabel={`Searching near ${near.label}. Change city`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 4, minHeight: 32 }}>
      <Ionicons name="location" size={15} color={colors.accent} />
      <Text numberOfLines={1} style={{ flexShrink: 1, fontSize: 14, color: colors.text2 }}>
        Near <Text style={{ fontWeight: '700', color: colors.text }}>{near.label}</Text>
      </Text>
      <Text style={{ fontSize: 14, fontWeight: '600', color: colors.link }}>· Change</Text>
    </PressScale>
  );
}
