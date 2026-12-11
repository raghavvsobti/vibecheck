import { View } from 'react-native';
import { Text } from './Text';
import { display, ink } from '@/theme';

/** The VibeCheck mark: "vc" on a magenta tile, the short form of the app icon's "vibe check" lockup. */
export function AppMark({ size = 34 }: { size?: number }) {
  const letter = { ...display, fontSize: size * 0.62, lineHeight: size * 0.8, letterSpacing: -size * 0.03 };
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size, borderRadius: size * 0.28, backgroundColor: ink.magenta, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-6deg' }] }}>
      <Text style={[letter, { color: ink.chalk }]}>v</Text>
      <Text style={[letter, { color: ink.black }]}>c</Text>
    </View>
  );
}
