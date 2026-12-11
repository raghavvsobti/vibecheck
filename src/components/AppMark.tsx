import Ionicons from '@expo/vector-icons/Ionicons';
import { View } from 'react-native';
import { ink } from '@/theme';

/** The VibeCheck mark: a mango seal with a bold check. Two turned squares make the eight points. */
export function AppMark({ size = 34 }: { size?: number }) {
  const sq = size * 0.8;
  const block = { position: 'absolute' as const, width: sq, height: sq, borderRadius: size * 0.12, backgroundColor: ink.mango };
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-8deg' }] }}>
      <View style={block} />
      <View style={[block, { transform: [{ rotate: '45deg' }] }]} />
      <Ionicons name="checkmark-sharp" size={size * 0.62} color={ink.black} />
    </View>
  );
}
