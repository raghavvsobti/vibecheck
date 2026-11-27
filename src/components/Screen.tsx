import type { ReactNode } from 'react';
import { ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme';

/** Scrolling page with safe-area padding and room for the floating tab bar. */
export function Screen({ children, tabs = true, gap = 16, style }: { children: ReactNode; tabs?: boolean; gap?: number; style?: StyleProp<ViewStyle> }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[{ paddingTop: insets.top + 10, paddingBottom: insets.bottom + (tabs ? 100 : 40), paddingHorizontal: 16, gap }, style]}
      >
        {children}
      </ScrollView>
    </View>
  );
}
