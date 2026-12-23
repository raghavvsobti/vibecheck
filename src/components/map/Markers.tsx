import Ionicons from '@expo/vector-icons/Ionicons';
import { memo, useEffect } from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming, ZoomIn } from 'react-native-reanimated';
import { Sticker } from '../fx/Sticker';
import { Text } from '../Text';
import { Avatar } from '../ui';
import { avatarColor, initials } from '@/lib/format';
import { BUNCH_SHOW, bunchFace, bunchLabel, bunchRadius, honeycomb, isFresh, type Bunch, type MapSpot, type Pin } from '@/lib/map';
import type { LivePerson } from '@/lib/types';
import { ink, useTheme } from '@/theme';

/** The name plate under a marker. */
function Plate({ children, color = ink.black, on = ink.chalk }: { children: string; color?: string; on?: string }) {
  return (
    <View style={{ maxWidth: 132, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 9, backgroundColor: color }}>
      <Text numberOfLines={1} style={{ fontSize: 11, lineHeight: 14, fontWeight: '800', color: on }}>{children}</Text>
    </View>
  );
}

/** A place on your list, or one you searched for. No verdict yet, so no sticker. */
export function BareMark({ want, size }: { want?: boolean; size: number }) {
  return (
    <View style={{ width: size * 0.82, height: size * 0.82, borderRadius: size, backgroundColor: ink.chalk, borderWidth: 2.5, borderColor: want ? ink.magenta : ink.cobalt, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={want ? 'bookmark' : 'location'} size={size * 0.42} color={want ? ink.magenta : ink.cobalt} />
    </View>
  );
}

const Mark = ({ pin, size }: { pin: Pin; size: number }) => (pin.entries.length ? <Sticker verdict={pin.top} size={size} /> : <BareMark want={pin.want} size={size} />);

/** A place: the verdict sticker, with a count when several friends went. The sticker sits on the exact spot. */
function PinMarker({ pin, selected, named }: { pin: Pin; selected: boolean; named: boolean }) {
  const size = selected ? 58 : 44;
  const label = named || selected;
  return (
    <View style={{ width: label ? 136 : 64, height: label ? 104 : 64, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 64, height: 64, alignItems: 'center', justifyContent: 'center' }}>
        <Mark pin={pin} size={size} />
        {pin.entries.length > 1 ? (
          <View style={{ position: 'absolute', right: 4, top: 4, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: ink.black, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: ink.chalk }}>
            <Text style={{ fontSize: 11, fontWeight: '800', color: ink.chalk }}>{pin.entries.length}</Text>
          </View>
        ) : null}
      </View>
      {label ? <View style={{ position: 'absolute', bottom: 2, left: 0, right: 0, alignItems: 'center' }}><Plate>{pin.item.title}</Plate></View> : null}
    </View>
  );
}

/** A friend who is sharing: their face in a ring. The ring pulses when the spot is fresh. */
export const PersonMarker = memo(function PersonMarker({ person, selected, you }: { person: Pick<LivePerson, 'profile' | 'updatedAt'>; selected?: boolean; you?: boolean }) {
  const { colors } = useTheme();
  const still = useReducedMotion();
  const fresh = isFresh(person.updatedAt);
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
      <View style={{ position: 'absolute', bottom: 2 }}>
        <Plate color={color} on={you ? '#FFFFFF' : ink.black}>{you ? 'You' : person.profile.displayName.split(' ')[0]}</Plate>
      </View>
    </View>
  );
});

const One = ({ s, size }: { s: MapSpot; size: number }) =>
  s.pin ? (
    <Mark pin={s.pin} size={size} />
  ) : (
    <View style={{ borderRadius: size, padding: 2, backgroundColor: s.me ? ink.cobalt : ink.mango }}>
      <Avatar initials={initials(s.person!.profile.displayName)} color={avatarColor(s.person!.profile.id)} uri={s.person!.profile.avatarUrl} size={size - 4} />
    </View>
  );

/** Things too close to draw apart, packed like honeycomb so none hides another. */
function Pack({ b }: { b: Bunch }) {
  const n = b.spots.length;
  const shown = Math.min(n, BUNCH_SHOW);
  const s = bunchFace(shown);
  const r = bunchRadius(n);
  const lead = b.spots[0];
  const [color, on] = lead.me ? [ink.cobalt, '#FFFFFF'] : lead.person ? [ink.mango, ink.black] : [ink.black, ink.chalk];
  return (
    <View style={{ width: Math.max(r * 2, 136), height: r * 2 + 44, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: r * 2, height: r * 2 }}>
        {honeycomb(shown).map(([x, y], i) => {
          const more = n > BUNCH_SHOW && i === shown - 1;
          return (
            <View key={b.spots[i].id} style={{ position: 'absolute', left: r + x * (s + 2) - s / 2, top: r + y * (s + 2) - s / 2, width: s, height: s, alignItems: 'center', justifyContent: 'center' }}>
              {more ? (
                <View style={{ width: s - 4, height: s - 4, borderRadius: s, backgroundColor: ink.magenta, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontSize: 11, fontWeight: '800', color: ink.black }}>{`+${n - BUNCH_SHOW + 1}`}</Text>
                </View>
              ) : (
                <One s={b.spots[i]} size={s} />
              )}
            </View>
          );
        })}
      </View>
      <View style={{ position: 'absolute', bottom: 0, left: 0, right: 0, alignItems: 'center' }}><Plate color={color} on={on}>{bunchLabel(b)}</Plate></View>
    </View>
  );
}

/** Whatever sits at one point of the map: a place, a person, or a bunch. */
export const BunchMarker = memo(function BunchMarker({ b, selected, named, index = 0 }: { b: Bunch; selected: boolean; named: boolean; index?: number }) {
  const still = useReducedMotion();
  const one = b.spots.length === 1 ? b.spots[0] : null;
  return (
    <Animated.View entering={still ? undefined : ZoomIn.delay(Math.min(index, 8) * 45).duration(260)}>
      {one?.pin ? <PinMarker pin={one.pin} selected={selected} named={named} /> : one?.person ? <PersonMarker person={one.person} selected={selected} you={one.me} /> : <Pack b={b} />}
    </Animated.View>
  );
});

/** What a screen reader says for a marker. */
export function bunchSays(b: Bunch): string {
  const one = b.spots.length === 1 ? b.spots[0] : null;
  if (one?.pin) return one.pin.entries.length ? `${one.pin.item.title}, ${one.pin.entries.length} ${one.pin.entries.length === 1 ? 'verdict' : 'verdicts'}` : `${one.pin.item.title}, no verdict yet`;
  if (one?.me) return 'You';
  if (one) return `${one.person!.profile.displayName} is here`;
  return `${bunchLabel(b)}, open the list`;
}
