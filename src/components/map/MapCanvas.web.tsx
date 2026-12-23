import 'maplibre-gl/dist/maplibre-gl.css';
import type { GeoJSONSource, Map as GlMap, Marker as GlMarker } from 'maplibre-gl';
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { createPortal } from 'react-dom';
import { Pressable, View } from 'react-native';
import { BunchMarker, bunchSays } from './Markers';
import type { MapCanvasProps, MapCanvasRef, MapMode } from './types';
import { arcLines, EARTH_UNDER, pitchFor } from '@/lib/globe';
import { holdsPeople } from '@/lib/map';
import { ARC_GLOW, ARC_LINE, FIRST_LABEL, HEAT_PAINT, mapStyle, warmData } from '@/lib/mapStyle';

/** Under this zoom the web map is a globe with edges you see. */
const EARTH_BELOW = 4.2;
const HEAT = 'vibecheck-warm';
const ARCS = 'vibecheck-arcs';
/** On the globe the planet sits in the part of the box the sheet and the buttons leave free. */
const EARTH_PAD = { top: 60, bottom: 160, left: 0, right: 0 };
const NO_PAD = { top: 0, bottom: 0, left: 0, right: 0 };
const SPIN = 75;

/** Tiny stars behind the globe, drawn by the browser. */
const SPACE = [
  '1.2px 12% 18%', '1px 31% 64%', '1.6px 47% 9%', '1px 58% 82%', '1.3px 73% 33%', '1px 88% 71%', '1.1px 93% 12%', '1.4px 6% 86%', '1px 22% 41%', '1.2px 66% 57%',
].map((s) => {
  const [r, x, y] = s.split(' ');
  return `radial-gradient(${r} ${r} at ${x} ${y}, #dfe8ff 50%, transparent 51%)`;
}).join(',');

const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
/** The zoom that shows the whole planet in this box. */
const homeZoom = (w: number, h: number) => Math.max(0.6, Math.log2((Math.min(w, Math.max(240, h - 230)) * 0.36 * 2 * Math.PI) / 512));

/**
 * The website's map: MapLibre with VibeCheck's own style on a real globe. Zoomed out it is the planet
 * in space, zoomed in it leans back and the buildings stand up. Each marker is a plain element on the
 * map. React draws the app's own stickers and faces into it through a portal.
 */
export function MapCanvas({ ref, bunches, look, start, selected, warm, arcs, names, topPad, onBunch, onBackground, onSettle, onMode, onTrouble }: MapCanvasProps & { ref?: Ref<MapCanvasRef> }) {
  const box = useRef<HTMLDivElement | null>(null);
  const [lib, setLib] = useState<typeof import('maplibre-gl') | null>(null);
  const [map, setMap] = useState<GlMap | null>(null);
  // One element per marker, made once and reused, so a portal never loses its target.
  const [els] = useState(() => new Map<string, HTMLDivElement>());
  const markers = useRef(new Map<string, GlMarker>());
  const mode = useRef<MapMode | null>(null);
  /** You leaned the map yourself, so it stops leaning for you until you zoom back out. */
  const leaned = useRef(false);
  const now = useRef({ onBackground, onSettle, onMode, onTrouble, warm, arcs });
  useEffect(() => {
    now.current = { onBackground, onSettle, onMode, onTrouble, warm, arcs };
  });
  const el = (key: string) => {
    let e = els.get(key);
    if (!e) {
      e = document.createElement('div');
      els.set(key, e);
    }
    return e;
  };

  // The map code is big, so it loads only when you open the map.
  useEffect(() => {
    let dead = false;
    import('maplibre-gl')
      .then((m) => {
        if (!dead) setLib(((m as { default?: unknown }).default ?? m) as typeof import('maplibre-gl'));
      })
      .catch(() => now.current.onTrouble());
    return () => {
      dead = true;
    };
  }, []);

  // Start the map once. The first view comes from `start`, later moves from the ref.
  useEffect(() => {
    const node = box.current;
    if (!lib || !node) return;
    const earth = start.zoom < EARTH_UNDER;
    const spin = earth && !calm();
    const zoom = earth ? homeZoom(node.clientWidth, node.clientHeight) : start.zoom;
    let m: GlMap;
    try {
      m = new lib.Map({
        container: node,
        style: mapStyle(look.streets, { globe: true }) as never,
        center: [start.lon - (spin ? SPIN : 0), start.lat],
        zoom,
        pitch: pitchFor(zoom),
        maxPitch: 70,
        minZoom: 0.5,
        maxZoom: 18,
        attributionControl: false,
      });
    } catch {
      // This browser has no 3D drawing.
      now.current.onTrouble();
      return;
    }
    m.addControl(new lib.AttributionControl({ compact: true }), 'top-left');
    const light = () => {
      if (m.getSource(HEAT)) return;
      m.addSource(HEAT, { type: 'geojson', data: warmData(now.current.warm) });
      m.addLayer({ id: HEAT, type: 'heatmap', source: HEAT, paint: HEAT_PAINT as never }, FIRST_LABEL);
      m.addSource(ARCS, { type: 'geojson', data: arcLines(now.current.arcs) });
      m.addLayer({ id: `${ARCS}-glow`, type: 'line', source: ARCS, maxzoom: 8, layout: { 'line-cap': 'round' }, paint: ARC_GLOW as never });
      m.addLayer({ id: ARCS, type: 'line', source: ARCS, maxzoom: 8, layout: { 'line-cap': 'round' }, paint: ARC_LINE as never });
    };
    const tell = () => {
      const next: MapMode = m.getZoom() < EARTH_BELOW ? 'earth' : 'streets';
      if (next === mode.current) return;
      mode.current = next;
      now.current.onMode(next);
    };
    // The planet sits clear of the sheet. This changes only once the map is at rest, so it never cuts a move short.
    let padded: MapMode | null = null;
    const pad = (animate: boolean) => {
      if (padded === mode.current || !mode.current) return;
      padded = mode.current;
      const padding = padded === 'earth' ? EARTH_PAD : NO_PAD;
      if (animate) m.easeTo({ padding, duration: 500 });
      else m.setPadding(padding);
    };
    tell();
    pad(false);
    m.on('style.load', light);
    if (spin) m.once('style.load', () => m.easeTo({ center: [start.lon, start.lat], duration: 1900, easing: (t) => 1 - (1 - t) ** 3 }));
    m.on('zoom', tell);
    m.on('click', () => now.current.onBackground());
    m.on('pitchstart', (e) => {
      if (e.originalEvent) leaned.current = true;
    });
    m.on('moveend', (e) => {
      const c = m.getCenter();
      const z = m.getZoom();
      if (z < 12) leaned.current = false;
      const want = pitchFor(z);
      if (e.originalEvent && !leaned.current && Math.abs(m.getPitch() - want) > 14) m.easeTo({ pitch: want, duration: 600 });
      now.current.onSettle({ lat: c.lat, lon: c.wrap().lng, zoom: z });
      pad(true);
    });
    // The tile list never came: no internet or a blocked host. Single missing tiles are fine.
    let got = false;
    m.on('data', (e) => {
      if ((e as { sourceId?: string; sourceDataType?: string }).sourceId === 'vibecheck' && (e as { sourceDataType?: string }).sourceDataType === 'metadata') got = true;
    });
    m.on('error', () => {
      if (!got) now.current.onTrouble();
    });
    setMap(m);
    const owned = markers.current;
    return () => {
      owned.forEach((mk) => mk.remove());
      owned.clear();
      m.remove();
      mode.current = null;
      setMap(null);
    };
    // The map is made once. Theme changes go through setStyle below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lib]);

  const worn = useRef(look);
  useEffect(() => {
    if (!map || worn.current === look) return;
    worn.current = look;
    map.setStyle(mapStyle(look.streets, { globe: true }) as never, { diff: false });
  }, [map, look]);
  useEffect(() => {
    (map?.getSource(HEAT) as GeoJSONSource | undefined)?.setData(warmData(warm));
  }, [map, warm]);
  useEffect(() => {
    (map?.getSource(ARCS) as GeoJSONSource | undefined)?.setData(arcLines(arcs));
  }, [map, arcs]);

  // Keep the markers on the map in step with the data.
  const spots = bunches.map((b) => ({ key: b.id, lat: b.lat, lon: b.lon, z: selected === b.id ? '3' : holdsPeople(b) ? '2' : '1' }));
  const sig = spots.map((s) => `${s.key}@${s.lat},${s.lon},${s.z}`).join('|');
  useEffect(() => {
    if (!map || !lib) return;
    const want = new Set(spots.map((s) => s.key));
    markers.current.forEach((mk, key) => {
      if (want.has(key)) return;
      mk.remove();
      markers.current.delete(key);
    });
    for (const s of spots) {
      const at: [number, number] = [s.lon, s.lat];
      const have = markers.current.get(s.key);
      // Markers on the far side of the globe hide.
      if (have) have.setLngLat(at);
      else markers.current.set(s.key, new lib.Marker({ element: el(s.key), anchor: 'center', opacityWhenCovered: '0' }).setLngLat(at).addTo(map));
      el(s.key).style.zIndex = s.z;
    }
    // `sig` covers every key and position in `spots`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, lib, sig]);

  useImperativeHandle(ref, () => ({
    flyTo: (r) => {
      leaned.current = false;
      map?.flyTo({ center: [r.lon, r.lat], zoom: r.zoom, pitch: pitchFor(r.zoom), duration: 1600 });
    },
    fit: (b, want) => {
      if (!map) return;
      // The map adds the padding it already has to this one, and gives up when nothing is left.
      const has = map.getPadding();
      const padding = { top: Math.max(0, want.top - (has.top ?? 0)), bottom: Math.max(0, want.bottom - (has.bottom ?? 0)), left: want.left, right: want.right };
      map.fitBounds([[b[0], b[1]], [b[2], b[3]]], { padding, duration: 1300, pitch: 0, maxZoom: 15 });
    },
    earth: () => {
      if (map) map.flyTo({ center: map.getCenter(), zoom: homeZoom(map.getContainer().clientWidth, map.getContainer().clientHeight), pitch: 0, bearing: 0, duration: 1800 });
    },
  }));

  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}>
      <style>{`.vc-map .maplibregl-ctrl-top-left{top:${topPad - 10}px;left:4px;z-index:1}`}</style>
      <div ref={box} className="vc-map" style={{ flex: 1, backgroundColor: '#04050c', backgroundImage: SPACE, backgroundSize: '300px 300px' }} />
      {map
        ? bunches.map((b, i) =>
            createPortal(
              <Pressable onPress={(e) => { (e as { stopPropagation?: () => void }).stopPropagation?.(); onBunch(b); }} accessibilityRole="button" accessibilityLabel={bunchSays(b)}>
                <BunchMarker b={b} selected={selected === b.id} named={names} index={i} />
              </Pressable>,
              el(b.id),
              b.id,
            ),
          )
        : null}
    </View>
  );
}
