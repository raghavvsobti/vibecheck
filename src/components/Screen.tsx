import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTheme } from '@/theme';

/** Scrolling page with safe-area padding and room for the floating tab bar. */
/** Soft ambient glow at the top of a page, like light spilling from the hero art. */
export const GLOW = '#4A2A20';

export function Screen({ children, tabs = true, gap = 16, style, onRefresh, refreshing = false, glow = GLOW }: { children: ReactNode; tabs?: boolean; gap?: number; style?: StyleProp<ViewStyle>; onRefresh?: () => void; refreshing?: boolean; glow?: string | null }) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {glow && isDark ? (
        <LinearGradient pointerEvents="none" colors={[glow, `${colors.bg}00`]} locations={[0, 1]} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 520 }} />
      ) : null}
      <ScrollView
        refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.muted} /> : undefined}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[{ paddingTop: insets.top + 10, paddingBottom: insets.bottom + (tabs ? 120 : 40), paddingHorizontal: 16, gap }, style]}
      >
        {children}
      </ScrollView>
    </View>
  );
}
