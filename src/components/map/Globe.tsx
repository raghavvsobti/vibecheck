import { BlurMask, Canvas, Fill, FilterMode, ImageShader, MipmapMode, Path, Shader, Skia, useImage, usePathValue } from '@shopify/react-native-skia';
import { useEffect, useMemo, type ReactNode } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, useAnimatedStyle, useDerivedValue, useReducedMotion, useSharedValue, withDecay, withDelay, withRepeat, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { BunchMarker, bunchSays } from './Markers';
import type { Warm } from './types';
import { arcAt, DIVE_AT, GLOBE_MIN, GLOBE_SKSL, heatUniform, LAT_MAX, project, projectAt, radiusFor, rgb, wrapLng, type Arc, type GlobeLook } from '@/lib/globe';
import { holdsPeople, type Bunch, type LatLon } from '@/lib/map';
import { ink } from '@/theme';

/** The most markers the planet carries. Past this it is all stickers and no planet. */
const RIDERS_MAX = 40;
/** How many short lines make one arc. */
const STEPS = 28;
const DEG = 180 / Math.PI;
/** Every marker sits in the middle of a box this big. */
const BOX = 180;

/** One marker riding on the planet. It shrinks toward the rim and leaves once it is round the back. */
function Rider({ at, lat, lng, zoom, cx, cy, z, children }: { at: LatLon; lat: SharedValue<number>; lng: SharedValue<number>; zoom: SharedValue<number>; cx: number; cy: number; z: number; children: ReactNode }) {
  const st = useAnimatedStyle(() => {
    const r = radiusFor(zoom.value);
    const p = project(at.lat, at.lon, lat.value, lng.value, r);
    const size = 0.6 + 0.4 * Math.min(1, r / 460);
    // Round the back: parked far off screen, so you cannot tap it through the planet.
    if (p.depth < 0.06) return { opacity: 0, transform: [{ translateX: -9999 }, { translateY: 0 }, { scale: size }] };
    const fade = Math.min(1, (p.depth - 0.06) / 0.2);
    return { opacity: fade, transform: [{ translateX: cx + p.x - BOX / 2 }, { translateY: cy + p.y - BOX / 2 }, { scale: size * (0.8 + 0.2 * fade) }] };
  });
  return (
    <Animated.View pointerEvents="box-none" style={[{ position: 'absolute', left: 0, top: 0, width: BOX, height: BOX, zIndex: z, alignItems: 'center', justifyContent: 'center' }, st]}>
      {children}
    </Animated.View>
  );
}

type Props = {
  lat: SharedValue<number>; lng: SharedValue<number>; zoom: SharedValue<number>; show: SharedValue<number>;
  active: boolean; width: number; height: number; lift: number; look: GlobeLook;
  bunches: Bunch[]; selected?: string; warm: Warm[]; arcs: Arc[];
  onBunch: (b: Bunch) => void; onBackground: () => void;
  onRest: (at: LatLon) => void; onDive: () => void;
};

/**
 * The Earth, drawn as a real ball on phones: a shader paints land, sea, air and stars for every pixel,
 * and it glows where your friends loved a place. One finger turns it and it keeps spinning a little,
 * two fingers pull it closer. Close enough and the street map takes over.
 * The website has a globe of its own (MapCanvas.web.tsx).
 */
export function Globe({ lat, lng, zoom, show, active, width, height, lift, look, bunches, selected, warm, arcs, onBunch, onBackground, onRest, onDive }: Props) {
  const effect = useMemo(() => Skia.RuntimeEffect.Make(GLOBE_SKSL), []);
  const earth = useImage(require('../../../assets/map/earth.webp'));
  const cx = width / 2;
  const cy = height / 2 - lift;
  const heat = useMemo(() => heatUniform(warm), [warm]);
  const tex = earth ? [earth.width(), earth.height()] : [1, 1];
  const paint = useMemo(() => ({ uOcean: rgb(look.ocean), uShelf: rgb(look.shelf), uLand: rgb(look.land), uLandLit: rgb(look.landLit), uBorder: rgb(look.border), uGlow: rgb(look.glow) }), [look]);

  const uniforms = useDerivedValue(() => ({
    uCenter: [cx, cy],
    uR: radiusFor(zoom.value),
    uLook: [lat.value / DEG, lng.value / DEG],
    uTex: tex,
    ...paint,
    uHeat: heat.list,
    uHeatN: heat.n,
  }));

  // The lines fly out once, then a few sparks run along them. After that nothing moves, so nothing is drawn again.
  const reduce = useReducedMotion();
  const grow = useSharedValue(0);
  const spark = useSharedValue(1);
  useEffect(() => {
    if (!active || !arcs.length) return;
    if (reduce) {
      grow.set(1);
      return;
    }
    grow.set(0);
    spark.set(0);
    grow.set(withDelay(500, withTiming(1, { duration: 1100 })));
    spark.set(withDelay(1400, withRepeat(withTiming(1, { duration: 2200 }), 4, false)));
  }, [active, arcs, reduce, grow, spark]);
  const threads = usePathValue((path) => {
    'worklet';
    const r = radiusFor(zoom.value);
    for (const arc of arcs) {
      let down = false;
      for (let i = 0; i <= STEPS; i++) {
        const at = projectAt(arcAt(arc, (i / STEPS) * grow.value), lat.value, lng.value, r);
        if (!at.seen) {
          down = false;
          continue;
        }
        if (down) path.lineTo(cx + at.x, cy + at.y);
        else path.moveTo(cx + at.x, cy + at.y);
        down = true;
      }
    }
  });
  const sparks = usePathValue((path) => {
    'worklet';
    if (spark.value <= 0 || spark.value >= 1) return;
    const r = radiusFor(zoom.value);
    for (const arc of arcs) {
      for (let i = 0; i < 6; i++) {
        const t = spark.value - i * 0.022;
        if (t <= 0) continue;
        const at = projectAt(arcAt(arc, t), lat.value, lng.value, r);
        if (at.seen) path.addCircle(cx + at.x, cy + at.y, 3.4 - i * 0.5);
      }
    }
  });

  const from = useSharedValue({ lat: 0, lng: 0, zoom: 0 });

  // Built once. The three callbacks come from the map and never change.
  const gesture = useMemo(() => {
    const rest = () => {
      'worklet';
      scheduleOnRN(onRest, { lat: lat.value, lon: wrapLng(lng.value) });
    };
    const grab = () => {
      'worklet';
      cancelAnimation(lat);
      cancelAnimation(lng);
      cancelAnimation(zoom);
      from.set({ lat: lat.value, lng: lng.value, zoom: zoom.value });
    };
    const pan = Gesture.Pan()
      .maxPointers(1)
      .minDistance(4)
      .onStart(grab)
      .onUpdate((e) => {
        const k = DEG / radiusFor(zoom.value);
        const la = Math.max(-LAT_MAX, Math.min(LAT_MAX, from.value.lat + e.translationY * k));
        lat.set(la);
        lng.set(from.value.lng - (e.translationX * k) / Math.max(0.3, Math.cos(la / DEG)));
      })
      .onEnd((e) => {
        const k = DEG / radiusFor(zoom.value);
        const across = Math.max(0.3, Math.cos(lat.value / DEG));
        lat.set(withDecay({ velocity: e.velocityY * k, deceleration: 0.996, clamp: [-LAT_MAX, LAT_MAX] }));
        lng.set(withDecay({ velocity: (-e.velocityX * k) / across, deceleration: 0.996 }, (done) => {
          if (done) rest();
        }));
      });
    const pinch = Gesture.Pinch()
      .onStart(grab)
      .onUpdate((e) => {
        zoom.set(Math.max(GLOBE_MIN - 0.35, Math.min(DIVE_AT + 0.6, from.value.zoom + Math.log2(Math.max(0.01, e.scale)))));
      })
      .onEnd(() => {
        if (zoom.value >= DIVE_AT) scheduleOnRN(onDive);
        else {
          if (zoom.value < GLOBE_MIN) zoom.set(withSpring(GLOBE_MIN, { damping: 16, stiffness: 180 }));
          rest();
        }
      });
    const twice = Gesture.Tap()
      .numberOfTaps(2)
      .maxDuration(260)
      .maxDelay(220)
      .onEnd((_e, ok) => {
        if (!ok) return;
        if (zoom.value + 1 >= DIVE_AT) scheduleOnRN(onDive);
        else zoom.set(withTiming(zoom.value + 1, { duration: 320 }, (done) => {
          if (done) rest();
        }));
      });
    const once = Gesture.Tap().maxDuration(260).onEnd((_e, ok) => {
      if (ok) scheduleOnRN(onBackground);
    });
    return Gesture.Simultaneous(pan, pinch, Gesture.Exclusive(twice, once));
  }, [onRest, onDive, onBackground, lat, lng, zoom, from]);

  const fade = useAnimatedStyle(() => ({ opacity: show.value }));
  if (!width || !height) return null;
  return (
    <GestureDetector gesture={gesture}>
      <Animated.View pointerEvents={active ? 'auto' : 'none'} accessibilityElementsHidden={!active} importantForAccessibility={active ? 'auto' : 'no-hide-descendants'} style={[StyleSheet.absoluteFill, { backgroundColor: '#04050c', overflow: 'hidden' }, fade]}>
        {effect && earth ? (
          <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
            <Fill>
              <Shader source={effect} uniforms={uniforms}>
                <ImageShader image={earth} tx="repeat" ty="clamp" fit="none" sampling={{ filter: FilterMode.Linear, mipmap: MipmapMode.None }} />
              </Shader>
            </Fill>
            <Path path={threads} style="stroke" strokeWidth={6} strokeCap="round" strokeJoin="round" color={ink.magenta} opacity={0.55}><BlurMask blur={5} style="normal" /></Path>
            <Path path={threads} style="stroke" strokeWidth={1.6} strokeCap="round" strokeJoin="round" color="#FFE3A0" />
            <Path path={sparks} color={ink.mango}><BlurMask blur={4} style="solid" /></Path>
          </Canvas>
        ) : null}
        {/* While the streets are in front these would only cost memory. */}
        {active ? bunches.slice(0, RIDERS_MAX).map((b, i) => (
          <Rider key={b.id} at={b} lat={lat} lng={lng} zoom={zoom} cx={cx} cy={cy} z={selected === b.id ? 3 : holdsPeople(b) ? 2 : 1}>
            <Pressable onPress={() => onBunch(b)} accessibilityRole="button" accessibilityLabel={bunchSays(b)}>
              <BunchMarker b={b} selected={selected === b.id} named={false} index={i} />
            </Pressable>
          </Rider>
        )) : null}
      </Animated.View>
    </GestureDetector>
  );
}
