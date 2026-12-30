import { openReport } from '@/lib/safety';
import { repo } from '@/lib/repo';
import { shareText as shareLine } from '@/lib/share';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import * as Sharing from 'expo-sharing';
import { useRef, useState, type ComponentRef } from 'react';
import { Linking, Platform, View } from 'react-native';
import { Text } from '@/components/Text';
import { captureRef } from 'react-native-view-shot';
import { ActionSheet } from './ActionSheet';
import { Poster } from './Poster';
import { Avatar, PressScale, SectionLabel } from './ui';
import { useParties, usePartyActions } from '@/hooks/data';
import { avatarColor, initials } from '@/lib/format';
import { partyKindLabel, partyKinds, type Party } from '@/lib/types';
import { useTheme } from '@/theme';

const first = (name: string) => name.split(' ')[0];

/** "Sat 13 Dec · 8:00 PM", or "Today · 8:00 PM". */
export function partyWhen(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const day = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const diff = Math.round((day - today) / 86400000);
  const label = diff === 0 ? 'Today' : diff === 1 ? 'Tomorrow' : d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return `${label} · ${time}`;
}

/** Invites to answer and parties coming up, for the Activity tab. */
export function PartiesSection() {
  const { colors } = useTheme();
  const { data } = useParties();
  const list = data ?? [];
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <SectionLabel>Plans</SectionLabel>
        <PressScale onPress={() => router.push('/party/new')} accessibilityRole="button" style={{ minHeight: 32, paddingHorizontal: 12, borderRadius: 16, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.fill, marginBottom: 6 }}>
          <Ionicons name="add" size={16} color={colors.text} />
          <Text style={{ fontSize: 13, fontWeight: '700', color: colors.text }}>Plan one</Text>
        </PressScale>
      </View>
      {list.length === 0 ? (
        <PressScale onPress={() => router.push('/party/new')} accessibilityRole="button" style={{ backgroundColor: colors.card, borderRadius: 16, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Ionicons name="people-outline" size={24} color={colors.muted} />
          <Text style={{ flex: 1, fontSize: 15, color: colors.text2 }}>No plans yet. Pick a time and a place, and friends answer.</Text>
        </PressScale>
      ) : (
        <View style={{ gap: 10 }}>
          {list.map((p) => <PartyCard key={p.id} party={p} />)}
        </View>
      )}
    </View>
  );
}

function PartyCard({ party: p }: { party: Party }) {
  const { colors } = useTheme();
  const { answer, cancel } = usePartyActions();
  const [menu, setMenu] = useState(false);
  const cardRef = useRef<ComponentRef<typeof View>>(null);
  const kind = partyKinds.find((k) => k.kind === p.kind) ?? partyKinds[0];

  const text = [
    `${kind.label}: ${p.title}`,
    `When: ${partyWhen(p.startsAt)}`,
    p.place ? `Where: ${p.place}` : '',
    p.note ? `Note: ${p.note}` : '',
    `Hosted by ${p.host.displayName}. Say going or not in VibeCheck, under Activity.`,
  ].filter(Boolean).join('\n');

  // A picture of this card, ready for WhatsApp or any chat.
  const shareCard = async () => {
    try {
      if (Platform.OS === 'web' || !(await Sharing.isAvailableAsync())) throw new Error('no image share');
      const uri = await captureRef(cardRef, { format: 'png', quality: 0.95, result: 'tmpfile' });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: p.title, UTI: 'public.png' });
    } catch {
      await shareLine(text);
    }
  };
  const shareText = () => shareLine(text);
  const going = p.guests.filter((g) => g.status === 'going');
  const waiting = p.guests.filter((g) => g.status === 'invited');
  const who = p.me === 'host' ? 'You' : first(p.host.displayName);
  const counts = [`${going.length + 1} going`, waiting.length ? `${waiting.length} not answered` : '', p.guests.some((g) => g.status === 'declined') ? `${p.guests.filter((g) => g.status === 'declined').length} can't` : ''].filter(Boolean).join(' · ');

  return (
    <View ref={cardRef} collapsable={false} style={{ backgroundColor: colors.card, borderRadius: 16, padding: 14, gap: 12, borderWidth: p.me === 'invited' ? 1 : 0, borderColor: colors.accent }}>
      <View style={{ flexDirection: 'row', gap: 12 }}>
        {p.item ? (
          <PressScale haptic={false} onPress={() => router.push(`/item/${p.item!.id}`)} accessibilityLabel={`Open ${p.item.title}`}>
            <Poster item={p.item} width={56} height={80} radius={8} />
          </PressScale>
        ) : (
          <View style={{ width: 56, height: 80, borderRadius: 8, backgroundColor: colors.fill, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={kind.icon as keyof typeof Ionicons.glyphMap} size={24} color={colors.muted} />
          </View>
        )}
        <View style={{ flex: 1, gap: 3 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Ionicons name={kind.icon as keyof typeof Ionicons.glyphMap} size={13} color={p.me === 'invited' ? colors.link : colors.muted} />
            <Text style={{ fontSize: 13, fontWeight: '700', color: p.me === 'invited' ? colors.link : colors.muted }}>{`${partyKindLabel(p.kind)} · ${p.me === 'invited' ? `${who} invited you` : p.me === 'host' ? 'You are hosting' : `Hosted by ${who}`}`}</Text>
          </View>
          <Text numberOfLines={2} style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>{p.title}</Text>
          <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text2 }}>{partyWhen(p.startsAt)}</Text>
          {p.place ? (
            <PressScale
              haptic={false}
              onPress={() => Linking.openURL(/^https?:\/\//.test(p.place!) ? p.place! : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(p.place!)}`)}
              accessibilityRole="link"
              accessibilityLabel={`Open ${p.place} in maps`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
            >
              <Ionicons name="location-outline" size={14} color={colors.link} />
              <Text numberOfLines={1} style={{ flex: 1, fontSize: 14, color: colors.link }}>{p.place}</Text>
            </PressScale>
          ) : null}
        </View>
        <PressScale onPress={() => setMenu(true)} accessibilityRole="button" accessibilityLabel="Plan options and share" style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="ellipsis-horizontal" size={20} color={colors.muted} />
        </PressScale>
      </View>

      {p.note ? <Text style={{ fontSize: 14, color: colors.text2 }}>{`"${p.note}"`}</Text> : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ flexDirection: 'row' }}>
          {[{ profile: p.host, status: 'going' as const }, ...p.guests].slice(0, 6).map((g, i) => (
            <View key={g.profile.id} style={{ marginLeft: i ? -8 : 0, borderRadius: 16, borderWidth: 2, borderColor: colors.card, opacity: g.status === 'declined' ? 0.35 : g.status === 'invited' ? 0.65 : 1 }}>
              <Avatar initials={initials(g.profile.displayName)} color={avatarColor(g.profile.id)} uri={g.profile.avatarUrl} size={28} />
            </View>
          ))}
        </View>
        <Text style={{ flex: 1, fontSize: 13, color: colors.muted }}>{counts}</Text>
      </View>

      {p.me === 'invited' || p.me === 'going' || p.me === 'declined' ? (
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <PressScale
            onPress={() => answer.mutate({ id: p.id, status: 'going' })}
            accessibilityRole="button"
            accessibilityState={{ selected: p.me === 'going' }}
            style={{ flex: 1, minHeight: 42, borderRadius: 10, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: p.me === 'going' ? colors.okBg : p.me === 'invited' ? colors.text : colors.fill }}
          >
            <Ionicons name="checkmark" size={18} color={p.me === 'going' ? colors.ok : p.me === 'invited' ? colors.bg : colors.text} />
            <Text style={{ fontSize: 15, fontWeight: '700', color: p.me === 'going' ? colors.ok : p.me === 'invited' ? colors.bg : colors.text }}>{p.me === 'going' ? "You're going" : 'Going'}</Text>
          </PressScale>
          <PressScale
            onPress={() => answer.mutate({ id: p.id, status: 'declined' })}
            accessibilityRole="button"
            accessibilityState={{ selected: p.me === 'declined' }}
            style={{ flex: 1, minHeight: 42, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill }}
          >
            <Text style={{ fontSize: 15, fontWeight: '700', color: p.me === 'declined' ? colors.accent : colors.text }}>{p.me === 'declined' ? "You can't go" : "Can't go"}</Text>
          </PressScale>
        </View>
      ) : null}

      <ActionSheet
        visible={menu}
        onClose={() => setMenu(false)}
        options={[
          { label: 'Share invite card', icon: 'image-outline', onPress: shareCard },
          { label: 'Share as text', icon: 'logo-whatsapp', onPress: shareText },
          ...(p.me !== 'host' && repo.mode === 'supabase' ? [{ label: 'Report plan', icon: 'flag-outline' as const, onPress: () => openReport('party', p.id) }] : []),
          ...(p.me !== 'host' ? [] : [{
            label: 'Cancel plan',
            icon: 'close-circle-outline' as const,
            destructive: true,
            confirm: { title: 'Cancel this plan?', message: 'Everyone invited loses it from their list.', action: 'Cancel plan' },
            onPress: () => cancel.mutate(p.id),
          }]),
        ]}
      />
    </View>
  );
}
