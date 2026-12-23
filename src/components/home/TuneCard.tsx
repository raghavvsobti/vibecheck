import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { View } from 'react-native';
import { Text } from '../Text';
import { PressScale } from '../ui';
import { useTaste } from '@/hooks/data';
import { useTheme } from '@/theme';

const KEY = 'vibecheck-tune-hidden';

/** Shows once to people who joined before the quick start, until they do it or close it. */
export function useTuneCard() {
  const qc = useQueryClient();
  const taste = useTaste();
  const hidden = useQuery({ queryKey: ['pref', KEY], queryFn: async () => (await AsyncStorage.getItem(KEY)) === '1', staleTime: Infinity });
  return {
    show: taste.isSuccess && taste.data === null && hidden.data === false,
    dismiss: () => {
      qc.setQueryData(['pref', KEY], true);
      AsyncStorage.setItem(KEY, '1').catch(() => {});
    },
  };
}

export function TuneCard({ onClose }: { onClose: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, borderRadius: 22, padding: 12 }}>
      <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill }}>
        <Ionicons name="options-outline" size={20} color={colors.text} />
      </View>
      <PressScale haptic={false} onPress={() => router.push('/taste')} accessibilityRole="button" style={{ flex: 1 }}>
        <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>Tune your picks</Text>
        <Text style={{ fontSize: 13, color: colors.muted }}>Four quick questions, better suggestions.</Text>
      </PressScale>
      <PressScale onPress={onClose} accessibilityRole="button" accessibilityLabel="Hide this" style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="close" size={20} color={colors.muted} />
      </PressScale>
    </View>
  );
}
