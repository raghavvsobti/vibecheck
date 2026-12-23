import type { ColorValue } from 'react-native';
import { router } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { FloatingTabBar } from '@/components/FloatingTabBar';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Notifications from 'expo-notifications';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { useChats, useFriendBirthdays } from '@/hooks/data';
import { useActivityBadge } from '@/hooks/badge';
import { getNear, setNearCity } from '@/lib/near';
import { needsWelcome, pendingInvite } from '@/lib/invite';
import { syncBirthdayReminders } from '@/lib/reminders';
import { useAuth } from '@/state/auth';
import { useTheme } from '@/theme';

type IconName = keyof typeof Ionicons.glyphMap;

const icon = (on: IconName, off: IconName) =>
  function TabIcon({ color, focused }: { color: ColorValue; focused: boolean }) {
    return <Ionicons name={focused ? on : off} size={24} color={color as string} />;
  };

export default function TabsLayout() {
  const { colors } = useTheme();
  const birthdays = useFriendBirthdays().data;
  const badge = useActivityBadge();
  useChats(true);

  // Keep the yearly birthday reminders on this phone in step with your friends.
  useEffect(() => {
    if (birthdays) syncBirthdayReminders(birthdays);
  }, [birthdays]);

  // New here: the quick start opens first, and it leads on to a waiting invite. Otherwise the invite opens on its own.
  useEffect(() => {
    let alive = true;
    (async () => {
      const fresh = await needsWelcome();
      const code = fresh ? null : await pendingInvite();
      if (!alive) return;
      if (fresh) router.push('/taste?welcome=1');
      else if (code) router.push(`/invite/${code}`);
    })();
    return () => {
      alive = false;
    };
  }, []);

  // Restaurants and activities search around your profile city until you pick another.
  const { profile } = useAuth();
  useEffect(() => {
    const city = profile?.city;
    if (!city) return;
    getNear().then((n) => {
      if (!n) setNearCity(city).catch(() => {});
    });
  }, [profile?.city]);

  // Tapping a reminder opens Activity.
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const sub = Notifications.addNotificationResponseReceivedListener((r) => {
      const url = r.notification.request.content.data?.url;
      if (typeof url === 'string') router.push(url as '/activity');
    });
    return () => sub.remove();
  }, []);
  return (
    <Tabs
      tabBar={(props) => <FloatingTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.text,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: { position: 'absolute' },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: icon('home', 'home-outline') }} />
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
