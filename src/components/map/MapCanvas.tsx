import { Camera, GeoJSONSource, Layer, Map, Marker, type CameraRef, type ViewStateChangeEvent } from '@maplibre/maplibre-react-native';
import { useEffect, useImperativeHandle, useMemo, useRef, useState, type Ref } from 'react';
import { StyleSheet, View, type NativeSyntheticEvent } from 'react-native';
import { Easing, useReducedMotion, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { Globe } from './Globe';
import { BunchMarker, bunchSays } from './Markers';
import type { MapCanvasProps, MapCanvasRef, MapMode } from './types';
import { arcLines, DIVE_AT, EARTH_UNDER, fitGlobe, FLAT_MIN, flatZoomFor, GLOBE_MIN, globeZoomFor, homeZoom, LAT_MAX, lngDelta, pitchFor, RISE_AT, wantsGlobe, wrapLng } from '@/lib/globe';
import type { LatLon, Region } from '@/lib/map';
import { ARC_GLOW, ARC_LINE, FIRST_LABEL, HEAT_PAINT, mapStyle, warmData } from '@/lib/mapStyle';

/** The planet sits this far above the middle, clear of the sheet at the bottom. */
const LIFT = 50;
/** The sheet and the top buttons take about this much, so the planet is sized for what is left. */
const COVERED = 230;
/** How far the planet turns as the map opens, in degrees. */
const SPIN = 75;
const OUT = Easing.out(Easing.cubic);
const tilt = (lat: number) => Math.max(-LAT_MAX, Math.min(LAT_MAX, lat));

/**
 * The phone's map, in two parts that hand over to each other. Far out it is the Earth as a ball in
 * space (`Globe`). Pinch in and the street map takes over: VibeCheck's own style, the camera leaning
 * back so the buildings stand up. Pinch the streets all the way out and the planet comes back.
 * Both carry the same stickers and faces. The website has MapCanvas.web.tsx.
 */
export function MapCanvas({ ref, bunches, look, start, selected, warm, arcs, names, topPad, onBunch, onBackground, onSettle, onMode, onTrouble }: MapCanvasProps & { ref?: Ref<MapCanvasRef> }) {
  const cam = useRef<CameraRef>(null);
  const reduce = useReducedMotion();
  const [first] = useState(start);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const box = useRef(size);

  const onEarth = first.zoom < EARTH_UNDER;
  const [mode, setModeState] = useState<MapMode>(onEarth ? 'earth' : 'streets');
  const modeNow = useRef<MapMode>(mode);
  const lat = useSharedValue(tilt(first.lat));
  const lng = useSharedValue(first.lon);
  const zoom = useSharedValue(onEarth ? Math.max(GLOBE_MIN, first.zoom) : DIVE_AT);
  const show = useSharedValue(onEarth ? 1 : 0);
  /** Where the street camera last came to rest. */
  const flat = useRef({ lat: first.lat, lon: first.lon, zoom: Math.max(FLAT_MIN + 0.4, first.zoom), pitch: onEarth ? 0 : pitchFor(first.zoom) });
  /** You leaned the map yourself, so it stops leaning for you until you zoom back out. */
  const leaned = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);

  const setMode = (m: MapMode) => {
    if (modeNow.current === m) return;
    modeNow.current = m;
    setModeState(m);
    onMode(m);
  };
  const later = (fn: () => void, ms: number) => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(fn, ms);
  };
  const roomH = () => Math.max(200, box.current.h - COVERED);
  const home = () => homeZoom(box.current.w, roomH());

  /** Turn the planet to look at a spot, the short way round. */
  const turn = (to: Region, ms: number, delay = 0) => {
    lat.set(withDelay(delay, withTiming(tilt(to.lat), { duration: ms, easing: OUT })));
    lng.set(withDelay(delay, withTiming(lng.get() + lngDelta(lng.get(), to.lon), { duration: ms, easing: OUT })));
    zoom.set(withDelay(delay, withTiming(to.zoom, { duration: ms, easing: OUT })));
    onSettle({ lat: tilt(to.lat), lon: to.lon, zoom: Math.min(FLAT_MIN, flatZoomFor(to.zoom, to.lat)) });
  };

  /** Streets to planet. The street camera pulls up first when it is deep in a city, then the planet fades in and falls away. */
  const rise = (to?: Region) => {
    const from = flat.current;
    const deep = from.zoom > FLAT_MIN + 1.5;
    if (deep) cam.current?.easeTo({ center: [from.lon, from.lat], zoom: FLAT_MIN + 0.2, pitch: 0, bearing: 0, duration: 650 });
    const wait = deep ? 520 : 0;
    lat.set(tilt(from.lat));
    lng.set(from.lon);
    zoom.set(Math.min(DIVE_AT + 0.4, globeZoomFor(deep ? FLAT_MIN + 0.2 : from.zoom, from.lat)));
    setMode('earth');
    show.set(withDelay(wait, withTiming(1, { duration: 320 })));
    turn(to ?? { lat: from.lat, lon: from.lon, zoom: home() }, 1100, wait + 120);
  };

  /** Planet to streets: the street camera goes where the planet is looking, the planet fades, and the camera flies on down. */
  const dive = (target?: Region) => {
    const c = { lat: lat.get(), lon: wrapLng(lng.get()) };
    const fz = Math.max(RISE_AT + 0.2, flatZoomFor(zoom.get(), c.lat));
    cam.current?.jumpTo({ center: [c.lon, c.lat], zoom: fz, pitch: 0, bearing: 0 });
    flat.current = { ...c, zoom: fz, pitch: 0 };
    leaned.current = false;
    setMode('streets');
    show.set(withDelay(60, withTiming(0, { duration: 380 })));
    const goal = target ?? { ...c, zoom: fz + 1.4 };
    later(() => cam.current?.flyTo({ center: [goal.lon, goal.lat], zoom: goal.zoom, pitch: pitchFor(goal.zoom), duration: target ? 1900 : 900 }), 90);
  };

  // The planet's gesture is built once, so it gets callbacks that never change and read the newest ones.
  const now = useRef({ dive, onSettle, onBackground });
  useEffect(() => {
    now.current = { dive, onSettle, onBackground };
  });
  const [hands] = useState(() => ({
    rest: (c: LatLon) => now.current.onSettle({ ...c, zoom: Math.min(FLAT_MIN, flatZoomFor(zoom.get(), c.lat)) }),
    dive: () => now.current.dive(),
    tap: () => now.current.onBackground(),
  }));

  useImperativeHandle(ref, () => ({
    flyTo: (r) => {
      if (modeNow.current === 'earth') {
        turn({ ...r, zoom: Math.max(zoom.get(), DIVE_AT - 0.5) }, 700);
        later(() => dive(r), 730);
        return;
      }
      leaned.current = false;
      cam.current?.flyTo({ center: [r.lon, r.lat], zoom: r.zoom, pitch: pitchFor(r.zoom), duration: 1100 });
    },
    fit: (b, padding) => {
      if (wantsGlobe(b)) {
        const view = fitGlobe([{ lat: b[1], lon: b[0] }, { lat: b[3], lon: b[2] }, { lat: b[1], lon: b[2] }, { lat: b[3], lon: b[0] }], box.current.w, roomH());
        if (!view) return;
        if (modeNow.current === 'earth') turn(view, 900);
        else rise(view);
        return;
      }
      if (modeNow.current === 'earth') {
        const mid = { lat: (b[1] + b[3]) / 2, lon: (b[0] + b[2]) / 2 };
        turn({ ...mid, zoom: Math.max(zoom.get(), DIVE_AT - 0.5) }, 600);
        later(() => {
          cam.current?.jumpTo({ center: [mid.lon, mid.lat], zoom: RISE_AT + 0.3, pitch: 0, bearing: 0 });
          setMode('streets');
          show.set(withTiming(0, { duration: 380 }));
          later(() => cam.current?.fitBounds(b, { padding, duration: 1100, easing: 'fly' }), 90);
        }, 630);
        return;
      }
      cam.current?.fitBounds(b, { padding, duration: 1100, easing: 'fly' });
    },
    earth: () => {
      if (modeNow.current === 'earth') turn({ lat: lat.get(), lon: wrapLng(lng.get()), zoom: home() }, 700);
      else rise();
    },
  }));

  const did = (e: NativeSyntheticEvent<ViewStateChangeEvent>) => {
    // The street camera also moves while the planet is in front. Those moves are the handover, not you.
    if (modeNow.current !== 'streets') return;
    const { center: [lon, la], zoom: z, pitch, userInteraction: byUser } = e.nativeEvent;
    if (byUser && Math.abs(pitch - flat.current.pitch) > 3) leaned.current = true;
    if (z < 12) leaned.current = false;
    flat.current = { lat: la, lon, zoom: z, pitch };
    if (byUser && z <= RISE_AT) {
      rise();
      return;
    }
    // Zooming in among buildings leans the map back so they stand up. Zooming out lays it flat again.
    const want = pitchFor(z);
    if (byUser && !leaned.current && Math.abs(pitch - want) > 14) {
      flat.current.pitch = want;
      cam.current?.easeTo({ center: [lon, la], pitch: want, duration: 600 });
    }
    onSettle({ lat: la, lon, zoom: z });
  };

  const style = useMemo(() => mapStyle(look.streets), [look]);
  const heat = useMemo(() => warmData(warm), [warm]);
  const lines = useMemo(() => arcLines(arcs), [arcs]);

  return (
    <View
      style={StyleSheet.absoluteFill}
      onLayout={(e) => {
        const next = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height };
        const opening = !box.current.w;
        box.current = next;
        setSize(next);
        if (!opening || modeNow.current !== 'earth') return;
        // The first time the box has a size, the planet is fitted to it and swings round to your side.
        zoom.set(home());
        if (reduce) return;
        lng.set(first.lon - SPIN);
        lng.set(withDelay(150, withTiming(first.lon, { duration: 1700, easing: OUT })));
      }}
    >
      <Map
        style={StyleSheet.absoluteFill}
        mapStyle={style}
        onDidFailLoadingMap={onTrouble}
        onPress={onBackground}
        onRegionDidChange={did}
        touchPitch
        compass={false}
        logo={false}
        attribution
        attributionPosition={{ top: topPad, left: 14 }}
      >
        <Camera ref={cam} initialViewState={{ center: [first.lon, first.lat], zoom: Math.max(FLAT_MIN + 0.4, first.zoom), pitch: onEarth ? 0 : pitchFor(first.zoom) }} minZoom={FLAT_MIN} maxZoom={18} />
        <GeoJSONSource id="vibecheck-warm" data={heat}>
          <Layer id="vibecheck-warm-glow" type="heatmap" beforeId={FIRST_LABEL} paint={HEAT_PAINT as never} />
        </GeoJSONSource>
        <GeoJSONSource id="vibecheck-arcs" data={lines}>
          <Layer id="vibecheck-arcs-glow" type="line" maxzoom={8} paint={ARC_GLOW as never} />
          <Layer id="vibecheck-arcs-line" type="line" maxzoom={8} paint={ARC_LINE as never} />
        </GeoJSONSource>
        {bunches.map((b, i) => (
          <Marker key={`${b.id}-${b.spots.length}-${b.spots[0].pin?.top}-${b.spots[0].pin?.entries.length}`} id={b.id} lngLat={[b.lon, b.lat]} anchor="center" selected={selected === b.id} onPress={() => onBunch(b)}>
            <View accessible accessibilityRole="button" accessibilityLabel={bunchSays(b)}>
              <BunchMarker b={b} selected={selected === b.id} named={names} index={i} />
            </View>
          </Marker>
        ))}
      </Map>
      <Globe
        lat={lat} lng={lng} zoom={zoom} show={show} active={mode === 'earth'} width={size.w} height={size.h} lift={LIFT} look={look.globe}
        bunches={bunches} selected={selected} warm={warm} arcs={arcs}
        onBunch={onBunch} onBackground={hands.tap} onRest={hands.rest} onDive={hands.dive}
      />
    </View>
  );
}
