import { Platform, StyleSheet, type ColorValue } from 'react-native';
import { router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { BlurView } from 'expo-blur';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useActivity, useWatchPrompts } from '@/hooks/data';
import { useTheme } from '@/theme';

type IconName = keyof typeof Ionicons.glyphMap;

const icon = (on: IconName, off: IconName) =>
  function TabIcon({ color, focused }: { color: ColorValue; focused: boolean }) {
    return <Ionicons name={focused ? on : off} size={26} color={color as string} />;
  };

export default function TabsLayout() {
  const { colors, isDark } = useTheme();
  const badge = (useWatchPrompts().data?.length ?? 0) + (useActivity().data?.filter((e) => e.type === 'request').length ?? 0);
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.link,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { position: 'absolute', borderTopColor: colors.sep, backgroundColor: Platform.OS === 'ios' ? 'transparent' : colors.card },
        tabBarBackground: () =>
          Platform.OS === 'ios' ? <BlurView intensity={80} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} /> : null,
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Feed', tabBarIcon: icon('home', 'home-outline') }} />
      <Tabs.Screen name="search" options={{ title: 'Search', tabBarIcon: icon('search', 'search-outline') }} />
      <Tabs.Screen
        name="add"
        options={{ title: 'Check In', tabBarIcon: icon('add-circle', 'add-circle-outline') }}
        listeners={{
          tabPress: (e) => {
            e.preventDefault();
            router.push('/check-in');
          },
        }}
      />
      <Tabs.Screen name="activity" options={{ title: 'Activity', tabBarIcon: icon('notifications', 'notifications-outline'), tabBarBadge: badge > 0 ? badge : undefined }} />
      <Tabs.Screen name="lists" options={{ title: 'Lists', tabBarIcon: icon('list', 'list-outline') }} />
    </Tabs>
  );
}
