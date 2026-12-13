import 'maplibre-gl/dist/maplibre-gl.css';
import maplibregl from 'maplibre-gl';
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { Pressable, View } from 'react-native';
import { PersonMarker, PinMarker } from './Markers';
import type { MapCanvasProps, MapCanvasRef } from './types';
import { useAuth } from '@/state/auth';

// The same free OpenFreeMap styles the phone app uses. No key and no account.
const STYLE = { dark: 'https://tiles.openfreemap.org/styles/dark', light: 'https://tiles.openfreemap.org/styles/liberty' };

type Spot = { key: string; lat: number; lon: number };

/**
 * The website's map: MapLibre in the browser, with the app's own stickers and faces as markers.
 * Each marker is a plain element on the map. React draws into it through a portal, so markers keep the theme.
 */
export function MapCanvas({ ref, pins, live, me, dark, start, selectedPin, selectedPerson, onPin, onPerson, onBackground, bottomPad }: MapCanvasProps & { ref?: Ref<MapCanvasRef> }) {
  const { profile } = useAuth();
  const box = useRef<HTMLDivElement | null>(null);
  const [map, setMap] = useState<maplibregl.Map | null>(null);
  const failed = useRef(false);
  // One element per marker key, made once and reused, so a portal never loses its target.
  const [els] = useState(() => new Map<string, HTMLDivElement>());
  const markers = useRef(new Map<string, maplibregl.Marker>());
  const el = (key: string) => {
    let e = els.get(key);
    if (!e) {
      e = document.createElement('div');
      els.set(key, e);
    }
    return e;
  };

  // Start the map once. The first view comes from `start`, later moves from flyTo.
  useEffect(() => {
    if (!box.current) return;
    const m = new maplibregl.Map({
      container: box.current,
      style: dark ? STYLE.dark : STYLE.light,
      center: [start.lon, start.lat],
      zoom: start.zoom,
      minZoom: 1,
      maxZoom: 17,
      dragRotate: false,
      pitchWithRotate: false,
      attributionControl: { compact: true },
    });
    m.touchZoomRotate.disableRotation();
    // If the dark style fails, fall back to the light one so there is always a map.
    m.on('error', () => {
      if (!failed.current && dark) {
        failed.current = true;
        m.setStyle(STYLE.light);
      }
    });
    setMap(m);
    const owned = markers.current;
    return () => {
      owned.forEach((mk) => mk.remove());
      owned.clear();
      m.remove();
      setMap(null);
    };
    // The map is made once. Theme changes go through setStyle below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (map && !failed.current) map.setStyle(dark ? STYLE.dark : STYLE.light);
  }, [map, dark]);

  // A tap on empty map clears the selection. Taps on markers stop before they reach the map.
  useEffect(() => {
    if (!map) return;
    const tap = () => onBackground();
    map.on('click', tap);
    return () => {
      map.off('click', tap);
    };
  }, [map, onBackground]);

  // Keep the markers on the map in step with the data.
  const spots: Spot[] = [
    ...pins.map((p) => ({ key: `pin-${p.id}`, lat: p.lat, lon: p.lon })),
    ...live.map((l) => ({ key: `live-${l.profile.id}`, lat: l.lat, lon: l.lon })),
    ...(me && profile ? [{ key: 'me', lat: me.lat, lon: me.lon }] : []),
  ];
  const sig = spots.map((s) => `${s.key}@${s.lat},${s.lon}`).join('|');
  useEffect(() => {
    if (!map) return;
    const want = new Set(spots.map((s) => s.key));
    markers.current.forEach((mk, key) => {
      if (!want.has(key)) {
        mk.remove();
        markers.current.delete(key);
      }
    });
    for (const s of spots) {
      const at: [number, number] = [s.lon, s.lat];
      const have = markers.current.get(s.key);
      if (have) have.setLngLat(at);
      else markers.current.set(s.key, new maplibregl.Marker({ element: el(s.key), anchor: 'center' }).setLngLat(at).addTo(map));
    }
    // `sig` covers every key and position in `spots`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, sig]);

  useImperativeHandle(ref, () => ({
    flyTo: (r) => map?.flyTo({ center: [r.lon, r.lat], zoom: r.zoom, duration: 900, padding: { top: 0, left: 0, right: 0, bottom: bottomPad } }),
  }));

  const stop = (e: { stopPropagation?: () => void }) => e.stopPropagation?.();

  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
      <View ref={(v) => { box.current = v as unknown as HTMLDivElement | null; }} style={{ flex: 1 }} />
      {map
        ? pins.map((p) =>
            createPortal(
              <Pressable onPress={(e) => { stop(e); onPin(p.id); }} accessibilityRole="button" accessibilityLabel={`${p.item.title}, ${p.entries.length} check-ins`} style={{ zIndex: selectedPin === p.id ? 3 : 1 }}>
                <PinMarker pin={p} selected={selectedPin === p.id} />
              </Pressable>,
              el(`pin-${p.id}`),
              `pin-${p.id}`,
            ),
          )
        : null}
      {map
        ? live.map((l) =>
            createPortal(
              <Pressable onPress={(e) => { stop(e); onPerson(l.profile.id); }} accessibilityRole="button" accessibilityLabel={`${l.profile.displayName} is here`}>
                <PersonMarker person={l} selected={selectedPerson === l.profile.id} />
              </Pressable>,
              el(`live-${l.profile.id}`),
              `live-${l.profile.id}`,
            ),
          )
        : null}
      {map && me && profile ? createPortal(<PersonMarker person={{ profile, updatedAt: new Date().toISOString() }} you />, el('me'), 'me') : null}
    </View>
  );
}
