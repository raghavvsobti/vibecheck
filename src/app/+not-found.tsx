import { router } from 'expo-router';
import { View } from 'react-native';
import { Sticker } from '@/components/fx/Sticker';
import { Text } from '@/components/Text';
import { PressScale } from '@/components/ui';
import { display, useTheme } from '@/theme';

/** A link that leads to no screen. */
export default function NotFound() {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 14 }}>
      <View style={{ transform: [{ rotate: '-8deg' }] }}><Sticker verdict="skip" size={104} /></View>
      <Text accessibilityRole="header" style={{ ...display, fontSize: 26, lineHeight: 30, textAlign: 'center', color: colors.text }}>This page does not exist</Text>
      <Text style={{ fontSize: 15, lineHeight: 21, textAlign: 'center', color: colors.muted }}>The link is old or has a typo.</Text>
      <PressScale onPress={() => router.replace('/')} accessibilityRole="button" style={{ marginTop: 6, minHeight: 48, paddingHorizontal: 28, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent }}>
        <Text style={{ fontSize: 15, fontWeight: '800', color: colors.onAccent }}>Go to Home</Text>
      </PressScale>
    </View>
  );
}
