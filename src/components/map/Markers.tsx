import { memo, useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { Sticker } from '../fx/Sticker';
import { Text } from '../Text';
import { Avatar } from '../ui';
import type { Pin } from '@/lib/map';
import { avatarColor, initials } from '@/lib/format';
import type { LivePerson } from '@/lib/types';
import { ink, useTheme } from '@/theme';

/** A place: the verdict sticker, with a count when several friends went. */
export const PinMarker = memo(function PinMarker({ pin, selected }: { pin: Pin; selected: boolean }) {
  const size = selected ? 58 : 44;
  return (
    <View style={{ width: 64, height: 64, alignItems: 'center', justifyContent: 'center' }}>
      <Sticker verdict={pin.top} size={size} />
      {pin.entries.length > 1 ? (
        <View style={{ position: 'absolute', right: 4, top: 4, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: ink.black, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: ink.chalk }}>
          <Text style={{ fontSize: 11, fontWeight: '800', color: ink.chalk }}>{pin.entries.length}</Text>
        </View>
      ) : null}
    </View>
  );
});

/** A friend who is sharing: their face in a ring. The ring pulses when the spot is fresh. */
export const PersonMarker = memo(function PersonMarker({ person, selected, you }: { person: Pick<LivePerson, 'profile' | 'updatedAt'>; selected?: boolean; you?: boolean }) {
  const { colors } = useTheme();
  const still = useReducedMotion();
  const fresh = Date.now() - new Date(person.updatedAt).getTime() < 15 * 60000;
  const pulse = useSharedValue(0);
  useEffect(() => {
    if (!fresh || still) return;
    pulse.set(withRepeat(withTiming(1, { duration: 1800, easing: Easing.out(Easing.quad) }), -1, false));
  }, [fresh, still, pulse]);
  const ring = useAnimatedStyle(() => ({ opacity: 0.5 * (1 - pulse.value), transform: [{ scale: 1 + pulse.value * 0.7 }] }));
  const color = you ? ink.cobalt : ink.mango;
  const size = selected ? 50 : 42;
  return (
    <View style={{ width: 84, height: 84, alignItems: 'center', justifyContent: 'center' }}>
      {fresh ? <Animated.View style={[{ position: 'absolute', width: size + 8, height: size + 8, borderRadius: (size + 8) / 2, backgroundColor: color }, ring]} /> : null}
      <View style={{ padding: 3, borderRadius: (size + 6) / 2, backgroundColor: color, opacity: fresh ? 1 : 0.75 }}>
        <View style={{ borderRadius: size / 2, borderWidth: 2, borderColor: colors.bg }}>
          <Avatar initials={initials(person.profile.displayName)} color={avatarColor(person.profile.id)} uri={person.profile.avatarUrl} size={size - 4} />
        </View>
      </View>
      <View style={{ position: 'absolute', bottom: 2, paddingHorizontal: 7, paddingVertical: 1, borderRadius: 8, backgroundColor: color }}>
        <Text numberOfLines={1} style={{ fontSize: 11, fontWeight: '800', color: you ? '#FFFFFF' : ink.black }}>{you ? 'You' : person.profile.displayName.split(' ')[0]}</Text>
      </View>
    </View>
  );
});
