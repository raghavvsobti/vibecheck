import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Keyboard, ScrollView, TextInput, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PersonCard, PinCard, SpotRow, SpotTile } from '@/components/map/Cards';
import { MapCanvas } from '@/components/map/MapCanvas';
import type { MapCanvasRef, MapMode } from '@/components/map/types';
import { Text } from '@/components/Text';
import { PressScale } from '@/components/ui';
import { useLists, useLiveFriends, useMapPins, useMediaSearch } from '@/hooks/data';
import { ARC_MIN_M, arcBetween, ARCS_MAX, fitGlobe, pitchFor } from '@/lib/globe';
import { aimAbove, awayLabel, barePin, boundsOf, bunches, bunchLabel, buildPins, closeUp, countLabel, findSpots, homeSpot, inView, mapFilters, meSpot, metres, personSpot, pinSpot, warmth, zoomStep, type Bunch, type MapFilter, type MapSpot, type Pin, type Region } from '@/lib/map';
import { mapLook } from '@/lib/mapStyle';
import type { Category } from '@/lib/types';
import { useAuth } from '@/state/auth';
import { currentSpot, useShareLocation, type Spot } from '@/state/location';
import { display, ink, useTheme } from '@/theme';

/** Where you left the map. It lives only while the app is open. */
let left: Region | null = null;

/** The whole planet, before anything is on it. */
const WORLD: Region = { lat: 22, lon: 60, zoom: 1.2 };
/** How far above the middle a picked spot sits, so the card under it does not cover it. */
const CARD_LIFT = 120;
const PERSON_ZOOM = 14.5;
/** From here in, single places wear their names. */
const NAMES_FROM = 12;
const stamp = () => Date.now();
const SEARCHED: Category[] = ['place', 'country', 'food', 'experience'];

/**
 * Your friends' world. It opens on the planet: verdict stickers, faces of friends who share where they are,
 * a glow where people loved a place, and lines of light to it. Zoom in and it is a 3D city.
 */
export default function MapScreen() {
  const { colors, isDark } = useTheme();
  const { profile } = useAuth();
  const insets = useSafeAreaInsets();
  const rows = useMapPins();
  const liveQ = useLiveFriends();
  const list = useLists('visit');
  const [sharing, setSharing] = useShareLocation();
  const [filter, setFilter] = useState<MapFilter>('all');
  /** The picked place or person, like `pin-12`, or a whole bunch. */
  const [sel, setSel] = useState<string | null>(null);
  const [crowd, setCrowd] = useState<Bunch | null>(null);
  /** A place you searched for that nobody has rated. */
  const [found, setFound] = useState<Pin | null>(null);
  const [searching, setSearching] = useState(false);
  const [text, setText] = useState('');
  const [me, setMe] = useState<Spot | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<Region>(left ?? WORLD);
  const [mode, setMode] = useState<MapMode>('earth');
  const map = useRef<MapCanvasRef>(null);
  const lastTap = useRef(0);

  const cats = mapFilters.find((f) => f.key === filter)!.cats;
  const pins = useMemo(() => buildPins(rows.data ?? [], cats), [rows.data, cats]);
  const live = useMemo(() => liveQ.data ?? [], [liveQ.data]);
  /** Everything on the map: people, rated places, then the places on your list and the one you searched for. */
  const spots = useMemo<MapSpot[]>(() => {
    const have = new Set(pins.map((p) => p.id));
    const extra: Pin[] = [];
    const add = (p: Pin | null) => {
      if (!p || have.has(p.id)) return;
      have.add(p.id);
      extra.push(p);
    };
    for (const e of list.data ?? []) if (!e.doneAt && cats.includes(e.item.category)) add(barePin(e.item, true));
    add(found);
    return [...live.map(personSpot), ...pins.map(pinSpot), ...extra.map(pinSpot)];
  }, [pins, live, list.data, found, cats]);

  const step = zoomStep(view.zoom);
  // The picked one stands alone, so you always see it.
  const groups = useMemo(() => {
    const all = me && profile ? [meSpot(me, profile), ...spots] : spots;
    return [...bunches(all.filter((s) => s.id !== sel), step), ...bunches(all.filter((s) => s.id === sel), step)];
  }, [spots, step, sel, me, profile]);
  const warm = useMemo(() => pins.map((p) => ({ lat: p.lat, lon: p.lon, n: warmth(p) })).filter((w) => w.n > 0), [pins]);
  const look = useMemo(() => mapLook(colors, isDark), [colors, isDark]);

  // Lines of light run from you to far friends first, then to the places people loved.
  const myId = profile?.id;
  const arcs = useMemo(() => {
    const from = me ?? homeSpot(pins, myId);
    if (!from) return [];
    const ends = [...bunches(live.map(personSpot), 4), ...bunches(pins.filter((p) => p.top === 'loved' && p.entries.length).map(pinSpot), 4)];
    return ends.filter((e) => metres(from, e) > ARC_MIN_M).slice(0, ARCS_MAX).map((e) => arcBetween(from, e));
  }, [me, pins, live, myId]);

  // Show your own dot only when you already allowed location. Never ask just for opening the map.
  useEffect(() => {
    currentSpot(false).then(setMe);
  }, [sharing]);

  // Wait for the first data, so the planet opens on the side where something is.
  const ready = !rows.isLoading && !liveQ.isLoading;
  const [start, setStart] = useState<Region | null>(null);
  if (ready && !start) {
    const mid = fitGlobe([...spots, ...(me ? [me] : [])], 400, 480);
    const at = left ?? (mid ? { lat: Math.max(-35, Math.min(45, mid.lat)), lon: mid.lon, zoom: WORLD.zoom } : WORLD);
    setStart(at);
    setView(at);
    setMode(at.zoom < 4 ? 'earth' : 'streets');
  }

  const picked = spots.find((s) => s.id === sel) ?? null;
  const settle = useCallback((r: Region) => {
    left = r;
    setView(r);
  }, []);
  const fly = (at: { lat: number; lon: number }, zoom: number) => {
    map.current?.flyTo({ ...aimAbove(at, zoom, CARD_LIFT, pitchFor(zoom)), zoom });
  };
  const pick = (s: MapSpot) => {
    lastTap.current = stamp();
    setCrowd(null);
    setSel(s.id);
    closeSearch();
    fly(s, s.person ? PERSON_ZOOM : closeUp(s.pin!.item.category));
  };
  const clear = () => {
    setSel(null);
    setCrowd(null);
  };
  const frame = (list: readonly { lat: number; lon: number }[], bottom: number) => {
    const b = boundsOf(list);
    if (b) map.current?.fit(b, { top: insets.top + 110, left: 64, right: 64, bottom: Math.min(bottom, Math.max(120, box.h * 0.5)) });
    else if (list[0]) fly(list[0], 14);
  };
  const tapBunch = (b: Bunch) => {
    lastTap.current = stamp();
    const things = b.spots.filter((s) => !s.me);
    if (!things.length) {
      clear();
      fly(b, PERSON_ZOOM);
      return;
    }
    if (things.length === 1 && b.spots.length === 1) {
      pick(things[0]);
      return;
    }
    setSel(null);
    setCrowd(b);
    // Close enough to see them come apart, with the list below.
    frame(b.spots, 340);
  };
  const everything = () => {
    clear();
    frame([...spots, ...(me ? [me] : [])], 230);
  };
  const goHome = async () => {
    clear();
    const at = me ?? (await currentSpot(true));
    if (!at) {
      setNote('Location is off for VibeCheck. Allow it in your settings to see yourself here.');
      return;
    }
    setMe(at);
    map.current?.flyTo({ ...at, zoom: 14.5 });
  };

  /* ---------- search ---------- */

  const world = useMediaSearch(searching ? text : '', SEARCHED);
  const mine = findSpots(spots, text);
  const others = useMemo(() => {
    const have = new Set(spots.map((s) => s.id));
    return (world.data ?? []).map((i) => barePin(i, false)).filter((p): p is Pin => !!p && !have.has(`pin-${p.id}`)).slice(0, 6).map(pinSpot);
  }, [world.data, spots]);
  const closeSearch = () => {
    setSearching(false);
    setText('');
    Keyboard.dismiss();
  };
  const openFound = (s: MapSpot) => {
    if (!cats.includes(s.pin!.item.category)) setFilter('all');
    setFound(s.pin!);
    pick(s);
  };

  const toggleShare = async () => {
    if (busy) return;
    setBusy(true);
    setNote('');
    const ok = await setSharing(!sharing);
    setBusy(false);
    if (!ok) setNote('Location sharing is unavailable. Check your account eligibility, connection and phone permissions.');
    else {
      setNote(sharing ? 'Ghost mode. Friends no longer see you.' : 'Friends now see the area you are in while the app is open.');
      liveQ.refetch();
    }
  };
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(''), 4000);
    return () => clearTimeout(t);
  }, [note]);

  const shown = useMemo(() => inView(spots, view, box.w, box.h, mode === 'earth'), [spots, view, box, mode]);
  const glass = { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.sep, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 4 } as const;
  const round = [{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' } as const, glass];
  const away = picked && me ? awayLabel(metres(me, picked)) : undefined;
  const typed = text.trim().length > 0;

  return (
    <View style={{ flex: 1, backgroundColor: '#04050c' }} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {/* Space is black in every theme, so the clock and battery go white over it. */}
      <StatusBar style={isDark || mode === 'earth' ? 'light' : 'dark'} />
      {start ? (
        <MapCanvas
          ref={map}
          bunches={groups}
          look={look}
          start={start}
          selected={sel ?? undefined}
          warm={warm}
          arcs={arcs}
          names={step >= NAMES_FROM}
          topPad={insets.top + 64}
          onBunch={tapBunch}
          onSettle={settle}
          onMode={setMode}
          onTrouble={() => setNote('The street map did not load. Check your internet.')}
          onBackground={() => {
            // A tap on a marker also reaches the map. Ignore that echo.
            if (stamp() - lastTap.current > 350) clear();
          }}
        />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={ink.mango} />
        </View>
      )}

      <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 8, left: 12, right: 12, gap: 10 }}>
        <View pointerEvents="box-none" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <PressScale onPress={() => (searching ? closeSearch() : router.back())} accessibilityRole="button" accessibilityLabel={searching ? 'Close search' : 'Back'} style={round}>
            <Ionicons name={searching ? 'close' : 'chevron-back'} size={24} color={colors.text} />
          </PressScale>
          {searching ? (
            <View style={[{ flex: 1, height: 44, borderRadius: 22, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8 }, glass]}>
              <TextInput autoFocus value={text} onChangeText={setText} placeholder="A place, a country, a friend" placeholderTextColor={colors.muted} accessibilityLabel="Search the map" returnKeyType="search" autoCorrect={false} style={[{ flex: 1, height: 44, fontSize: 16, color: colors.text }, { outlineStyle: 'none' } as object]} />
              {world.isFetching && typed ? <ActivityIndicator size="small" color={colors.muted} /> : null}
            </View>
          ) : (
            <>
              <View style={[{ flex: 1, flexDirection: 'row', borderRadius: 22, padding: 4 }, glass]}>
                {mapFilters.map((f) => {
                  const on = f.key === filter;
                  return (
                    <PressScale key={f.key} haptic={false} onPress={() => { setFilter(f.key); clear(); }} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ flex: 1, minHeight: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.chip : 'transparent' }}>
                      <Text style={{ fontSize: 14, fontWeight: '700', color: on ? colors.onChip : colors.text }}>{f.label}</Text>
                    </PressScale>
                  );
                })}
              </View>
              <PressScale onPress={() => { clear(); setSearching(true); }} accessibilityRole="button" accessibilityLabel="Search the map" style={round}>
                <Ionicons name="search" size={20} color={colors.text} />
              </PressScale>
            </>
          )}
        </View>
        {searching && typed ? (
          <View style={[{ borderRadius: 22, paddingHorizontal: 14, paddingVertical: 6, maxHeight: Math.max(180, box.h * 0.42) }, glass]}>
            <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
              {mine.map((s) => <SpotRow key={s.id} s={s} onPress={() => pick(s)} />)}
              {others.map((s) => <SpotRow key={s.id} s={s} onPress={() => openFound(s)} />)}
              {!mine.length && !others.length ? <Text style={{ paddingVertical: 14, fontSize: 15, color: colors.muted }}>{world.isFetching ? 'Looking around the world' : text.trim().length < 2 ? 'Keep typing' : 'Nothing by that name. Try the city or the country.'}</Text> : null}
            </ScrollView>
          </View>
        ) : null}
        {note ? (
          <Animated.View entering={FadeInDown.duration(180)} exiting={FadeOutDown.duration(150)} style={[{ borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 }, glass]}>
            <Text accessibilityLiveRegion="polite" style={{ fontSize: 14, fontWeight: '600', color: colors.text }}>{note}</Text>
          </Animated.View>
        ) : null}
      </View>

      {searching ? null : (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 12, right: 12, bottom: insets.bottom + 12, gap: 10 }}>
          <View pointerEvents="box-none" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <PressScale onPress={toggleShare} accessibilityRole="switch" accessibilityState={{ checked: sharing }} accessibilityLabel={sharing ? 'Sharing your location with friends. Tap for ghost mode.' : 'Ghost mode. Tap to share your location with friends.'} style={[{ minHeight: 44, paddingHorizontal: 14, borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: 8 }, glass, sharing ? { backgroundColor: ink.mango } : null]}>
              {busy ? <ActivityIndicator size="small" color={sharing ? ink.black : colors.text} /> : <Ionicons name={sharing ? 'radio-outline' : 'eye-off-outline'} size={18} color={sharing ? ink.black : colors.text} />}
              <Text style={{ fontSize: 14, fontWeight: '800', color: sharing ? ink.black : colors.text }}>{sharing ? 'Sharing with friends' : 'Ghost mode'}</Text>
            </PressScale>
            <View pointerEvents="box-none" style={{ gap: 8 }}>
              {mode === 'streets' ? (
                <PressScale onPress={() => { clear(); map.current?.earth(); }} accessibilityRole="button" accessibilityLabel="See the whole planet" style={round}>
                  <Ionicons name="planet-outline" size={22} color={colors.text} />
                </PressScale>
              ) : null}
              {spots.length ? (
                <PressScale onPress={everything} accessibilityRole="button" accessibilityLabel="Fit everything" style={round}>
                  <Ionicons name="scan-outline" size={20} color={colors.text} />
                </PressScale>
              ) : null}
              <PressScale onPress={goHome} accessibilityRole="button" accessibilityLabel="Go to my location" style={round}>
                <Ionicons name="locate" size={20} color={colors.text} />
              </PressScale>
            </View>
          </View>
          {picked ? (
            <Animated.View key={picked.id} entering={FadeInDown.duration(220)} style={[{ borderRadius: 26, padding: 16 }, glass]}>
              {picked.pin ? <PinCard pin={picked.pin} away={away} /> : <PersonCard person={picked.person!} away={away} />}
            </Animated.View>
          ) : crowd ? (
            <Animated.View key={crowd.id} entering={FadeInDown.duration(220)} style={[{ borderRadius: 26, padding: 16, gap: 6 }, glass]}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Text numberOfLines={1} style={{ flex: 1, ...display, fontSize: 21, color: colors.text }}>{bunchLabel(crowd)}</Text>
                <PressScale onPress={clear} accessibilityRole="button" accessibilityLabel="Close the list" style={{ width: 44, height: 44, alignItems: 'flex-end', justifyContent: 'center' }}>
                  <Ionicons name="close" size={22} color={colors.muted} />
                </PressScale>
              </View>
              <ScrollView style={{ maxHeight: 200 }} showsVerticalScrollIndicator={false}>
                {crowd.spots.filter((s) => !s.me).map((s) => <SpotRow key={s.id} s={s} onPress={() => pick(s)} />)}
              </ScrollView>
            </Animated.View>
          ) : ready ? (
            <View style={[{ borderRadius: 26, paddingVertical: 12, gap: 9 }, glass]}>
              {spots.length ? (
                <>
                  <Text style={{ paddingHorizontal: 16, ...display, fontSize: 17, color: colors.text }}>{shown.length ? `${countLabel(shown)} ${mode === 'earth' ? 'on this side' : 'in view'}` : filter === 'all' ? 'Nobody has been here' : 'Nothing of this kind here'}</Text>
                  {shown.length ? (
                    <FlatList horizontal data={shown.slice(0, 40)} keyExtractor={(s) => s.id} showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, gap: 8 }} renderItem={({ item }) => <SpotTile s={item} onPress={() => pick(item)} />} />
                  ) : (
                    <Text style={{ paddingHorizontal: 16, fontSize: 14, color: colors.muted }}>Move the map, or be the first to check in.</Text>
                  )}
                </>
              ) : (
                <View style={{ paddingHorizontal: 16, gap: 4 }}>
                  <Text style={{ ...display, fontSize: 19, color: colors.text }}>The map is empty for now</Text>
                  <Text style={{ fontSize: 14, lineHeight: 20, color: colors.muted }}>Check in at a restaurant or a place, and it lands here. Friends who share their spot show up too.</Text>
                </View>
              )}
            </View>
          ) : null}
        </View>
      )}
    </View>
  );
}
