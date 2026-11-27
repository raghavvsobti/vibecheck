import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PressScale } from '@/components/ui';
import { useTheme } from '@/theme';

const TILES = ['#B5653A', '#3A4A6B', '#6A8CAF', '#7A7A55', '#8A2E3B', '#4A3A6B', '#3A6B5A', '#C08A4A', '#5E9CFF', '#6E3B22', '#2E5E4E', '#9A4A6A', '#44342A', '#B33A2A', '#3B5B8A', '#7A5A2A'];

export default function SignIn() {
  const { colors } = useTheme();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const tile = (width + 60 - 30) / 4;
  // TODO: replace with Supabase auth (Apple, Google, phone OTP).
  const enter = () => router.replace('/(tabs)');

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={[styles.wall, { transform: [{ rotate: '-8deg' }] }]}>
        {TILES.map((c, i) => (
          <Animated.View
            key={i}
            entering={FadeIn.delay((i % 4) * 60 + Math.floor(i / 4) * 80).duration(600)}
            style={{ width: tile, height: tile * 1.45, borderRadius: 12, backgroundColor: c }}
          />
        ))}
      </View>
      <LinearGradient colors={['transparent', colors.bg]} locations={[0, 0.45]} style={styles.fade} />

      <View style={[styles.bottom, { paddingBottom: insets.bottom + 24 }]}>
        <Animated.View entering={FadeInDown.delay(350).springify().damping(18)}>
          <Text style={[styles.brand, { color: colors.accent }]}>Nextflix</Text>
          <Text style={[styles.tagline, { color: colors.text }]}>What your friends loved.{'\n'}Watch, read, play and go next.</Text>
        </Animated.View>
        <Animated.View entering={FadeInDown.delay(450).springify().damping(18)} style={{ gap: 10, marginTop: 12 }}>
          <PressScale onPress={enter} accessibilityRole="button" style={[styles.btn, { backgroundColor: colors.chip }]}>
            <Text style={[styles.btnText, { color: colors.onChip }]}>Continue with Apple</Text>
          </PressScale>
          <PressScale onPress={enter} accessibilityRole="button" style={[styles.btn, { backgroundColor: colors.card, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.sep }]}>
            <Text style={[styles.btnText, { color: colors.text }]}>Continue with Google</Text>
          </PressScale>
          <PressScale onPress={enter} accessibilityRole="button" style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={[styles.btnText, { color: colors.link }]}>Use phone number</Text>
          </PressScale>
        </Animated.View>
        <Text style={[styles.fine, { color: colors.muted }]}>{"We'll find friends from your contacts. You pick a public or private profile next."}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wall: { position: 'absolute', top: -20, left: -30, right: -30, flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  fade: { position: 'absolute', left: 0, right: 0, top: 160, bottom: 0 },
  bottom: { position: 'absolute', left: 24, right: 24, bottom: 0, gap: 14 },
  brand: { fontSize: 48, fontWeight: '800', letterSpacing: -1.4 },
  tagline: { marginTop: 8, fontSize: 22, fontWeight: '600', lineHeight: 28 },
  btn: { minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  btnText: { fontSize: 17, fontWeight: '600' },
  fine: { fontSize: 12, lineHeight: 18, textAlign: 'center' },
});
