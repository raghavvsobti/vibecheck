import { FRAME_MAX } from '@/lib/frame';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { Modal, Platform, Pressable, View } from 'react-native';
import { Text } from '@/components/Text';
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PressScale } from './ui';
import { display, useTheme } from '@/theme';
import { ease } from '@/theme/motion';

type IconName = ComponentProps<typeof Ionicons>['name'];

export type SheetOption = {
  label: string;
  icon?: IconName;
  destructive?: boolean;
  onPress: () => void;
  /** Ask again before running a harmful action, the way Instagram and Facebook do. */
  confirm?: { title: string; message: string; action: string };
};

export const DESTRUCTIVE = { light: '#FF3B30', dark: '#FF453A' };

/** Bottom sheet with a list of actions. Harmful actions get a second confirm step inside the sheet. */
export function ActionSheet({ visible, onClose, header, options }: { visible: boolean; onClose: () => void; header?: ReactNode; options: SheetOption[] }) {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const [closing, setClosing] = useState(false);
  const [confirming, setConfirming] = useState<SheetOption | null>(null);
  const red = isDark ? DESTRUCTIVE.dark : DESTRUCTIVE.light;

  const close = (after?: () => void) => {
    setClosing(true);
    setTimeout(() => {
      onClose();
      // Reset once hidden, so the next open starts on the list.
      setClosing(false);
      setConfirming(null);
      after?.();
    }, 200);
  };

  const pick = (o: SheetOption) => {
    if (o.confirm) {
      if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      setConfirming(o);
    } else close(o.onPress);
  };

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent navigationBarTranslucent onRequestClose={() => close()}>
      {!closing && (
        <Animated.View entering={FadeIn.duration(200)} exiting={FadeOut.duration(180)} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)' }}>
          <Pressable accessibilityLabel="Close" style={{ flex: 1 }} onPress={() => close()} />
        </Animated.View>
      )}
      {!closing && (
        <Animated.View
          entering={SlideInDown.duration(280).easing(ease)}
          exiting={SlideOutDown.duration(200).easing(ease)}
          style={{ position: 'absolute', left: 0, right: 0, bottom: 0, maxWidth: FRAME_MAX, marginHorizontal: 'auto', backgroundColor: colors.card, borderTopLeftRadius: 22, borderTopRightRadius: 22, paddingBottom: insets.bottom + 12, paddingTop: 8 }}
        >
          <View style={{ width: 36, height: 5, borderRadius: 3, backgroundColor: colors.sep, alignSelf: 'center', marginBottom: 8 }} />
          {confirming?.confirm ? (
            <Animated.View key="confirm" entering={FadeIn.duration(180)} style={{ paddingHorizontal: 20, paddingTop: 8, gap: 10 }}>
              <Text style={{ ...display, fontSize: 20, color: colors.text, textAlign: 'center' }}>{confirming.confirm.title}</Text>
              <Text style={{ fontSize: 15, lineHeight: 21, color: colors.muted, textAlign: 'center' }}>{confirming.confirm.message}</Text>
              <PressScale
                onPress={() => close(confirming.onPress)}
                accessibilityRole="button"
                style={{ minHeight: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: red, marginTop: 8 }}
              >
                <Text style={{ fontSize: 17, fontWeight: '700', color: '#FFFFFF' }}>{confirming.confirm.action}</Text>
              </PressScale>
              <PressScale onPress={() => close()} accessibilityRole="button" style={{ minHeight: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill }}>
                <Text style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>Cancel</Text>
              </PressScale>
            </Animated.View>
          ) : (
            <Animated.View key="list" entering={FadeIn.duration(150)}>
              {header ? <View style={{ paddingHorizontal: 20, paddingVertical: 10, borderBottomWidth: 0.5, borderBottomColor: colors.sep }}>{header}</View> : null}
              {options.map((o) => (
                <PressScale key={o.label} onPress={() => pick(o)} accessibilityRole="button" style={{ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 16, paddingHorizontal: 22 }}>
                  {o.icon ? <Ionicons name={o.icon} size={22} color={o.destructive ? red : colors.text} /> : null}
                  <Text style={{ fontSize: 17, fontWeight: '500', color: o.destructive ? red : colors.text }}>{o.label}</Text>
                </PressScale>
              ))}
            </Animated.View>
          )}
        </Animated.View>
      )}
    </Modal>
  );
}
