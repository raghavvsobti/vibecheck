import Ionicons from '@expo/vector-icons/Ionicons';
import { useQueryClient } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Linking, ScrollView, View } from 'react-native';
import { BareMark } from './Markers';
import { Sticker } from '../fx/Sticker';
import { Poster } from '../Poster';
import { Text } from '../Text';
import { Avatar, PressScale } from '../ui';
import { useSavedIds, useToggleSave } from '@/hooks/data';
import { avatarColor, initials } from '@/lib/format';
import { freshLabel, type MapSpot, type Pin } from '@/lib/map';
import { repo } from '@/lib/repo';
import { categoryLabel, type LivePerson } from '@/lib/types';
import { useAuth } from '@/state/auth';
import { display, ink, useTheme, verdictLabel } from '@/theme';

export function PinCard({ pin, away }: { pin: Pin; away?: string }) {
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
          <Text numberOfLines={1} style={{ fontSize: 14, color: colors.muted }}>{[categoryLabel[pin.item.category], pin.item.subtitle, away].filter(Boolean).join(', ')}</Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.muted} />
      </PressScale>
      {pin.entries.length ? null : <Text style={{ fontSize: 14, lineHeight: 20, color: colors.muted }}>{pin.want ? 'On your list. No friend has been yet.' : 'No friend has been yet.'}</Text>}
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
          onPress={() => Linking.openURL(`https://www.google.com/maps/search/?api=1&query=${pin.lat},${pin.lon}`).catch(() => {})}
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

export function PersonCard({ person, away }: { person: LivePerson; away?: string }) {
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
          <Text style={{ fontSize: 14, color: colors.muted }}>{[freshLabel(person.updatedAt), away].filter(Boolean).join(', ')}</Text>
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

/** The sticker or face, the name and one line about a spot. */
function spotLine(s: MapSpot): { title: string; sub: string } {
  if (s.person) return { title: s.person.profile.displayName, sub: freshLabel(s.person.updatedAt) };
  const p = s.pin!;
  const who = p.entries.map((e) => (e.user.id === 'me' ? 'You' : e.user.displayName.split(' ')[0]));
  return { title: p.item.title, sub: who.length ? `${verdictLabel[p.top]}, ${who[0]}${who.length > 1 ? ` + ${who.length - 1}` : ''}` : p.want ? 'On your list' : categoryLabel[p.item.category] };
}

export function SpotFace({ s, size }: { s: MapSpot; size: number }) {
  if (s.person) return <Avatar initials={initials(s.person.profile.displayName)} color={avatarColor(s.person.profile.id)} uri={s.person.profile.avatarUrl} size={size} />;
  return s.pin!.entries.length ? <Sticker verdict={s.pin!.top} size={size} /> : <BareMark want={s.pin!.want} size={size} />;
}

/** One line in the search results or in the list of a bunch. */
export function SpotRow({ s, onPress }: { s: MapSpot; onPress: () => void }) {
  const { colors } = useTheme();
  const { title, sub } = spotLine(s);
  return (
    <PressScale onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}, ${sub}`} style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={{ width: 38, alignItems: 'center' }}><SpotFace s={s} size={36} /></View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>{title}</Text>
        <Text numberOfLines={1} style={{ fontSize: 13, color: colors.muted }}>{sub}</Text>
      </View>
    </PressScale>
  );
}

/** One tile in the row of what the map shows now. */
export function SpotTile({ s, onPress }: { s: MapSpot; onPress: () => void }) {
  const { colors } = useTheme();
  const { title, sub } = spotLine(s);
  return (
    <PressScale onPress={onPress} accessibilityRole="button" accessibilityLabel={`${title}, ${sub}. Show on the map`} style={{ height: 56, maxWidth: 210, paddingLeft: 8, paddingRight: 14, borderRadius: 18, flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: s.person ? ink.mango : colors.fill }}>
      <SpotFace s={s} size={38} />
      <View style={{ flexShrink: 1 }}>
        <Text numberOfLines={1} style={{ fontSize: 14, fontWeight: '800', color: s.person ? ink.black : colors.text }}>{title}</Text>
        <Text numberOfLines={1} style={{ fontSize: 12, color: s.person ? ink.black : colors.muted }}>{sub}</Text>
      </View>
    </PressScale>
  );
}
