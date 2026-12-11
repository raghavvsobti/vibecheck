import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { ink } from '@/theme';

type Props = { color?: string; rays?: string; rayOpacity?: number; origin?: { x: number; y: number }; spin?: boolean; grain?: boolean; style?: StyleProp<ViewStyle> };

/** Web stand-in for the Skia sunburst: the flat wall colour. */
export function Sunburst({ color = ink.cobalt, style }: Props) {
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: color }, style]} />;
}
