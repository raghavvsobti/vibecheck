import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import * as Haptics from 'expo-haptics';
import { ActivityIndicator, Platform, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CheckInDetails, type Details } from '@/components/CheckInDetails';
import { Aurora } from '@/components/fx/Aurora';
import { Burst } from '@/components/fx/Burst';
import { Poster } from '@/components/Poster';
import { DUR, ease, fade } from '@/theme/motion';
import { Avatar, Chip, PressScale, SectionLabel, Separator, usePop } from '@/components/ui';
import { useAuth } from '@/state/auth';
import { useDeleteCheckIn, useFriends, useNear, useMediaSearch, usePostCheckIn, useTrending, useUpdateCheckIn } from '@/hooks/data';
import { ActionSheet } from '@/components/ActionSheet';
import { WhenWith, type WhenWithValue } from '@/components/WhenWith';
import { AddCustom } from '@/components/AddCustom';
import { NearBar } from '@/components/NearBar';
import { Bone } from '@/components/Skeleton';
import { SwipePager } from '@/components/SwipePager';
import { avatarColor, initials } from '@/lib/format';
import { repo } from '@/lib/repo';
import { categoryLabel, type Category, type Item } from '@/lib/types';
import { useTheme, verdictLabel, verdicts, type Verdict } from '@/theme';

const KINDS: { label: string; categories: Category[]; hint: string }[] = [
  { label: 'Movies & TV', categories: ['movie', 'tv'], hint: 'Search a movie or show' },
  { label: 'Books', categories: ['book'], hint: 'Search a book' },
  { label: 'Games', categories: ['game'], hint: 'Search a game' },
  { label: 'Places', categories: ['place'], hint: 'Search a city, landmark or place' },
  { label: 'Countries', categories: ['country'], hint: 'Search a country, like Thailand or UAE' },
  { label: 'Food', categories: ['food'], hint: 'Restaurant, cafe or dish, like biryani' },
  { label: 'Activities', categories: ['experience'], hint: 'Escape room, water park, bowling' },
  { label: 'Adventure', categories: ['adventure'], hint: 'Skydiving, rafting, bungee, trek' },
];

/** One-tap searches for Food and Activities: [label, icon, what to search]. */
const QUICK: Record<'food' | 'fun', [string, keyof typeof Ionicons.glyphMap, string][]> = {
  food: [
    ['Restaurants', 'restaurant-outline', 'restaurant'],
    ['Cafes', 'cafe-outline', 'cafe'],
    ['Bakeries', 'pizza-outline', 'bakery'],
    ['Desserts', 'ice-cream-outline', 'ice cream'],
    ['Bars', 'wine-outline', 'bar'],
  ],
  fun: [
    ['Escape rooms', 'key-outline', 'escape room'],
    ['Water parks', 'water-outline', 'water park'],
    ['Theme parks', 'happy-outline', 'theme park'],
    ['Bowling', 'bowling-ball-outline', 'bowling'],
    ['Arcades', 'game-controller-outline', 'arcade'],
    ['Zoos', 'paw-outline', 'zoo'],
  ],
};

export default function CheckInSheet() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ itemId?: string; promptId?: string; to?: string; editId?: string }>();
  const editing = !!params.editId;
  const [loadingEdit, setLoadingEdit] = useState(editing);
  const [whenWith, setWhenWith] = useState<WhenWithValue>({ withIds: [] });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [kind, setKindRaw] = useState(0);
  const [item, setItem] = useState<Item | null>(null);
  const [q, setQ] = useState('');
  const [verdict, setVerdict] = useState<Verdict>('loved');
  const [note, setNote] = useState('');
  const [isPublic, setPublic] = useState(false);
  const [inFeed, setInFeed] = useState(true);
  const [notify, setNotify] = useState(false);
  const [details, setDetails] = useState<Details>({});
  const [to, setTo] = useState<string[]>(params.to ? [params.to] : []);
  const [error, setError] = useState('');
  const results = useMediaSearch(item ? '' : q, KINDS[kind].categories);
  const setKind = useCallback((i: number) => {
    setKindRaw(i);
    setQ('');
  }, []);
  const searching = q.trim().length >= 2;
  const local = KINDS[kind].categories.some((c) => c === 'food' || c === 'experience');
  const near = useNear();
  const friends = useFriends();
  const post = usePostCheckIn();
  const [checked, setChecked] = useState(false);
  const update = useUpdateCheckIn();
  const del = useDeleteCheckIn();
  const busy = post.isPending || update.isPending;
  const { profile } = useAuth();
  const canPublic = !!profile?.isPublic;

  useEffect(() => {
    if (!params.itemId) return;
    repo.itemDetails(params.itemId).then((d) => {
      setItem(d.item);
      const i = KINDS.findIndex((k) => k.categories.includes(d.item.category));
      if (i >= 0) setKindRaw(i);
    }).catch(() => {});
  }, [params.itemId]);

  // Editing: load your saved check-in and fill the form.
  useEffect(() => {
    if (!params.editId) return;
    repo
      .getCheckIn(params.editId)
      .then((c) => {
        if (!c) {
          setError('This check-in is gone.');
          return;
        }
        setItem(c.item);
        setVerdict(c.verdict);
        setNote(c.note ?? '');
        setPublic(c.visibility === 'public');
        setInFeed(c.inFeed !== false);
        setDetails({ inTheatre: c.inTheatre, platform: c.platform, bookFormat: c.bookFormat });
        setWhenWith({ doneOn: c.doneOn, withIds: c.withIds ?? [], withText: c.withText });
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load it.'))
      .finally(() => setLoadingEdit(false));
  }, [params.editId]);

  const submit = () => {
    if (!item) return;
    setError('');
    const input = {
      item,
      verdict,
      note: note.trim() || undefined,
      visibility: (isPublic && canPublic ? 'public' : 'friends') as 'public' | 'friends',
      recommendTo: editing ? [] : to,
      promptId: params.promptId,
      inFeed,
      notify: !editing && notify && inFeed,
      doneOn: whenWith.doneOn,
      withIds: whenWith.withIds,
      withText: whenWith.withText,
      ...details,
    };
    const onError = (e: Error) => setError(e.message || 'Could not save. Try again.');
    if (params.editId) update.mutate({ id: params.editId, input }, { onSuccess: () => router.back(), onError });
    else
      post.mutate(input, {
        onError,
        onSuccess: () => {
          if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          setChecked(true);
          setTimeout(() => router.back(), 1500);
        },
      });
  };

  if (checked && item) {
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center', gap: 14, paddingHorizontal: 32 }}>
        <Aurora strength={0.7} />
        <Burst color={colors.verdictSolid[verdict]} />
        <Animated.View entering={ZoomIn.duration(DUR.slow).easing(ease)} style={{ width: 96, height: 96, borderRadius: 30, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', shadowColor: colors.accent, shadowOpacity: 0.8, shadowRadius: 24, shadowOffset: { width: 0, height: 0 }, elevation: 12 }}>
          <Ionicons name="checkmark-sharp" size={62} color={colors.onAccent} />
        </Animated.View>
        <Animated.Text entering={fade(160)} style={{ fontSize: 30, fontWeight: '900', letterSpacing: -0.8, color: colors.text }}>Vibe checked</Animated.Text>
        <Animated.Text entering={fade(260)} numberOfLines={2} style={{ fontSize: 17, fontWeight: '600', color: colors.text2, textAlign: 'center' }}>{`${item.title} · ${verdictLabel[verdict]}`}</Animated.Text>
      </View>
    );
  }

  return (
    <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: insets.bottom + 30, gap: 18 }}>
      <View style={{ width: 36, height: 5, borderRadius: 3, backgroundColor: colors.sep, alignSelf: 'center' }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable onPress={() => router.back()} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ fontSize: 17, color: colors.link }}>Cancel</Text></Pressable>
        <Text style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>{editing ? 'Edit check-in' : 'Check In'}</Text>
        <Pressable onPress={submit} disabled={!item || busy} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center', opacity: item ? 1 : 0.4 }}>
          {busy ? <ActivityIndicator color={colors.link} /> : <Text style={{ fontSize: 17, fontWeight: '600', color: colors.link }}>{editing ? 'Save' : 'Post'}</Text>}
        </Pressable>
      </View>

      {loadingEdit ? <ActivityIndicator color={colors.muted} style={{ marginTop: 40 }} /> : null}
      {!item && !editing ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {KINDS.map((k, i) => <Chip key={k.label} label={k.label} active={i === kind} onPress={() => setKind(i)} />)}
        </ScrollView>
      ) : null}
      {!item && !editing && local ? <NearBar /> : null}
      {!item && !editing && local ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {QUICK[KINDS[kind].categories[0] === 'food' ? 'food' : 'fun'].map(([label, icon, query]) => (
            <PressScale key={label} haptic={false} onPress={() => setQ(query)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: q === query ? colors.text : colors.card }}>
              <Ionicons name={icon} size={15} color={q === query ? colors.bg : colors.text2} />
              <Text style={{ fontSize: 14, fontWeight: '600', color: q === query ? colors.bg : colors.text }}>{label}</Text>
            </PressScale>
          ))}
        </ScrollView>
      ) : null}

      {item ? (
        <Animated.View key={item.id} entering={FadeIn.duration(250)}>
          <PressScale disabled={editing} onPress={() => { setItem(null); setDetails({}); }} style={{ backgroundColor: colors.card, borderRadius: 14, padding: 12, flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <Poster item={item} width={52} height={72} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>{item.title}</Text>
              <Text style={{ fontSize: 13, color: colors.muted, marginTop: 3 }}>{[categoryLabel[item.category], item.subtitle].filter(Boolean).join(' · ')}</Text>
            </View>
            {editing ? null : <Text style={{ fontSize: 15, color: colors.link }}>Change</Text>}
          </PressScale>
        </Animated.View>
      ) : editing ? null : (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.fill, borderRadius: 12, paddingHorizontal: 12, height: 44 }}>
            <Ionicons name="search" size={17} color={colors.muted} />
            <TextInput value={q} onChangeText={setQ} placeholder={KINDS[kind].hint} placeholderTextColor={colors.muted} autoCorrect={false} style={{ flex: 1, fontSize: 17, color: colors.text }} />
            {results.isFetching ? <ActivityIndicator size="small" color={colors.muted} /> : null}
          </View>
          {(results.data ?? []).length > 0 ? (
            <View style={{ backgroundColor: colors.card, borderRadius: 14, overflow: 'hidden' }}>
              {results.data!.slice(0, 8).map((it) => (
                <PressScale key={it.id} onPress={() => setItem(it)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, paddingHorizontal: 14, borderBottomWidth: 0.5, borderBottomColor: colors.sep }}>
                  <Poster item={it} width={36} height={50} radius={5} />
                  <View style={{ flex: 1 }}>
                    <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{it.title}</Text>
                    {it.subtitle ? <Text numberOfLines={1} style={{ fontSize: 13, color: colors.muted }}>{it.subtitle}</Text> : null}
                  </View>
                </PressScale>
              ))}
            </View>
          ) : searching && !results.isFetching && !local ? (
            <Text style={{ color: colors.muted, fontSize: 14, textAlign: 'center' }}>No matches.</Text>
          ) : null}
          {searching && !results.isFetching && (local || KINDS[kind].categories[0] === 'adventure') ? <AddCustom q={q} category={KINDS[kind].categories[0]} near={near?.label} onAdded={setItem} /> : null}

          {!searching ? (
            <View style={{ marginHorizontal: -16 }}>
              <SwipePager count={KINDS.length} index={kind} onIndexChange={setKind} renderPage={(i) => <TrendingGrid kind={i} onPick={setItem} />} placeholder={<View style={{ paddingHorizontal: 16, paddingTop: 30 }}><TilesSkeleton /></View>} />
            </View>
          ) : null}
        </View>
      )}

      {item ? (
        <>
          <View>
            <SectionLabel>How was the vibe?</SectionLabel>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {verdicts.map((v) => <VerdictButton key={v} v={v} selected={v === verdict} onPress={() => setVerdict(v)} />)}
            </View>
          </View>

          <CheckInDetails key={item.id} item={item} value={details} onChange={setDetails} />

          <WhenWith key={`ww-${loadingEdit}`} value={whenWith} onChange={setWhenWith} friends={friends.data ?? []} />

          <View style={{ backgroundColor: colors.card, borderRadius: 14, overflow: 'hidden' }}>
            <TextInput value={note} onChangeText={setNote} placeholder="Add a note for your friends" placeholderTextColor={colors.muted} multiline accessibilityLabel="Note" style={{ minHeight: 64, paddingHorizontal: 16, paddingTop: 14, fontSize: 17, color: colors.text }} />
            <Separator />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, minHeight: 48 }}>
              <Text style={{ fontSize: 17, color: colors.text }}>Share publicly</Text>
              <Switch disabled={!canPublic} value={isPublic && canPublic} onValueChange={setPublic} trackColor={{ true: colors.accent }} accessibilityLabel="Share publicly" />
            </View>
            <Separator />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 56, paddingVertical: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 17, color: colors.text }}>Show in Feed</Text>
                <Text style={{ fontSize: 13, color: colors.muted }}>{inFeed ? 'Friends see it in their Feed.' : 'Only in your history and profile.'}</Text>
              </View>
              <Switch value={inFeed} onValueChange={(v) => { setInFeed(v); if (!v) setNotify(false); }} trackColor={{ true: colors.accent }} accessibilityLabel="Show in Feed" />
            </View>
            <Separator />
            {editing ? null : <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, minHeight: 56, paddingVertical: 8, opacity: inFeed ? 1 : 0.5 }}>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 17, color: colors.text }}>Notify friends</Text>
                <Text style={{ fontSize: 13, color: colors.muted }}>{notify ? 'Friends get an alert in Activity.' : 'No alert. It just shows in the Feed.'}</Text>
              </View>
              <Switch value={notify && inFeed} disabled={!inFeed} onValueChange={setNotify} trackColor={{ true: colors.accent }} accessibilityLabel="Notify friends" />
            </View>}
          </View>
          <Text style={{ fontSize: 13, color: colors.muted, paddingHorizontal: 16, marginTop: -10 }}>
            {!canPublic ? 'Your profile is private, so only friends see this. Change it in Settings.' : isPublic ? 'Anyone can see this on your public profile.' : 'Only your friends see this check-in.'}
          </Text>

          {!editing && (friends.data?.length ?? 0) > 0 ? (
            <View>
              <SectionLabel>Recommend to</SectionLabel>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingHorizontal: 16 }}>
                {friends.data!.map((f) => {
                  const on = to.includes(f.id);
                  return (
                    <PressScale key={f.id} onPress={() => setTo((t) => (on ? t.filter((x) => x !== f.id) : [...t, f.id]))} accessibilityRole="checkbox" accessibilityState={{ checked: on }} style={{ alignItems: 'center', gap: 4, width: 64 }}>
                      <View style={{ borderRadius: 30, borderWidth: 3, borderColor: on ? colors.accent : 'transparent', padding: 2 }}>
                        <Avatar initials={initials(f.displayName)} color={avatarColor(f.id)} uri={f.avatarUrl} size={46} />
                      </View>
                      <Text numberOfLines={1} style={{ fontSize: 12, color: on ? colors.text : colors.muted }}>{f.displayName.split(' ')[0]}</Text>
                    </PressScale>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}
          {error ? <Text style={{ color: colors.accent, fontSize: 14, textAlign: 'center' }}>{error}</Text> : null}
          {editing ? (
            <PressScale onPress={() => setConfirmDelete(true)} accessibilityRole="button" style={{ minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.card }}>
              <Text style={{ fontSize: 17, fontWeight: '600', color: colors.accent }}>Delete check-in</Text>
            </PressScale>
          ) : null}
          <ActionSheet
            visible={confirmDelete}
            onClose={() => setConfirmDelete(false)}
            options={[
              {
                label: 'Delete check-in',
                icon: 'trash-outline',
                destructive: true,
                confirm: { title: 'Delete this check-in?', message: 'It leaves your history, Feed and profile. This cannot be undone.', action: 'Delete' },
                onPress: () => params.editId && del.mutate(params.editId, { onSuccess: () => router.back(), onError: (e) => setError(e.message) }),
              },
            ]}
          />
        </>
      ) : null}
    </ScrollView>
  );
}

const VERDICT_ICON: Record<Verdict, keyof typeof Ionicons.glyphMap> = { loved: 'heart', liked: 'thumbs-up', timepass: 'time', skip: 'close-circle' };

function VerdictButton({ v, selected, onPress }: { v: Verdict; selected: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const pop = usePop(selected);
  return (
    <Animated.View style={[{ width: '48%' }, selected ? pop : null]}>
      <PressScale
        onPress={onPress}
        accessibilityRole="radio"
        accessibilityState={{ selected }}
        style={{ minHeight: 58, borderRadius: 16, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? colors.verdictSolid[v] : colors.card, borderWidth: 1, borderColor: selected ? colors.verdictSolid[v] : colors.sep, shadowColor: colors.verdictSolid[v], shadowOpacity: selected ? 0.7 : 0, shadowRadius: 14, shadowOffset: { width: 0, height: 0 }, elevation: selected ? 8 : 0 }}
      >
        <Ionicons name={VERDICT_ICON[v]} size={19} color={selected ? '#FFFFFF' : colors.verdictFg[v]} />
        <Text style={{ fontSize: 17, fontWeight: '700', color: selected ? '#FFFFFF' : colors.text }}>{verdictLabel[v]}</Text>
      </PressScale>
    </Animated.View>
  );
}

function TrendingGrid({ kind, onPick }: { kind: number; onPick: (it: Item) => void }) {
  const { colors } = useTheme();
  const trending = useTrending(KINDS[kind].categories);
  const name = ['movies and TV', 'books', 'games', 'places', 'countries', 'food near you', 'things to do near you', 'adventures'][kind];
  const local = KINDS[kind].categories.some((c) => c === 'food' || c === 'experience');
  const near = useNear();
  if (local) {
    // OpenStreetMap has no photos, so places near you show as a list.
    return (
      <View style={{ gap: 10, paddingHorizontal: 16, minHeight: 520 }}>
        <SectionLabel>{near ? `Popular ${name}` : 'Set your city above'}</SectionLabel>
        {trending.isLoading ? (
          <TilesSkeleton />
        ) : (trending.data ?? []).length === 0 ? (
          <Text style={{ color: colors.muted, fontSize: 14, textAlign: 'center', paddingVertical: 20 }}>{near ? 'Nothing found nearby. Search above, or add your own.' : 'Pick your city to see places near you.'}</Text>
        ) : (
          <View style={{ backgroundColor: colors.card, borderRadius: 14, overflow: 'hidden' }}>
            {(trending.data ?? []).slice(0, 20).map((it, i) => (
              <PressScale key={it.id} onPress={() => onPick(it)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, paddingHorizontal: 14, borderTopWidth: i ? 0.5 : 0, borderTopColor: colors.sep }}>
                <Poster item={it} width={48} height={48} radius={12} />
                <View style={{ flex: 1 }}>
                  <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{it.title}</Text>
                  {it.subtitle ? <Text numberOfLines={1} style={{ fontSize: 13, color: colors.muted }}>{it.subtitle}</Text> : null}
                </View>
              </PressScale>
            ))}
          </View>
        )}
        <Text style={{ fontSize: 12, color: colors.muted, textAlign: 'center' }}>Places from OpenStreetMap</Text>
      </View>
    );
  }
  return (
    <View style={{ gap: 10, paddingHorizontal: 16, minHeight: 520 }}>
      <SectionLabel>{`Trending ${name}`}</SectionLabel>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {trending.isLoading
          ? <TilesSkeleton />
          : (trending.data ?? []).slice(0, 18).map((it) => (
              <PressScale key={it.id} onPress={() => onPick(it)} accessibilityRole="button" accessibilityLabel={it.title} style={{ width: '31.2%', gap: 5 }}>
                <View style={{ aspectRatio: 2 / 3, borderRadius: 10, overflow: 'hidden' }}>
                  <Poster item={it} width="100%" height="100%" radius={10} />
                </View>
                <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: '600', color: colors.text }}>{it.title}</Text>
              </PressScale>
            ))}
      </View>
      {!trending.isLoading && (trending.data ?? []).length === 0 ? (
        <Text style={{ color: colors.muted, fontSize: 14, textAlign: 'center', paddingVertical: 20 }}>Nothing trending right now. Search above.</Text>
      ) : null}
      <Text style={{ fontSize: 12, color: colors.muted, textAlign: 'center' }}>Swipe left or right for other types</Text>
    </View>
  );
}

function TilesSkeleton() {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, width: '100%' }}>
      {Array.from({ length: 9 }, (_, i) => (
        <View key={i} style={{ width: '31.2%', gap: 6 }}>
          <View style={{ aspectRatio: 2 / 3 }}>
            <Bone h={0} r={10} style={{ flex: 1, height: undefined }} />
          </View>
          <Bone w="70%" h={10} />
        </View>
      ))}
    </View>
  );
}
