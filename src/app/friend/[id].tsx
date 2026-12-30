import { openReport } from '@/lib/safety';
import { repo } from '@/lib/repo';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, ScrollView, View } from 'react-native';
import { Text } from '@/components/Text';
import Animated, { FadeIn } from 'react-native-reanimated';
import { ActionSheet, type SheetOption } from '@/components/ActionSheet';
import { HistoryList } from '@/components/HistoryList';
import { Poster } from '@/components/Poster';
import { Screen } from '@/components/Screen';
import { useVibeMatch, VibeMatchCard, VibeTypeCard } from '@/components/Vibe';
import { Avatar, Chip, EmptyState, PressScale, RetryButton } from '@/components/ui';
import { useBlockActions, useFriendActions, useFriendBirthdays, useHighlights, useHistory, useProfileView, useSavedIds, useSetTopTen, useTasteMatch, useTopTen } from '@/hooks/data';
import { useRefresh } from '@/hooks/refresh';
import { birthdayLabel, upcoming } from '@/lib/birthdays';
import { avatarColor, initials } from '@/lib/format';
import { COUNTRIES, flagEmoji } from '../../../supabase/functions/_shared/countries';
import { partyKinds, topCategories, type Item, type Profile, type Relation } from '@/lib/types';
import { display, useTheme } from '@/theme';
import { layout } from '@/theme/motion';

export default function FriendProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const view = useProfileView(id);
  const pull = useRefresh('profile', 'history', 'top10', 'taste', 'saved', 'birthdays', 'my-items', 'matches', 'friends-of');
  const [cat, setCat] = useState(0);
  const category = topCategories[cat].category;
  const canSee = view.data?.canSee ?? false;
  const isSelf = view.data?.relation === 'self';
  const list = useTopTen(id, category);
  const { data: savedMap } = useSavedIds();
  // One number everywhere: the same score the match card below shows.
  const match = useVibeMatch(id, view.data?.relation === 'friend');
  const taste = useTasteMatch(id, category, !!view.data && !isSelf && canSee);
  const setTop = useSetTopTen();
  const { request, accept, remove } = useFriendActions();
  const { block, unblock } = useBlockActions();
  const [menu, setMenu] = useState(false);
  const birthdays = useFriendBirthdays();
  const bday = upcoming((birthdays.data ?? []).filter((b) => b.profile.id === id), 366)[0];

  const back = (
    <PressScale onPress={() => router.back()} accessibilityLabel="Back" style={{ position: 'absolute', top: 54, left: 16, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill }}>
      <Ionicons name="chevron-back" size={20} color={colors.text} />
    </PressScale>
  );

  if (!view.data) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        {view.isLoading ? (
          <ActivityIndicator color={colors.muted} />
        ) : (
          <EmptyState title="This account is not available" body="Check your connection. If that is fine, the profile may have been removed." action={<RetryButton onPress={() => view.refetch()} />} />
        )}
        {back}
      </View>
    );
  }

  const { profile, relation } = view.data;
  const firstName = profile.displayName.split(' ')[0];
  const moreOptions: SheetOption[] =
    relation === 'blocked'
      ? [{ label: `Unblock ${firstName}`, icon: 'lock-open-outline', onPress: () => unblock.mutate(profile.id), confirm: { title: `Unblock ${firstName}?`, message: `${firstName} will be able to find your profile and send you a friend request. They won't be told you unblocked them.`, action: 'Unblock' } }]
      : [
          {
            label: `Block ${firstName}`,
            icon: 'ban-outline',
            destructive: true,
            onPress: () => block.mutate(profile.id),
            confirm: {
              title: `Block ${firstName}?`,
              message: `${firstName} won't be able to find your profile, see your check-ins or send you picks. Blocking also removes them as a friend. They won't be told.`,
              action: 'Block',
            },
          },
        ];
  if (!isSelf && repo.mode === 'supabase') moreOptions.unshift({ label: 'Report account', icon: 'flag-outline', onPress: () => openReport('profile', profile.id) });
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
      <Screen tabs={false} gap={18} style={{ paddingTop: 70 }} {...pull}>
        <View style={{ alignItems: 'center', gap: 8 }}>
          <Avatar initials={initials(profile.displayName)} color={avatarColor(profile.id)} uri={profile.avatarUrl} size={92} />
          <Text style={{ ...display, fontSize: 28, letterSpacing: -0.6, color: colors.text, marginTop: 4 }}>{profile.displayName}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name={profile.isPublic ? 'globe-outline' : 'lock-closed-outline'} size={14} color={colors.muted} />
            <Text style={{ fontSize: 15, color: colors.muted }}>{`@${profile.handle} · ${profile.isPublic ? 'Public' : 'Private'}${profile.city && canSee ? ` · ${profile.city}` : ''}`}</Text>
          </View>
          {profile.bio ? <Text style={{ fontSize: 15, lineHeight: 21, color: colors.text2, textAlign: 'center', paddingHorizontal: 24 }}>{profile.bio}</Text> : null}
          {bday ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="gift-outline" size={15} color={bday.inDays === 0 ? colors.accent : colors.muted} />
              <Text style={{ fontSize: 14, fontWeight: bday.inDays === 0 ? '700' : '500', color: bday.inDays === 0 ? colors.text : colors.muted }}>
                {bday.inDays === 0 ? `Birthday today${bday.turning ? `, turning ${bday.turning}` : ''}` : `Birthday ${birthdayLabel({ month: bday.month, day: bday.day })}`}
              </Text>
            </View>
          ) : null}
          <Actions
            relation={relation}
            profile={profile}
            onRequest={() => request.mutate(profile.id)}
            onAccept={() => accept.mutate(profile.id)}
            onRemove={() => remove.mutate(profile.id)}
            onUnblock={() => unblock.mutate(profile.id)}
          />
        </View>

        {relation === 'blocked' ? (
          <View style={{ backgroundColor: colors.card, borderRadius: 16 }}>
            <EmptyState title={`You blocked ${firstName}`} body="They can't find your profile, see your check-ins or send you picks." />
          </View>
        ) : !canSee ? (
          <View style={{ backgroundColor: colors.card, borderRadius: 16 }}>
            <EmptyState title="This profile is private" body={`Add ${firstName} as a friend to see their Top 10 lists and check-ins.`} />
          </View>
        ) : (
          <>
            <View style={{ flexDirection: 'row', backgroundColor: colors.card, borderRadius: 16, paddingVertical: 14 }}>
              <Stat value={String(view.data.checkinCount)} label="Check-ins" />
              <Stat value={String(view.data.friendCount)} label="Friends" divider onPress={relation === 'self' || relation === 'friend' ? () => router.push(`/friends/${id}`) : undefined} />
              {isSelf ? (
                <Stat value={String(Object.keys(savedMap ?? {}).length)} label="Saved" onPress={() => router.push('/lists')} />
              ) : (
                <Stat value={match !== null ? `${match}%` : taste.data && relation !== 'friend' ? `${taste.data}%` : '-'} label="Vibe match" highlight />
              )}
            </View>

            <VibeTypeCard profile={profile} isSelf={isSelf} />
            {relation === 'friend' ? <VibeMatchCard friend={profile} /> : null}

            <HighlightsCard userId={id} first={relation === 'self' ? 'Your' : `${firstName}'s`} />

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {topCategories.map((c, i) => <Chip key={c.category} label={c.label} active={i === cat} onPress={() => setCat(i)} />)}
            </ScrollView>

            <View>
              <Text style={{ ...display, fontSize: 22, color: colors.text, paddingHorizontal: 4, paddingBottom: 8 }}>{`${first} Top 10 ${topCategories[cat].label}`}</Text>
              {list.isLoading ? (
                <ActivityIndicator color={colors.muted} />
              ) : items.length === 0 ? (
                <View style={{ backgroundColor: colors.card, borderRadius: 16 }}>
                  <EmptyState title="Nothing here yet" body={isSelf ? 'Pick the ten you would recommend to anyone.' : 'No picks in this list yet.'} />
                </View>
              ) : (
                <Animated.View key={cat} entering={FadeIn.duration(250)} style={{ backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden' }}>
                  {items.map((it, i) => (
                    <Animated.View key={it.id} layout={layout}>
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
            </View>

            <View>
              <HistoryList key={`${id}-${category}`} userId={id} category={category} isSelf={isSelf} />
            </View>
          </>
        )}
      </Screen>
      {back}
      {!isSelf ? (
        <PressScale onPress={() => setMenu(true)} accessibilityLabel="More options" style={{ position: 'absolute', top: 54, right: 16, width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill }}>
          <Ionicons name="ellipsis-horizontal" size={20} color={colors.text} />
        </PressScale>
      ) : null}
      <ActionSheet visible={menu} onClose={() => setMenu(false)} header={<SheetHeader profile={profile} />} options={moreOptions} />
    </View>
  );
}

function SheetHeader({ profile }: { profile: Profile }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <Avatar initials={initials(profile.displayName)} color={avatarColor(profile.id)} uri={profile.avatarUrl} size={40} />
      <View>
        <Text style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{profile.displayName}</Text>
        <Text style={{ fontSize: 13, color: colors.muted }}>{`@${profile.handle}`}</Text>
      </View>
    </View>
  );
}

/** Buttons under the name, modelled on Instagram and Facebook: nothing harmful happens in one tap. */
function Actions({ relation, profile, onRequest, onAccept, onRemove, onUnblock }: { relation: Relation; profile: Profile; onRequest: () => void; onAccept: () => void; onRemove: () => void; onUnblock: () => void }) {
  const { colors } = useTheme();
  const [sheet, setSheet] = useState(false);
  const first = profile.displayName.split(' ')[0];

  if (relation === 'self') {
    return (
      <View style={{ marginTop: 6, flexDirection: 'row', gap: 8 }}>
        <PressScale onPress={() => router.push('/edit-profile')} accessibilityRole="button" style={{ minHeight: 38, paddingHorizontal: 18, borderRadius: 10, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill }}>
          <Ionicons name="create-outline" size={16} color={colors.text} />
          <Text style={{ fontSize: 15, fontWeight: '600', color: colors.text }}>Edit profile</Text>
        </PressScale>
        <PressScale onPress={() => router.push('/settings')} accessibilityRole="button" accessibilityLabel="Settings" style={{ minHeight: 38, width: 44, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fill }}>
          <Ionicons name="settings-outline" size={18} color={colors.text} />
        </PressScale>
      </View>
    );
  }

  const btn = (label: string, onPress: () => void, primary = false, icon?: 'chevron-down' | 'person-add' | 'checkmark') => (
    <PressScale key={label} onPress={onPress} accessibilityRole="button" style={{ flex: 1, minHeight: 38, paddingHorizontal: 16, borderRadius: 10, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: primary ? colors.accent : colors.fill }}>
      <Text style={{ fontSize: 15, fontWeight: '600', color: primary ? colors.onAccent : colors.text }}>{label}</Text>
      {icon ? <Ionicons name={icon} size={15} color={primary ? colors.onAccent : colors.text} /> : null}
    </PressScale>
  );

  const friendOptions: SheetOption[] = [
    { label: 'Send a pick', icon: 'paper-plane-outline', onPress: () => router.push({ pathname: '/send', params: { to: profile.id } }) },
    {
      label: 'Unfriend',
      icon: 'person-remove-outline',
      destructive: true,
      onPress: onRemove,
      confirm: { title: `Unfriend ${first}?`, message: `You'll stop seeing each other's check-ins and private Top 10 lists. ${first} won't be told.`, action: 'Unfriend' },
    },
  ];
  const requestedOptions: SheetOption[] = [{ label: 'Cancel friend request', icon: 'close-circle-outline', destructive: true, onPress: onRemove }];

  return (
    <View style={{ flexDirection: 'row', gap: 8, marginTop: 10, alignSelf: 'stretch', paddingHorizontal: 12 }}>
      {relation === 'friend' ? (
        <>
          {btn('Friends', () => setSheet(true), false, 'chevron-down')}
          {btn('Message', () => repo.openDm(profile.id).then((cid) => router.push(`/chats/${cid}`)).catch(() => router.push('/chats')), true)}
          {btn('Blend', () => router.push(`/blend/${profile.id}`))}
        </>
      ) : relation === 'incoming' ? (
        <>
          {btn('Confirm', onAccept, true)}
          {btn('Delete', onRemove)}
        </>
      ) : relation === 'requested' ? (
        btn('Requested', () => setSheet(true), false, 'chevron-down')
      ) : relation === 'blocked' ? (
        btn('Unblock', onUnblock)
      ) : (
        btn('Add friend', onRequest, true, 'person-add')
      )}
      <ActionSheet visible={sheet} onClose={() => setSheet(false)} header={<SheetHeader profile={profile} />} options={relation === 'friend' ? friendOptions : requestedOptions} />
    </View>
  );
}

function TopRow({ item, rank, editing, onUp, onDown, onRemove }: { item: Item; rank: number; editing: boolean; onUp: () => void; onDown: () => void; onRemove: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 16, borderBottomWidth: 0.5, borderBottomColor: colors.sep }}>
      <Text style={{ width: 26, ...display, fontSize: 22, color: colors.link }}>{rank}</Text>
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

function Stat({ value, label, divider, highlight, onPress }: { value: string; label: string; divider?: boolean; highlight?: boolean; onPress?: () => void }) {
  const { colors } = useTheme();
  return (
    <PressScale haptic={false} disabled={!onPress} onPress={onPress} accessibilityRole={onPress ? 'button' : undefined} accessibilityLabel={`${value} ${label}`} style={{ flex: 1, alignItems: 'center', borderLeftWidth: divider ? 0.5 : 0, borderRightWidth: divider ? 0.5 : 0, borderColor: colors.sep }}>
      <Text style={{ ...display, fontSize: 22, color: highlight ? colors.link : colors.text }}>{value}</Text>
      <Text style={{ fontSize: 12, color: onPress ? colors.link : colors.muted }}>{label}</Text>
    </PressScale>
  );
}

/** Dearest friend and plans attended. Hidden when there is nothing yet. */
function HighlightsCard({ userId, first }: { userId: string; first: string }) {
  const { colors } = useTheme();
  const { data } = useHighlights(userId);
  const countries = useHistory(userId, 'country');
  const adventures = useHistory(userId, 'adventure');
  const plans = partyKinds.filter((k) => (data?.plans[k.kind] ?? 0) > 0);
  const flags = [...new Map((countries.data ?? []).map((c) => [c.item.title, COUNTRIES.find((x) => x.name === c.item.title)?.code])).values()];
  const advCount = new Set((adventures.data ?? []).map((c) => c.item.title)).size;
  if (!data || (!data.dearest && plans.length === 0 && flags.length === 0 && advCount === 0)) return null;
  const total = plans.reduce((n, k) => n + (data.plans[k.kind] ?? 0), 0);
  return (
    <View style={{ backgroundColor: colors.card, borderRadius: 16, padding: 14, gap: 12 }}>
      {data.dearest ? (
        <PressScale haptic={false} onPress={() => router.push(`/friend/${data.dearest!.profile.id}`)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View>
            <Avatar initials={initials(data.dearest.profile.displayName)} color={avatarColor(data.dearest.profile.id)} uri={data.dearest.profile.avatarUrl} size={44} />
            <View style={{ position: 'absolute', right: -4, bottom: -4, width: 22, height: 22, borderRadius: 11, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.card }}>
              <Ionicons name="heart" size={11} color={colors.onAccent} />
            </View>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 13, fontWeight: '600', color: colors.muted }}>{`${first} dearest friend`}</Text>
            <Text style={{ fontSize: 17, fontWeight: '800', color: colors.text }}>{data.dearest.profile.displayName}</Text>
            <Text style={{ fontSize: 13, color: colors.text2 }}>{`${data.dearest.times} ${data.dearest.times === 1 ? 'time' : 'times'} together`}</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.muted} />
        </PressScale>
      ) : null}
      {flags.length || advCount ? (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          {flags.length ? (
            <View style={{ flex: 1, padding: 12, borderRadius: 12, backgroundColor: colors.fill, gap: 4 }}>
              <Text style={{ ...display, fontSize: 22, color: colors.text }}>{flags.length}</Text>
              <Text style={{ fontSize: 12, color: colors.muted }}>{flags.length === 1 ? 'country visited' : 'countries visited'}</Text>
              <Text numberOfLines={1} style={{ fontSize: 18 }}>{flags.filter(Boolean).slice(0, 8).map((c) => flagEmoji(c!)).join(' ')}</Text>
            </View>
          ) : null}
          {advCount ? (
            <View style={{ flex: 1, padding: 12, borderRadius: 12, backgroundColor: colors.fill, gap: 4 }}>
              <Text style={{ ...display, fontSize: 22, color: colors.text }}>{advCount}</Text>
              <Text style={{ fontSize: 12, color: colors.muted }}>{advCount === 1 ? 'adventure done' : 'adventures done'}</Text>
              <Text numberOfLines={1} style={{ fontSize: 13, color: colors.text2 }}>{[...new Set((adventures.data ?? []).map((c) => c.item.title))].slice(0, 3).join(', ')}</Text>
            </View>
          ) : null}
        </View>
      ) : null}
      {plans.length ? (
        <View style={{ gap: 8 }}>
          <Text style={{ fontSize: 13, fontWeight: '600', color: colors.muted }}>{`${total} ${total === 1 ? 'plan' : 'plans'} attended`}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {plans.map((k) => (
              <View key={k.kind} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, backgroundColor: colors.fill }}>
                <Ionicons name={k.icon as keyof typeof Ionicons.glyphMap} size={15} color={colors.text} />
                <Text style={{ fontSize: 14, fontWeight: '700', color: colors.text }}>{data.plans[k.kind]}</Text>
                <Text style={{ fontSize: 13, color: colors.muted }}>{(data.plans[k.kind] ?? 0) === 1 ? k.label.toLowerCase() : k.plural}</Text>
              </View>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}
