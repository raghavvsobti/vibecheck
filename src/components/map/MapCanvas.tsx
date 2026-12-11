import { Camera, Map, Marker, type CameraRef } from '@maplibre/maplibre-react-native';
import { useImperativeHandle, useRef, useState, type Ref } from 'react';
import { StyleSheet } from 'react-native';
import { PersonMarker, PinMarker } from './Markers';
import type { MapCanvasProps, MapCanvasRef } from './types';
import { useAuth } from '@/state/auth';

// Free vector maps from OpenFreeMap. No key and no account.
const STYLE = { dark: 'https://tiles.openfreemap.org/styles/dark', light: 'https://tiles.openfreemap.org/styles/liberty' };

/** The real map on phones. The web build uses MapCanvas.web.tsx. */
export function MapCanvas({ ref, pins, live, me, dark, start, selectedPin, selectedPerson, onPin, onPerson, onBackground, bottomPad }: MapCanvasProps & { ref?: Ref<MapCanvasRef> }) {
  const camera = useRef<CameraRef>(null);
  const { profile } = useAuth();
  // If the dark style fails to load, fall back to the light one so there is always a map.
  const [failed, setFailed] = useState(false);
  useImperativeHandle(ref, () => ({
    flyTo: (r) => camera.current?.flyTo({ center: [r.lon, r.lat], zoom: r.zoom, duration: 900, padding: { bottom: bottomPad } }),
  }));

  return (
    <Map
      style={StyleSheet.absoluteFill}
      mapStyle={dark && !failed ? STYLE.dark : STYLE.light}
      onDidFailLoadingMap={() => setFailed(true)}
      onPress={onBackground}
      touchPitch={false}
      compass={false}
      logo={false}
      attribution
      attributionPosition={{ bottom: 8, left: 8 }}
    >
      <Camera ref={camera} initialViewState={{ center: [start.lon, start.lat], zoom: start.zoom }} minZoom={1} maxZoom={17} />
      {pins.map((p) => (
        <Marker key={`${p.id}-${p.top}-${p.entries.length}`} id={`pin-${p.id}`} lngLat={[p.lon, p.lat]} onPress={() => onPin(p.id)}>
          <PinMarker pin={p} selected={selectedPin === p.id} />
        </Marker>
      ))}
      {live.map((l) => (
        <Marker key={l.profile.id} id={`live-${l.profile.id}`} lngLat={[l.lon, l.lat]} onPress={() => onPerson(l.profile.id)}>
          <PersonMarker person={l} selected={selectedPerson === l.profile.id} />
        </Marker>
      ))}
      {me && profile ? (
        <Marker id="me" lngLat={[me.lon, me.lat]}>
          <PersonMarker person={{ profile, updatedAt: new Date().toISOString() }} you />
        </Marker>
      ) : null}
    </Map>
  );
}
