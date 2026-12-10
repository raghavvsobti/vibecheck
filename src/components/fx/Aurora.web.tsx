import { LinearGradient } from 'expo-linear-gradient';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useTheme } from '@/theme';

type Props = { strength?: number; grain?: boolean; animated?: boolean; colors?: [string, string, string]; style?: StyleProp<ViewStyle> };

/** Web stand-in for the Skia glow: a plain soft gradient. */
export function Aurora({ strength = 0.55, colors, style }: Props) {
  const theme = useTheme();
  const [a, b] = colors ?? theme.colors.glow;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: strength * 0.6 }, style]}>
      <LinearGradient colors={[a, 'transparent', b]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
    </View>
  );
}
