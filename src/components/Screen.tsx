import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppHeader, HEADER_HEIGHT } from './AppHeader';
import { Aurora } from './fx/Aurora';
import { useTheme } from '@/theme';

/** Soft ambient glow at the top of a page, like light spilling from the hero art. */
export const GLOW = 'on';

/** Scrolling page with safe-area padding, an optional sticky header, and room for the floating tab bar. */
export function Screen({ children, tabs = true, gap = 16, style, onRefresh, refreshing = false, glow = GLOW, title, headerRight }: { title?: string; headerRight?: ReactNode; children: ReactNode; tabs?: boolean; gap?: number; style?: StyleProp<ViewStyle>; onRefresh?: () => void; refreshing?: boolean; glow?: string | null }) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {glow && isDark ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 460 }}>
          <Aurora strength={0.34} animated={false} />
          <LinearGradient colors={[`${colors.bg}00`, colors.bg]} locations={[0.25, 1]} style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }} />
        </View>
      ) : null}
      <ScrollView
        refreshControl={onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.muted} /> : undefined}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[{ paddingTop: insets.top + (title ? HEADER_HEIGHT + 12 : 10), paddingBottom: insets.bottom + (tabs ? 120 : 40), paddingHorizontal: 16, gap }, style]}
      >
        {children}
      </ScrollView>
      {title ? <AppHeader title={title} right={headerRight} /> : null}
    </View>
  );
}
