import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { Text, TextInput } from '@/components/Text';
import { KeyboardSafe } from '@/components/KeyboardSafe';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Poster } from '@/components/Poster';
import { TitlePicker } from '@/components/TitlePicker';
import { Avatar, EmptyState, PressScale, SectionLabel } from '@/components/ui';
import { useFriends, usePartyActions } from '@/hooks/data';
import { DateSheet, PickerField, TimeSheet, dateLabel, sameDay, timeLabel } from '@/components/DatePicker';
import { avatarColor, initials } from '@/lib/format';
import { cachedItem } from '@/lib/cachedItem';
import { repo } from '@/lib/repo';
import { categoryLabel, partyKinds, type Category, type Item, type PartyKind } from '@/lib/types';
import type { Source } from '@/components/TitlePicker';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTheme } from '@/theme';

const SOURCES: Record<PartyKind, Source[]> = {
  watch: [
    { label: 'Watch list', kind: 'list', cats: ['movie', 'tv'], list: 'watch' },
    { label: 'Watched', kind: 'history', cats: ['movie', 'tv'] },
  ],
  dinner: [
    { label: 'Visit list', kind: 'list', cats: ['food'], list: 'visit' },
    { label: 'Been to', kind: 'history', cats: ['food'] },
  ],
  activity: [
    { label: 'Visit list', kind: 'list', cats: ['experience'], list: 'visit' },
    { label: 'Done', kind: 'history', cats: ['experience'] },
  ],
  outing: [
    { label: 'Visit list', kind: 'list', cats: ['place', 'experience', 'food'], list: 'visit' },
    { label: 'Visited', kind: 'history', cats: ['place'] },
  ],
  game: [
    { label: 'Play list', kind: 'list', cats: ['game'], list: 'play' },
    { label: 'Played', kind: 'history', cats: ['game'] },
    { label: 'Places', kind: 'list', cats: ['experience'], list: 'visit' },
  ],
  party: [
    { label: 'Visit list', kind: 'list', cats: ['food', 'experience', 'place'], list: 'visit' },
    { label: 'Watch list', kind: 'list', cats: ['movie', 'tv'], list: 'watch' },
  ],
};
const SEARCH: Record<PartyKind, Category[]> = { watch: ['movie', 'tv'], dinner: ['food'], activity: ['experience'], outing: ['place', 'experience'], game: ['game', 'experience'], party: ['food', 'experience'] };
const PICK_TITLE: Record<PartyKind, string> = { watch: 'Pick a movie or show', dinner: 'Pick a restaurant', activity: 'Pick an activity', outing: 'Pick a place', game: 'Pick a game or venue', party: 'Pick a venue' };
const NAME_HINT: Record<PartyKind, string> = { watch: 'Friday movie night', dinner: 'Dinner at Cafe Simla Times', activity: 'Escape room Saturday', outing: 'Day trip to Kufri', game: 'FIFA night or bowling', party: "Rohan's birthday party" };

function nameFor(kind: PartyKind, it: Item): string {
  switch (kind) {
    case 'watch':
      return `${it.title} night`;
    case 'dinner':
      return `Dinner at ${it.title}`;
    case 'outing':
      return `Outing to ${it.title}`;
    default:
      return it.title;
  }
}

/** Watch party, Dinner, Outing, Activity, Party. */
function KindChips({ value, onChange }: { value: PartyKind; onChange: (k: PartyKind) => void }) {
  const { colors } = useTheme();
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
      {partyKinds.map((k) => {
        const on = k.kind === value;
        return (
          <PressScale key={k.kind} haptic={false} onPress={() => onChange(k.kind)} accessibilityRole="radio" accessibilityState={{ selected: on }} style={{ minHeight: 38, paddingHorizontal: 14, borderRadius: 19, flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderColor: on ? colors.text : colors.sep, backgroundColor: on ? colors.text : 'transparent' }}>
            <Ionicons name={k.icon as keyof typeof Ionicons.glyphMap} size={16} color={on ? colors.bg : colors.text} />
            <Text style={{ fontSize: 15, fontWeight: '600', color: on ? colors.bg : colors.text }}>{k.label}</Text>
          </PressScale>
        );
      })}
    </ScrollView>
  );
}

const WEEKDAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const TIMES: [string, number, number][] = [
  ['4 PM', 16, 0],
  ['6 PM', 18, 0],
  ['7:30 PM', 19, 30],
  ['9 PM', 21, 0],
];

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** The next few useful days: today, tomorrow, and the coming weekend. */
function dayChoices(now = new Date()): [string, Date][] {
  const today = startOfDay(now);
  const out: [string, Date][] = [['Today', today], ['Tomorrow', addDays(today, 1)]];
  for (const target of [6, 0]) {
    let n = (target - today.getDay() + 7) % 7;
    if (n < 2) n += 7;
    const d = addDays(today, n);
    out.push([`${WEEKDAY[d.getDay()]} ${d.getDate()}`, d]);
  }
  return out.sort((a, b) => a[1].getTime() - b[1].getTime());
}

/** Plan a watch party: a title, when, where, and which friends to invite. */
export default function NewParty() {
  const qc = useQueryClient();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ itemId?: string; kind?: PartyKind; invite?: string }>();
  const [kind, setKind] = useState<PartyKind>(partyKinds.some((k) => k.kind === params.kind) ? (params.kind as PartyKind) : 'watch');
  const friends = useFriends();
  const { create } = usePartyActions();

  const [item, setItem] = useState<Item | null>(null);
  const [picking, setPicking] = useState(!params.itemId);
  const [title, setTitle] = useState('');
  const days = dayChoices();
  const [day, setDay] = useState<Date>(days[0][1]);
  const [time, setTime] = useState<[number, number]>([19, 30]);
  const [dateOpen, setDateOpen] = useState(false);
  const [timeOpen, setTimeOpen] = useState(false);
  const [place, setPlace] = useState('');
  const [note, setNote] = useState('');
  const [guests, setGuests] = useState<string[]>(params.invite ? [params.invite] : []);
  const [error, setError] = useState('');
  const [openedAt] = useState(() => Date.now());

  const pick = (it: Item) => {
    setItem(it);
    setTitle(nameFor(kind, it));
    // A restaurant or activity is also the place.
    if ((it.category === 'food' || it.category === 'experience' || it.category === 'place') && !place) setPlace([it.title, it.subtitle?.split(' · ')[1]].filter(Boolean).join(', '));
    setPicking(false);
  };
  // Picking a title for a new kind starts over with that kind's lists.
  const changeKind = (k: PartyKind) => {
    setKind(k);
    if (item) setTitle(nameFor(k, item));
  };

  useEffect(() => {
    if (!params.itemId) return;
    // Coming from a title page, it is already in memory. No need to ask the server again.
    const known = cachedItem(qc, params.itemId);
    const found = known ? Promise.resolve(known) : repo.itemDetails(params.itemId).then((d) => d.item);
    found.then(pick).catch(() => setPicking(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.itemId]);

  // The chosen moment.
  const date = day;
  const t = time;
  const startsAt = date && t ? new Date(date.getFullYear(), date.getMonth(), date.getDate(), t[0], t[1]) : null;
  const past = !!startsAt && startsAt.getTime() < openedAt - 5 * 60000;
  const canSave = !!title.trim() && !!startsAt && !past && guests.length > 0 && !create.isPending;
  const hint = !title.trim() ? 'Give it a name.' : past ? 'That time has passed.' : guests.length === 0 ? 'Invite at least one friend.' : '';

  const save = () => {
    if (!canSave || !startsAt) return;
    setError('');
    create.mutate(
      { kind, item: item ?? undefined, title: title.trim(), place: place.trim() || undefined, startsAt: startsAt.toISOString(), note: note.trim() || undefined, guestIds: guests },
      { onSuccess: () => router.back(), onError: (e) => setError(e.message || 'Could not create it. Try again.') },
    );
  };

  const chip = (label: string, on: boolean, onPress: () => void) => (
    <PressScale key={label} haptic={false} onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: on }} style={{ minHeight: 38, paddingHorizontal: 14, borderRadius: 19, justifyContent: 'center', borderWidth: 1, borderColor: on ? colors.text : colors.sep, backgroundColor: on ? colors.text : 'transparent' }}>
      <Text style={{ fontSize: 15, fontWeight: '600', color: on ? colors.bg : colors.text }}>{label}</Text>
    </PressScale>
  );
  const box = { fontSize: 17, color: colors.text, backgroundColor: colors.card, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12 } as const;

  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <Pressable onPress={() => (picking && item ? setPicking(false) : router.back())} accessibilityRole="button" style={{ minHeight: 44, minWidth: 60, justifyContent: 'center' }}>
        <Text style={{ fontSize: 17, color: colors.link }}>{picking && item ? 'Back' : 'Cancel'}</Text>
      </Pressable>
      <Text style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>{picking ? PICK_TITLE[kind] : 'Make a plan'}</Text>
      {picking ? (
        <Pressable onPress={() => setPicking(false)} accessibilityRole="button" style={{ minHeight: 44, minWidth: 60, alignItems: 'flex-end', justifyContent: 'center' }}>
          <Text style={{ fontSize: 17, color: colors.link }}>Skip</Text>
        </Pressable>
      ) : (
        <Pressable onPress={save} disabled={!canSave} accessibilityRole="button" style={{ minHeight: 44, minWidth: 60, alignItems: 'flex-end', justifyContent: 'center' }}>
          {create.isPending ? <ActivityIndicator color={colors.link} /> : <Text style={{ fontSize: 17, fontWeight: '700', color: canSave ? colors.link : colors.muted }}>Invite</Text>}
        </Pressable>
      )}
    </View>
  );

  return (
    <KeyboardSafe style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: insets.bottom + 40, gap: 18 }}>
        <View style={{ width: 36, height: 5, borderRadius: 3, backgroundColor: colors.sep, alignSelf: 'center' }} />
        {header}

        {picking ? (
          <>
            <KindChips value={kind} onChange={setKind} />
            <TitlePicker key={kind} onPick={pick} sources={SOURCES[kind]} searchCats={SEARCH[kind]} />
          </>
        ) : (
          <>
            <KindChips value={kind} onChange={changeKind} />
            <PressScale onPress={() => setPicking(true)} accessibilityRole="button" accessibilityLabel={item ? `Change title, ${item.title}` : 'Pick a title'} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: 14, padding: 10 }}>
              {item ? <Poster item={item} width={44} height={62} radius={6} /> : null}
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '600', color: colors.text }}>{item ? item.title : 'No title picked'}</Text>
                <Text numberOfLines={1} style={{ fontSize: 13, color: colors.muted }}>{item ? [categoryLabel[item.category], item.subtitle].filter(Boolean).join(' · ') : `Optional. ${PICK_TITLE[kind]} later.`}</Text>
              </View>
              <Text style={{ fontSize: 15, color: colors.link }}>{item ? 'Change' : 'Pick'}</Text>
            </PressScale>

            <View style={{ gap: 8 }}>
              <SectionLabel>Name</SectionLabel>
              <TextInput value={title} onChangeText={setTitle} placeholder={NAME_HINT[kind]} placeholderTextColor={colors.muted} maxLength={120} accessibilityLabel="Party name" style={box} />
            </View>

            <View style={{ gap: 8 }}>
              <SectionLabel>Day</SectionLabel>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {days.map(([label, d]) => chip(label, sameDay(day, d), () => setDay(d)))}
              </View>
              <PickerField label="Day" value={days.some(([, d]) => sameDay(day, d)) ? undefined : dateLabel(day)} placeholder="Pick another date" onPress={() => setDateOpen(true)} />
            </View>

            <View style={{ gap: 8 }}>
              <SectionLabel>Time</SectionLabel>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {TIMES.map(([label, h, m]) => chip(label, time[0] === h && time[1] === m, () => setTime([h, m])))}
              </View>
              <PickerField label="Time" icon="time-outline" value={TIMES.some(([, h, m]) => time[0] === h && time[1] === m) ? undefined : timeLabel(time[0], time[1])} placeholder="Pick another time" onPress={() => setTimeOpen(true)} />
            </View>

            <View style={{ gap: 8 }}>
              <SectionLabel>Where</SectionLabel>
              <TextInput value={place} onChangeText={setPlace} placeholder="My place, PVR Phoenix, or a link" placeholderTextColor={colors.muted} maxLength={200} accessibilityLabel="Place" style={box} />
            </View>

            <View style={{ gap: 8 }}>
              <SectionLabel>Note (optional)</SectionLabel>
              <TextInput value={note} onChangeText={setNote} placeholder="Bring snacks" placeholderTextColor={colors.muted} maxLength={300} multiline accessibilityLabel="Note" style={[box, { minHeight: 70, textAlignVertical: 'top' }]} />
            </View>

            <View style={{ gap: 8 }}>
              <SectionLabel>{`Invite${guests.length ? ` · ${guests.length}` : ''}`}</SectionLabel>
              {(friends.data?.length ?? 0) === 0 ? (
                <EmptyState title="No friends yet" body="Add friends from Search to invite them." />
              ) : (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', rowGap: 14 }}>
                  {friends.data!.map((f) => {
                    const on = guests.includes(f.id);
                    return (
                      <PressScale key={f.id} haptic={false} onPress={() => setGuests((g) => (on ? g.filter((x) => x !== f.id) : [...g, f.id]))} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`Invite ${f.displayName}`} style={{ width: '25%', alignItems: 'center', gap: 4 }}>
                        <View style={{ borderRadius: 30, borderWidth: 3, borderColor: on ? colors.accent : 'transparent', padding: 2 }}>
                          <Avatar initials={initials(f.displayName)} color={avatarColor(f.id)} uri={f.avatarUrl} size={48} />
                        </View>
                        <Text numberOfLines={1} style={{ fontSize: 12, fontWeight: on ? '700' : '500', color: on ? colors.text : colors.muted }}>{f.displayName.split(' ')[0]}</Text>
                      </PressScale>
                    );
                  })}
                </View>
              )}
            </View>

            {hint ? <Text style={{ fontSize: 14, color: colors.muted, textAlign: 'center' }}>{hint}</Text> : null}
            {error ? <Text style={{ fontSize: 14, color: colors.accent, textAlign: 'center' }}>{error}</Text> : null}
            <PressScale onPress={save} disabled={!canSave} accessibilityRole="button" style={{ minHeight: 50, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: canSave ? colors.text : colors.fill }}>
              <Text style={{ fontSize: 17, fontWeight: '800', color: canSave ? colors.bg : colors.muted }}>{guests.length > 1 ? `Invite ${guests.length} friends` : 'Send invite'}</Text>
            </PressScale>
          </>
        )}
      </ScrollView>
      <DateSheet visible={dateOpen} onClose={() => setDateOpen(false)} value={day} min={new Date()} title="Pick a day" onPick={(d) => setDay(d)} />
      <TimeSheet visible={timeOpen} onClose={() => setTimeOpen(false)} value={time} title="Pick a time" onPick={(h, m) => setTime([h, m])} />
    </KeyboardSafe>
  );
}
