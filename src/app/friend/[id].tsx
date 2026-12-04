import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Text, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';
import { Poster } from '@/components/Poster';
import { Screen } from '@/components/Screen';
import { Avatar, EmptyState, PressScale, Rise, Segmented } from '@/components/ui';
import { useFriendActions, useProfileView, useSetTopTen, useTasteMatch, useTopTen } from '@/hooks/data';
import { avatarColor, initials } from '@/lib/format';
import { topCategories, type Item, type Relation } from '@/lib/types';
import { useTheme } from '@/theme';

export default function FriendProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const view = useProfileView(id);
  const [cat, setCat] = useState(0);
  const category = topCategories[cat].category;
  const canSee = view.data?.canSee ?? false;
  const isSelf = view.data?.relation === 'self';
  const list = useTopTen(id, category);
  const taste = useTasteMatch(id, category, !!view.data && !isSelf && canSee);
  const setTop = useSetTopTen();
  const { request, accept, remove } = useFriendActions();

  const back = (
    <PressScale onPress={() => router.back()} accessibilityLabel="Back" style={{ position: 'absolute', top: 54, left: 16, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill }}>
      <Ionicons name="chevron-back" size={20} color={colors.text} />
    </PressScale>
  );

  if (!view.data) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        {view.isLoading ? <ActivityIndicator color={colors.muted} /> : <Text style={{ color: colors.muted }}>Could not load this profile.</Text>}
        {back}
      </View>
    );
  }

  const { profile, relation } = view.data;
  const first = isSelf ? 'Your' : `${profile.displayName.split(' ')[0]}'s`;
  const items = list.data ?? [];

  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length) return;
    const next = [...items];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x);
    setTop.mutate({ category, items: next });
  };
  const drop = (i: number) => setTop.mutate({ category, items: items.filter((_, k) => k !== i) });

  return (
    <View style={{ flex: 1 }}>
      <Screen tabs={false} gap={18} style={{ paddingTop: 70 }}>
        <Rise style={{ alignItems: 'center', gap: 8 }}>
          <Avatar initials={initials(profile.displayName)} color={avatarColor(profile.id)} size={92} />
          <Text style={{ fontSize: 28, fontWeight: '800', letterSpacing: -0.6, color: colors.text, marginTop: 4 }}>{profile.displayName}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name={profile.isPublic ? 'globe-outline' : 'lock-closed-outline'} size={14} color={colors.muted} />
            <Text style={{ fontSize: 15, color: colors.muted }}>{`@${profile.handle} · ${profile.isPublic ? 'Public' : 'Private'}${profile.city && canSee ? ` · ${profile.city}` : ''}`}</Text>
          </View>
          <Actions relation={relation} onRequest={() => request.mutate(profile.id)} onAccept={() => accept.mutate(profile.id)} onRemove={() => remove.mutate(profile.id)} id={profile.id} />
        </Rise>

        {!canSee ? (
          <Rise index={1} style={{ backgroundColor: colors.card, borderRadius: 16 }}>
            <EmptyState title="This profile is private" body={`Add ${profile.displayName.split(' ')[0]} as a friend to see their Top 10 lists and check-ins.`} />
          </Rise>
        ) : (
          <>
            <Rise index={1} style={{ flexDirection: 'row', backgroundColor: colors.card, borderRadius: 16, paddingVertical: 14 }}>
              <Stat value={String(view.data.checkinCount)} label="Check-ins" />
              <Stat value={String(view.data.friendCount)} label="Friends" divider />
              <Stat value={taste.data ? `${taste.data}%` : '-'} label="Taste match" highlight />
            </Rise>

            <Rise index={2}><Segmented options={topCategories.map((c) => c.label)} value={cat} onChange={setCat} /></Rise>

            <Rise index={3}>
              <Text style={{ fontSize: 22, fontWeight: '800', color: colors.text, paddingHorizontal: 4, paddingBottom: 8 }}>{`${first} Top 10 ${topCategories[cat].label}`}</Text>
              {list.isLoading ? (
                <ActivityIndicator color={colors.muted} />
              ) : items.length === 0 ? (
                <View style={{ backgroundColor: colors.card, borderRadius: 16 }}>
                  <EmptyState title="Nothing here yet" body={isSelf ? 'Pick the ten you would recommend to anyone.' : 'No picks in this list yet.'} />
                </View>
              ) : (
                <Animated.View key={cat} entering={FadeIn.duration(250)} style={{ backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden' }}>
                  {items.map((it, i) => (
                    <Animated.View key={it.id} layout={LinearTransition.springify().damping(18)}>
                      <TopRow item={it} rank={i + 1} editing={isSelf} onUp={() => move(i, i - 1)} onDown={() => move(i, i + 1)} onRemove={() => drop(i)} />
                    </Animated.View>
                  ))}
                </Animated.View>
              )}
              {isSelf && items.length < 10 ? (
                <PressScale onPress={() => router.push({ pathname: '/pick', params: { category } })} accessibilityRole="button" style={{ minHeight: 48, marginTop: 10, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accent }}>
                  <Text style={{ fontSize: 16, fontWeight: '600', color: colors.onAccent }}>{`Add to your Top 10 (${items.length}/10)`}</Text>
                </PressScale>
              ) : null}
            </Rise>
          </>
        )}
      </Screen>
      {back}
    </View>
  );
}

function Actions({ relation, id, onRequest, onAccept, onRemove }: { relation: Relation; id: string; onRequest: () => void; onAccept: () => void; onRemove: () => void }) {
  const { colors } = useTheme();
  if (relation === 'self') {
    return (
      <View style={{ marginTop: 6 }}>
        <PressScale onPress={() => router.push('/settings')} style={{ minHeight: 36, paddingHorizontal: 18, borderRadius: 18, justifyContent: 'center', backgroundColor: colors.fill }}>
          <Text style={{ fontSize: 15, fontWeight: '600', color: colors.text }}>Settings</Text>
        </PressScale>
      </View>
    );
  }
  const btn = (label: string, onPress: () => void, primary = false) => (
    <PressScale key={label} onPress={onPress} accessibilityRole="button" style={{ minHeight: 36, paddingHorizontal: 18, borderRadius: 18, justifyContent: 'center', backgroundColor: primary ? colors.accent : colors.fill }}>
      <Text style={{ fontSize: 15, fontWeight: '600', color: primary ? colors.onAccent : colors.text }}>{label}</Text>
    </PressScale>
  );
  return (
    <View style={{ flexDirection: 'row', gap: 8, marginTop: 6 }}>
      {relation === 'friend' ? (
        <>
          {btn('Send a pick', () => router.push({ pathname: '/check-in', params: { to: id } }), true)}
          {btn('Unfriend', () => Alert.alert('Remove this friend?', 'You will stop seeing each other\'s check-ins.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Unfriend', style: 'destructive', onPress: onRemove }]))}
        </>
      ) : relation === 'incoming' ? (
        btn('Accept request', onAccept, true)
      ) : relation === 'requested' ? (
        btn('Cancel request', onRemove)
      ) : (
        btn('Add friend', onRequest, true)
      )}
    </View>
  );
}

function TopRow({ item, rank, editing, onUp, onDown, onRemove }: { item: Item; rank: number; editing: boolean; onUp: () => void; onDown: () => void; onRemove: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 16, borderBottomWidth: 0.5, borderBottomColor: colors.sep }}>
      <Text style={{ width: 26, fontSize: 22, fontWeight: '800', color: colors.link }}>{rank}</Text>
      <PressScale haptic={false} onPress={() => router.push(`/item/${item.id}`)} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Poster item={item} width={30} height={40} radius={4} />
        <View style={{ flex: 1 }}>
          <Text numberOfLines={1} style={{ fontSize: 16, color: colors.text }}>{item.title}</Text>
          {item.subtitle ? <Text numberOfLines={1} style={{ fontSize: 13, color: colors.muted }}>{item.subtitle}</Text> : null}
        </View>
      </PressScale>
      {editing ? (
        <View style={{ flexDirection: 'row' }}>
          <IconBtn name="chevron-up" label="Move up" onPress={onUp} />
          <IconBtn name="chevron-down" label="Move down" onPress={onDown} />
          <IconBtn name="close-circle" label="Remove" onPress={onRemove} />
        </View>
      ) : null}
    </View>
  );
}

function IconBtn({ name, label, onPress }: { name: 'chevron-up' | 'chevron-down' | 'close-circle'; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <PressScale onPress={onPress} accessibilityLabel={label} style={{ width: 36, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={name} size={20} color={colors.muted} />
    </PressScale>
  );
}

function Stat({ value, label, divider, highlight }: { value: string; label: string; divider?: boolean; highlight?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', borderLeftWidth: divider ? 0.5 : 0, borderRightWidth: divider ? 0.5 : 0, borderColor: colors.sep }}>
      <Text style={{ fontSize: 22, fontWeight: '700', color: highlight ? colors.link : colors.text }}>{value}</Text>
      <Text style={{ fontSize: 12, color: colors.muted }}>{label}</Text>
    </View>
  );
}
