import Ionicons from '@expo/vector-icons/Ionicons';
import { ActivityIndicator, Pressable, View } from 'react-native';
import Animated, { FadeInDown, FadeOut, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { Text } from '@/components/Text';
import { PressScale } from './ui';
import { installUpdate, updateLater, useAppUpdate } from '@/lib/appUpdate';
import { display, useTheme } from '@/theme';

const mb = (bytes: number) => `${Math.round(bytes / 1048576)} MB`;

/** "Update ready" card at the top of Home. Downloads the new APK in place and opens the installer. */
export function UpdateCard() {
  const { colors } = useTheme();
  const { state, showCard } = useAppUpdate();
  const progress = state.phase === 'downloading' ? state.progress : state.phase === 'installing' ? 1 : 0;
  const bar = useAnimatedStyle(() => ({ width: withTiming(`${Math.round(progress * 100)}%`, { duration: 250 }) }));
  if (!showCard || !('release' in state)) return null;
  const { release } = state;
  const busy = state.phase === 'downloading' || state.phase === 'installing';

  const title = state.phase === 'downloading' ? `Downloading ${Math.round(state.progress * 100)}%` : state.phase === 'installing' ? 'Opening the installer' : state.phase === 'failed' ? 'Update in your browser' : 'Update ready';
  const body =
    state.phase === 'downloading'
      ? `Build ${release.build}, ${mb(release.size)}. Keep the app open.`
      : state.phase === 'installing'
        ? 'Tap Update on the next screen. Android may ask you to allow installs from VibeCheck once.'
        : state.phase === 'failed'
          ? 'Your browser is downloading it. Open the file when it finishes.'
          : `Build ${release.build} is out. ${mb(release.size)}, takes about a minute.`;

  return (
    <Animated.View entering={FadeInDown.duration(300)} exiting={FadeOut.duration(200)} style={{ borderRadius: 18, backgroundColor: colors.card, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
        <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
          {busy ? <ActivityIndicator color={colors.onAccent} /> : <Ionicons name="arrow-down" size={22} color={colors.onAccent} />}
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[display, { fontSize: 18, color: colors.text }]}>{title}</Text>
          <Text style={{ fontSize: 13, color: colors.text2, marginTop: 2 }}>{body}</Text>
        </View>
        {busy ? null : (
          <Pressable onPress={updateLater} hitSlop={10} accessibilityRole="button" accessibilityLabel="Remind me at the next build" style={{ minWidth: 32, minHeight: 32, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="close" size={20} color={colors.muted} />
          </Pressable>
        )}
      </View>
      {busy ? (
        <View style={{ height: 4, backgroundColor: colors.fill }}>
          <Animated.View style={[{ height: 4, backgroundColor: colors.accent }, bar]} />
        </View>
      ) : (
        <View style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 14, paddingBottom: 14 }}>
          <PressScale onPress={installUpdate} accessibilityRole="button" style={{ flex: 1, minHeight: 44, borderRadius: 22, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: colors.onAccent }}>{state.phase === 'failed' ? 'Try again' : 'Update'}</Text>
          </PressScale>
          <PressScale onPress={updateLater} accessibilityRole="button" style={{ minHeight: 44, paddingHorizontal: 18, borderRadius: 22, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>Later</Text>
          </PressScale>
        </View>
      )}
    </Animated.View>
  );
}
