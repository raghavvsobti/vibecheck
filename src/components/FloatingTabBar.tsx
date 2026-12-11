import Ionicons from '@expo/vector-icons/Ionicons';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PressScale } from './ui';
import { ink, useTheme } from '@/theme';
import { settle } from '@/theme/motion';

const HEIGHT = 68;
const PAD = 6;

/** Floating tab bar. A chalk pill slides under the active tab, and Check In is a mango button in the middle. */
export function FloatingTabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [width, setWidth] = useState(0);
  const count = state.routes.length;
  const slot = width > 0 ? (width - PAD * 2) / count : 0;
  const x = useSharedValue(0);
  useEffect(() => {
    if (slot > 0) x.set(withSpring(state.index * slot, settle));
  }, [state.index, slot, x]);
  const pill = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));

  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingBottom: Math.max(insets.bottom, 10) + 6, paddingHorizontal: 14 }}>
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        style={{ flexDirection: 'row', height: HEIGHT, borderRadius: HEIGHT / 2, padding: PAD, backgroundColor: colors.card, borderWidth: 1.5, borderColor: colors.sep, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, elevation: 12 }}
      >
        {slot > 0 ? <Animated.View style={[{ position: 'absolute', left: PAD + 4, top: PAD, width: slot - 8, height: HEIGHT - PAD * 2 - 3, borderRadius: (HEIGHT - PAD * 2) / 2, backgroundColor: colors.fill }, pill]} /> : null}
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const focused = state.index === index;
          const label = typeof options.title === 'string' ? options.title : route.name;
          const badge = options.tabBarBadge;
          const isAdd = route.name === 'add';
          const color = focused ? colors.text : colors.muted;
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
              style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 2 }}
            >
              {isAdd ? (
                <View style={{ width: 50, height: 50, borderRadius: 25, backgroundColor: ink.mango, alignItems: 'center', justifyContent: 'center', borderWidth: 2.5, borderColor: ink.chalk, transform: [{ rotate: '-6deg' }] }}>
                  <Ionicons name="checkmark-sharp" size={30} color={ink.black} />
                </View>
              ) : (
                <>
                  <View>
                    {options.tabBarIcon?.({ focused, color, size: 24 })}
                    {badge !== undefined ? (
                      <View style={{ position: 'absolute', top: -5, right: -11, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: ink.magenta, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={{ fontSize: 11, fontWeight: '800', color: '#FFFFFF' }}>{String(badge)}</Text>
                      </View>
                    ) : null}
                  </View>
                  <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: focused ? '800' : '600', color }}>{label}</Text>
                </>
              )}
            </PressScale>
          );
        })}
      </View>
    </View>
  );
}
