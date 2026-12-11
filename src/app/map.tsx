import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Platform, ScrollView, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Sticker } from '@/components/fx/Sticker';
import { MapCanvas } from '@/components/map/MapCanvas';
import type { MapCanvasRef } from '@/components/map/types';
import { Poster } from '@/components/Poster';
import { Text } from '@/components/Text';
import { Avatar, PressScale } from '@/components/ui';
import { useLiveFriends, useMapPins, useSavedIds, useToggleSave } from '@/hooks/data';
import { avatarColor, initials } from '@/lib/format';
import { buildPins, freshLabel, mapFilters, startRegion, type MapFilter, type Pin, type Region } from '@/lib/map';
import { repo } from '@/lib/repo';
import { categoryLabel, type LivePerson } from '@/lib/types';
import { useAuth } from '@/state/auth';
import { currentSpot, useShareLocation, type Spot } from '@/state/location';
import { display, ink, useTheme, verdictLabel } from '@/theme';

function PinCard({ pin }: { pin: Pin }) {
  const { colors } = useTheme();
  const { profile } = useAuth();
  const { data: saved } = useSavedIds();
  const toggle = useToggleSave();
  const on = !!saved?.[pin.item.id];
  const went = pin.entries.some((e) => e.user.id === profile?.id || e.user.id === 'me');
  return (
    <View style={{ gap: 12 }}>
      <PressScale haptic={false} onPress={() => router.push(`/item/${pin.item.id}`)} accessibilityRole="button" accessibilityLabel={`${pin.item.title}, open details`} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <Poster item={pin.item} width={64} height={64} radius={14} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text numberOfLines={2} style={{ ...display, fontSize: 21, lineHeight: 24, letterSpacing: -0.4, color: colors.text }}>{pin.item.title}</Text>
          <Text numberOfLines={1} style={{ fontSize: 14, color: colors.muted }}>{[categoryLabel[pin.item.category], pin.item.subtitle].filter(Boolean).join(', ')}</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.muted} />
      </PressScale>
      <ScrollView style={{ maxHeight: 132 }} showsVerticalScrollIndicator={false}>
        <View style={{ gap: 8 }}>
          {pin.entries.slice(0, 6).map((e) => (
            <View key={e.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Avatar initials={initials(e.user.displayName)} color={avatarColor(e.user.id)} uri={e.user.avatarUrl} size={28} />
              <Text numberOfLines={1} style={{ flex: 1, fontSize: 15, color: colors.muted }}>
                <Text style={{ fontWeight: '700', color: colors.text }}>{e.user.id === profile?.id || e.user.id === 'me' ? 'You' : e.user.displayName.split(' ')[0]}</Text>
                {e.note ? `  ${e.note}` : ''}
              </Text>
              <Sticker verdict={e.verdict} size={30} />
              <Text style={{ fontSize: 13, fontWeight: '700', color: colors.verdictFg[e.verdict], minWidth: 62 }}>{verdictLabel[e.verdict]}</Text>
            </View>
          ))}
        </View>
      </ScrollView>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {!went ? (
          <PressScale onPress={() => toggle.mutate({ item: pin.item, saved: on, recommendedBy: pin.entries[0]?.user.id })} accessibilityRole="button" style={{ flex: 1, minHeight: 48, borderRadius: 24, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.fill : colors.accent }}>
            <Ionicons name={on ? 'checkmark' : 'add'} size={20} color={on ? colors.text : colors.onAccent} />
            <Text style={{ fontSize: 15, fontWeight: '800', color: on ? colors.text : colors.onAccent }}>{on ? 'Saved' : 'Save to visit'}</Text>
          </PressScale>
        ) : null}
        <PressScale
          onPress={() => Linking.openURL(Platform.OS === 'ios' ? `http://maps.apple.com/?ll=${pin.lat},${pin.lon}&q=${encodeURIComponent(pin.item.title)}` : `https://www.google.com/maps/search/?api=1&query=${pin.lat},${pin.lon}`).catch(() => {})}
          accessibilityRole="button"
          style={{ flex: 1, minHeight: 48, borderRadius: 24, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill }}
        >
          <Ionicons name="navigate-outline" size={18} color={colors.text} />
          <Text style={{ fontSize: 15, fontWeight: '700', color: colors.text }}>Directions</Text>
        </PressScale>
      </View>
    </View>
  );
}

function PersonCard({ person }: { person: LivePerson }) {
  const { colors } = useTheme();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const message = async () => {
    setBusy(true);
    try {
      const id = await repo.openDm(person.profile.id);
      qc.invalidateQueries({ queryKey: ['chats'] });
      router.push(`/chats/${id}`);
    } catch {
      // The chat screen is one tap away from their profile too.
      router.push(`/friend/${person.profile.id}`);
    } finally {
      setBusy(false);
    }
  };
  return (
    <View style={{ gap: 12 }}>
      <PressScale haptic={false} onPress={() => router.push(`/friend/${person.profile.id}`)} accessibilityRole="button" accessibilityLabel={`Open ${person.profile.displayName}'s profile`} style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <Avatar initials={initials(person.profile.displayName)} color={avatarColor(person.profile.id)} uri={person.profile.avatarUrl} size={52} />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ ...display, fontSize: 21, color: colors.text }}>{person.profile.displayName}</Text>
          <Text style={{ fontSize: 14, color: colors.muted }}>{freshLabel(person.updatedAt)}</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.muted} />
      </PressScale>
      <PressScale onPress={message} disabled={busy} accessibilityRole="button" style={{ minHeight: 48, borderRadius: 24, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent }}>
        {busy ? <ActivityIndicator color={colors.onAccent} /> : <Ionicons name="chatbubble-outline" size={18} color={colors.onAccent} />}
        <Text style={{ fontSize: 15, fontWeight: '800', color: colors.onAccent }}>Message</Text>
      </PressScale>
    </View>
  );
}

/** Friends' places as verdict stickers, and friends who share where they are. */
export default function MapScreen() {
  const { colors, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const rows = useMapPins();
  const liveQ = useLiveFriends();
  const [sharing, setSharing] = useShareLocation();
  const [filter, setFilter] = useState<MapFilter>('all');
  const [sel, setSel] = useState<{ pin?: string; person?: string }>({});
  const [me, setMe] = useState<Spot | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const map = useRef<MapCanvasRef>(null);
  const lastTap = useRef(0);

  const pins = useMemo(() => buildPins(rows.data ?? [], mapFilters.find((f) => f.key === filter)!.cats), [rows.data, filter]);
  const live = useMemo(() => liveQ.data ?? [], [liveQ.data]);

  // Show your own dot only when you already allowed location. Never ask just for opening the map.
  useEffect(() => {
    currentSpot(false).then(setMe);
  }, [sharing]);

  // Wait for the first data so the map opens where something is.
  const ready = !rows.isLoading && !liveQ.isLoading;
  const [start, setStart] = useState<Region | null>(null);
  if (ready && !start) setStart(startRegion(me, pins, live));

  const pin = pins.find((p) => p.id === sel.pin);
  const person = live.find((l) => l.profile.id === sel.person);
  const pick = (next: { pin?: string; person?: string }, at?: { lat: number; lon: number }) => {
    lastTap.current = Date.now();
    setSel(next);
    if (at) map.current?.flyTo({ ...at, zoom: 13 });
  };

  const toggleShare = async () => {
    if (busy) return;
    setBusy(true);
    setNote('');
    const ok = await setSharing(!sharing);
    setBusy(false);
    if (!ok) setNote('Location is off for VibeCheck. Allow it in your phone settings to share.');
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

  const glass = { backgroundColor: colors.card, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 4 } as const;
  const empty = ready && !pins.length && !live.length;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {start ? (
        <MapCanvas
          ref={map}
          pins={pins}
          live={live}
          me={me}
          dark={isDark}
          start={start}
          selectedPin={sel.pin}
          selectedPerson={sel.person}
          bottomPad={pin || person ? 260 : 0}
          onPin={(id) => {
            const p = pins.find((x) => x.id === id);
            pick({ pin: id }, p);
          }}
          onPerson={(id) => {
            const l = live.find((x) => x.profile.id === id);
            pick({ person: id }, l);
          }}
          onBackground={() => {
            // A tap on a pin also reaches the map. Ignore that echo.
            if (Date.now() - lastTap.current > 350) setSel({});
          }}
        />
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
          <ActivityIndicator color={colors.accent} />
        </View>
      )}

      <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 8, left: 12, right: 12, gap: 10 }}>
        <View pointerEvents="box-none" style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <PressScale onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Back" style={[{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }, glass]}>
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </PressScale>
          <View style={[{ flex: 1, flexDirection: 'row', borderRadius: 22, padding: 4 }, glass]}>
            {mapFilters.map((f) => {
              const on = f.key === filter;
              return (
                <PressScale key={f.key} haptic={false} onPress={() => { setFilter(f.key); setSel({}); }} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ flex: 1, minHeight: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.chip : 'transparent' }}>
                  <Text style={{ fontSize: 14, fontWeight: '700', color: on ? colors.onChip : colors.text }}>{f.label}</Text>
                </PressScale>
              );
            })}
          </View>
        </View>
        {note ? (
          <Animated.View entering={FadeInDown.duration(180)} exiting={FadeOutDown.duration(150)} style={[{ borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10 }, glass]}>
            <Text accessibilityLiveRegion="polite" style={{ fontSize: 14, fontWeight: '600', color: colors.text }}>{note}</Text>
          </Animated.View>
        ) : null}
        {empty ? (
          <View style={[{ borderRadius: 18, padding: 16, gap: 4 }, glass]}>
            <Text style={{ ...display, fontSize: 19, color: colors.text }}>The map is empty for now</Text>
            <Text style={{ fontSize: 14, lineHeight: 20, color: colors.muted }}>Check in at a restaurant or a place, and it lands here. Friends who share their spot show up too.</Text>
          </View>
        ) : null}
      </View>

      <View pointerEvents="box-none" style={{ position: 'absolute', left: 12, right: 12, bottom: insets.bottom + 12, gap: 10 }}>
        <View pointerEvents="box-none" style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <PressScale onPress={toggleShare} accessibilityRole="switch" accessibilityState={{ checked: sharing }} accessibilityLabel={sharing ? 'Sharing your location with friends. Tap for ghost mode.' : 'Ghost mode. Tap to share your location with friends.'} style={[{ minHeight: 44, paddingHorizontal: 14, borderRadius: 22, flexDirection: 'row', alignItems: 'center', gap: 8 }, glass, sharing ? { backgroundColor: ink.mango } : null]}>
            {busy ? <ActivityIndicator size="small" color={sharing ? ink.black : colors.text} /> : <Ionicons name={sharing ? 'radio-outline' : 'eye-off-outline'} size={18} color={sharing ? ink.black : colors.text} />}
            <Text style={{ fontSize: 14, fontWeight: '800', color: sharing ? ink.black : colors.text }}>{sharing ? 'Sharing with friends' : 'Ghost mode'}</Text>
          </PressScale>
          {me ? (
            <PressScale onPress={() => map.current?.flyTo({ ...me, zoom: 13 })} accessibilityRole="button" accessibilityLabel="Go to my location" style={[{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' }, glass]}>
              <Ionicons name="locate" size={20} color={colors.text} />
            </PressScale>
          ) : null}
        </View>
        {pin || person ? (
          <Animated.View key={sel.pin ?? sel.person} entering={FadeInDown.duration(220)} style={[{ borderRadius: 26, padding: 16 }, glass]}>
            {pin ? <PinCard pin={pin} /> : person ? <PersonCard person={person} /> : null}
          </Animated.View>
        ) : null}
      </View>
    </View>
  );
}
