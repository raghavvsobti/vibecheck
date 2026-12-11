import type { ReactNode } from 'react';
import { RefreshControl, ScrollView, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppHeader, HEADER_HEIGHT } from './AppHeader';
import { useTheme } from '@/theme';

/** Scrolling page with safe-area padding, an optional sticky header, and room for the floating tab bar. */
export function Screen({ children, tabs = true, gap = 16, style, onRefresh, refreshing = false, title, headerRight }: { title?: string; headerRight?: ReactNode; children: ReactNode; tabs?: boolean; gap?: number; style?: StyleProp<ViewStyle>; onRefresh?: () => void; refreshing?: boolean }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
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
