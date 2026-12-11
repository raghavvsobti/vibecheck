import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { Text } from '@/components/Text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppMark } from './AppMark';
import { Avatar, PressScale } from './ui';
import { useUnreadChats } from '@/hooks/data';
import { avatarColor, initials } from '@/lib/format';
import { useAuth } from '@/state/auth';
import { display, ink, useTheme } from '@/theme';

export const HEADER_HEIGHT = 52;

/** Short sticky header for every tab: mark, title, extra actions, the map, chats and your photo. Alerts live in the Activity tab. */
export function AppHeader({ title, right }: { title: string; right?: ReactNode }) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const { profile } = useAuth();
  const unread = useUnreadChats();
  const glass = `${colors.bg}F0`;

  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10, paddingTop: insets.top, backgroundColor: Platform.OS === 'ios' ? 'transparent' : glass, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.08)' }}>
      {Platform.OS === 'ios' ? <BlurView intensity={70} tint={isDark ? 'dark' : 'light'} style={StyleSheet.absoluteFill} /> : null}
      <View style={{ height: HEADER_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14 }}>
        <PressScale onPress={() => router.navigate('/')} accessibilityRole="button" accessibilityLabel="Home" hitSlop={8}>
          <AppMark size={26} />
        </PressScale>
        <Text accessibilityRole="header" numberOfLines={1} style={{ ...display, flex: 1, fontSize: 25, letterSpacing: -0.6, color: colors.text }}>{title}</Text>
        {right}
        <PressScale onPress={() => router.push('/map')} accessibilityRole="button" accessibilityLabel="Friends map" style={{ width: 36, height: 38, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="map-outline" size={23} color={colors.text} />
        </PressScale>
        <PressScale onPress={() => router.push('/chats')} accessibilityRole="button" accessibilityLabel={unread ? `Chats, ${unread} new` : 'Chats'} style={{ width: 36, height: 38, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="chatbubble-ellipses-outline" size={23} color={colors.text} />
          {unread ? (
            <View style={{ position: 'absolute', top: 1, right: -2, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: ink.magenta, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 11, fontWeight: '800', color: '#FFFFFF' }}>{unread > 99 ? '99+' : String(unread)}</Text>
            </View>
          ) : null}
        </PressScale>
        <PressScale onPress={() => router.push('/friend/me')} accessibilityRole="button" accessibilityLabel="Your profile" style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
          <Avatar initials={initials(profile?.displayName ?? '?')} color={avatarColor(profile?.id ?? 'me')} uri={profile?.avatarUrl} size={32} />
        </PressScale>
      </View>
    </View>
  );
}

/** Round icon button for the header. */
export function HeaderButton({ icon, label, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <PressScale onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={{ width: 38, height: 38, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} size={23} color={colors.text} />
    </PressScale>
  );
}
