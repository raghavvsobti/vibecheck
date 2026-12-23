import type { ReactNode } from 'react';
import { ScrollView, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppHeader, HEADER_HEIGHT } from './AppHeader';
import { useTheme } from '@/theme';
import { KeyboardSafe } from './KeyboardSafe';
import { Refresher } from './Refresher';

/** Scrolling page with safe-area padding, an optional sticky header, and room for the floating tab bar. */
export function Screen({ children, tabs = true, gap = 16, style, onRefresh, refreshing = false, title, headerRight, onNearEnd }: { /** Fires when the reader is within two screens of the bottom. Used to mount more rows. */ onNearEnd?: () => void; title?: string; headerRight?: ReactNode; children: ReactNode; tabs?: boolean; gap?: number; style?: StyleProp<ViewStyle>; onRefresh?: () => void; refreshing?: boolean }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardSafe style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        refreshControl={onRefresh ? <Refresher refreshing={refreshing} onRefresh={onRefresh} offset={title ? insets.top + HEADER_HEIGHT : insets.top} /> : undefined}
        scrollEventThrottle={onNearEnd ? 120 : undefined}
        onScroll={
          onNearEnd
            ? (e) => {
                const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
                if (contentOffset.y + layoutMeasurement.height * 3 > contentSize.height) onNearEnd();
              }
            : undefined
        }
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[{ paddingTop: insets.top + (title ? HEADER_HEIGHT + 12 : 10), paddingBottom: insets.bottom + (tabs ? 120 : 40), paddingHorizontal: 16, gap }, style]}
      >
        {children}
      </ScrollView>
      {title ? <AppHeader title={title} right={headerRight} /> : null}
    </KeyboardSafe>
  );
}
