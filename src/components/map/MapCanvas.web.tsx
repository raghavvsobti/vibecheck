import { useImperativeHandle, useState, type Ref } from 'react';
import { Pressable, View } from 'react-native';
import { PersonMarker, PinMarker } from './Markers';
import type { MapCanvasProps, MapCanvasRef } from './types';
import { useAuth } from '@/state/auth';
import { useTheme } from '@/theme';

/** Browser stand-in for the phone map: the same pins on a flat grid, centred on the start point. */
export function MapCanvas({ ref, pins, live, me, start, selectedPin, selectedPerson, onPin, onPerson, onBackground }: MapCanvasProps & { ref?: Ref<MapCanvasRef> }) {
  const { colors } = useTheme();
  const { profile } = useAuth();
  const [view, setView] = useState(start);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useImperativeHandle(ref, () => ({ flyTo: (r) => setView(r) }));
  // Degrees of longitude across the screen at this zoom.
  const span = 360 / Math.pow(2, Math.max(0, view.zoom - 4));
  const at = (lat: number, lon: number) => ({ left: box.w / 2 + ((lon - view.lon) / span) * box.w, top: box.h / 2 - ((lat - view.lat) / span) * box.w });
  const inside = (p: { left: number; top: number }) => p.left > -40 && p.left < box.w + 40 && p.top > -40 && p.top < box.h + 40;

  return (
    <View onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.card, overflow: 'hidden' }}>
      <Pressable accessibilityLabel="Map" onPress={onBackground} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
      {Array.from({ length: 9 }, (_, i) => (
        <View key={i} pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: `${(i + 1) * 10}%`, height: 1, backgroundColor: colors.sep, opacity: 0.5 }} />
      ))}
      {Array.from({ length: 5 }, (_, i) => (
        <View key={i} pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: `${(i + 1) * 16.6}%`, width: 1, backgroundColor: colors.sep, opacity: 0.5 }} />
      ))}
      {box.w
        ? pins.map((p) => {
            const pos = at(p.lat, p.lon);
            return inside(pos) ? (
              <Pressable key={p.id} onPress={() => onPin(p.id)} accessibilityRole="button" accessibilityLabel={`${p.item.title}, ${p.entries.length} check-ins`} style={{ position: 'absolute', left: pos.left - 32, top: pos.top - 32, zIndex: selectedPin === p.id ? 3 : 1 }}>
                <PinMarker pin={p} selected={selectedPin === p.id} />
              </Pressable>
            ) : null;
          })
        : null}
      {box.w
        ? live.map((l) => {
            const pos = at(l.lat, l.lon);
            return inside(pos) ? (
              <Pressable key={l.profile.id} onPress={() => onPerson(l.profile.id)} accessibilityRole="button" accessibilityLabel={`${l.profile.displayName} is here`} style={{ position: 'absolute', left: pos.left - 42, top: pos.top - 42, zIndex: 4 }}>
                <PersonMarker person={l} selected={selectedPerson === l.profile.id} />
              </Pressable>
            ) : null;
          })
        : null}
      {box.w && me && profile ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: at(me.lat, me.lon).left - 42, top: at(me.lat, me.lon).top - 42, zIndex: 5 }}>
          <PersonMarker person={{ profile, updatedAt: new Date().toISOString() }} you />
        </View>
      ) : null}
    </View>
  );
}
