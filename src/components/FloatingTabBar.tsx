import { BlurView } from 'expo-blur';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PressScale } from './ui';
import { useTheme } from '@/theme';

/** Detached glass pill tab bar. The active tab sits in its own lighter pill. */
export function FloatingTabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const glass = isDark ? 'rgba(22,19,31,0.96)' : 'rgba(255,255,255,0.96)';
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingBottom: Math.max(insets.bottom, 10) + 6, paddingHorizontal: 14 }}>
      <View
        style={{
          flexDirection: 'row',
          height: 66,
          borderRadius: 33,
          padding: 5,
          overflow: 'hidden',
          borderWidth: 1,
          borderColor: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.08)',
          backgroundColor: Platform.OS === 'ios' ? 'transparent' : glass,
          shadowColor: isDark ? colors.glow[0] : '#000',
          shadowOpacity: 0.45,
          shadowRadius: 20,
          shadowOffset: { width: 0, height: 8 },
          elevation: 12,
        }}
      >
        {Platform.OS === 'ios' ? <BlurView intensity={60} tint={isDark ? 'dark' : 'light'} style={[StyleSheet.absoluteFill, { backgroundColor: isDark ? 'rgba(28,28,30,0.6)' : 'rgba(255,255,255,0.6)' }]} /> : null}
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const focused = state.index === index;
          const label = typeof options.title === 'string' ? options.title : route.name;
          const color = focused ? colors.accent : colors.muted;
          const badge = options.tabBarBadge;
          const onPress = () => {
            const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!focused && !e.defaultPrevented) navigateToTab(route.key);
          };
          return (
            <PressScale
              key={route.key}
              onPress={onPress}
              onLongPress={() => emitter.emit({ type: 'tabLongPress', target: route.key })}
              accessibilityRole="tab"
              accessibilityState={{ selected: focused }}
              accessibilityLabel={badge ? `${label}, ${badge} new` : label}
              style={{ flex: 1, borderRadius: 28, alignItems: 'center', justifyContent: 'center', gap: 2, backgroundColor: focused ? (isDark ? 'rgba(200,255,62,0.13)' : 'rgba(107,59,255,0.1)') : 'transparent' }}
            >
              <View>
                {options.tabBarIcon?.({ focused, color, size: 24 })}
                {badge !== undefined ? (
                  <View style={{ position: 'absolute', top: -4, right: -10, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontSize: 11, fontWeight: '800', color: colors.onAccent }}>{String(badge)}</Text>
                  </View>
                ) : null}
              </View>
              <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: focused ? '700' : '600', color }}>{label}</Text>
            </PressScale>
          );
        })}
      </View>
    </View>
  );
}
