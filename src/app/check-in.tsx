import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Poster } from '@/components/Poster';
import { Avatar, PressScale, SectionLabel, Segmented, Separator, usePop } from '@/components/ui';
import { useAuth } from '@/state/auth';
import { useFriends, useMediaSearch, usePostCheckIn } from '@/hooks/data';
import { avatarColor, initials } from '@/lib/format';
import { repo } from '@/lib/repo';
import { categoryLabel, type Category, type Item } from '@/lib/types';
import { useTheme, verdictLabel, verdicts, type Verdict } from '@/theme';

const KINDS: { label: string; categories: Category[]; hint: string }[] = [
  { label: 'Watched', categories: ['movie', 'tv'], hint: 'Search a movie or show' },
  { label: 'Read', categories: ['book'], hint: 'Search a book' },
  { label: 'Played', categories: ['game'], hint: 'Search a game' },
  { label: 'Visited', categories: ['place', 'experience'], hint: 'Search a place' },
];

export default function CheckInSheet() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ itemId?: string; promptId?: string; to?: string }>();
  const [kind, setKind] = useState(0);
  const [item, setItem] = useState<Item | null>(null);
  const [q, setQ] = useState('');
  const [verdict, setVerdict] = useState<Verdict>('loved');
  const [note, setNote] = useState('');
  const [isPublic, setPublic] = useState(false);
  const [to, setTo] = useState<string[]>(params.to ? [params.to] : []);
  const [error, setError] = useState('');
  const results = useMediaSearch(item ? '' : q, KINDS[kind].categories);
  const friends = useFriends();
  const post = usePostCheckIn();
  const { profile } = useAuth();
  const canPublic = !!profile?.isPublic;

  useEffect(() => {
    if (!params.itemId) return;
    repo.itemDetails(params.itemId).then((d) => {
      setItem(d.item);
      const i = KINDS.findIndex((k) => k.categories.includes(d.item.category));
      if (i >= 0) setKind(i);
    }).catch(() => {});
  }, [params.itemId]);

  const submit = () => {
    if (!item) return;
    setError('');
    post.mutate(
      { item, verdict, note: note.trim() || undefined, visibility: isPublic && canPublic ? 'public' : 'friends', recommendTo: to, promptId: params.promptId },
      { onSuccess: () => router.back(), onError: (e) => setError(e instanceof Error ? e.message : 'Could not post. Try again.') },
    );
  };

  return (
    <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: insets.bottom + 30, gap: 18 }}>
      <View style={{ width: 36, height: 5, borderRadius: 3, backgroundColor: colors.sep, alignSelf: 'center' }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable onPress={() => router.back()} style={{ minHeight: 44, justifyContent: 'center' }}><Text style={{ fontSize: 17, color: colors.link }}>Cancel</Text></Pressable>
        <Text style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>Check In</Text>
        <Pressable onPress={submit} disabled={!item || post.isPending} style={{ minHeight: 44, justifyContent: 'center', opacity: item ? 1 : 0.4 }}>
          {post.isPending ? <ActivityIndicator color={colors.link} /> : <Text style={{ fontSize: 17, fontWeight: '600', color: colors.link }}>Post</Text>}
        </Pressable>
      </View>

      {!item ? <Segmented options={KINDS.map((k) => k.label)} value={kind} onChange={(i) => { setKind(i); setQ(''); }} /> : null}

      {item ? (
        <Animated.View key={item.id} entering={FadeIn.duration(250)}>
          <PressScale onPress={() => setItem(null)} style={{ backgroundColor: colors.card, borderRadius: 14, padding: 12, flexDirection: 'row', gap: 12, alignItems: 'center' }}>
            <Poster item={item} width={52} height={72} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 17, fontWeight: '600', color: colors.text }}>{item.title}</Text>
              <Text style={{ fontSize: 13, color: colors.muted, marginTop: 3 }}>{[categoryLabel[item.category], item.subtitle].filter(Boolean).join(' · ')}</Text>
            </View>
            <Text style={{ fontSize: 15, color: colors.link }}>Change</Text>
          </PressScale>
        </Animated.View>
      ) : (
        <View style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.fill, borderRadius: 12, paddingHorizontal: 12, height: 44 }}>
            <Ionicons name="search" size={17} color={colors.muted} />
            <TextInput value={q} onChangeText={setQ} placeholder={KINDS[kind].hint} placeholderTextColor={colors.muted} autoFocus autoCorrect={false} style={{ flex: 1, fontSize: 17, color: colors.text }} />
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
          ) : q.trim().length >= 2 && !results.isFetching ? (
            <Text style={{ color: colors.muted, fontSize: 14, textAlign: 'center' }}>No matches.</Text>
          ) : null}
        </View>
      )}

      {item ? (
        <>
          <View>
            <SectionLabel>Your verdict</SectionLabel>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {verdicts.map((v) => <VerdictButton key={v} v={v} selected={v === verdict} onPress={() => setVerdict(v)} />)}
            </View>
          </View>

          <View style={{ backgroundColor: colors.card, borderRadius: 14, overflow: 'hidden' }}>
            <TextInput value={note} onChangeText={setNote} placeholder="Add a note for your friends" placeholderTextColor={colors.muted} multiline accessibilityLabel="Note" style={{ minHeight: 64, paddingHorizontal: 16, paddingTop: 14, fontSize: 17, color: colors.text }} />
            <Separator />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, minHeight: 48 }}>
              <Text style={{ fontSize: 17, color: colors.text }}>Share publicly</Text>
              <Switch disabled={!canPublic} value={isPublic && canPublic} onValueChange={setPublic} trackColor={{ true: colors.accent }} accessibilityLabel="Share publicly" />
            </View>
          </View>
          <Text style={{ fontSize: 13, color: colors.muted, paddingHorizontal: 16, marginTop: -10 }}>
            {!canPublic ? 'Your profile is private, so only friends see this. Change it in Settings.' : isPublic ? 'Anyone can see this on your public profile.' : 'Only your friends see this check-in.'}
          </Text>

          {(friends.data?.length ?? 0) > 0 ? (
            <View>
              <SectionLabel>Recommend to</SectionLabel>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14, paddingHorizontal: 16 }}>
                {friends.data!.map((f) => {
                  const on = to.includes(f.id);
                  return (
                    <PressScale key={f.id} onPress={() => setTo((t) => (on ? t.filter((x) => x !== f.id) : [...t, f.id]))} accessibilityRole="checkbox" accessibilityState={{ checked: on }} style={{ alignItems: 'center', gap: 4, width: 64 }}>
                      <View style={{ borderRadius: 30, borderWidth: 3, borderColor: on ? colors.accent : 'transparent', padding: 2 }}>
                        <Avatar initials={initials(f.displayName)} color={avatarColor(f.id)} size={46} />
                      </View>
                      <Text numberOfLines={1} style={{ fontSize: 12, color: on ? colors.text : colors.muted }}>{f.displayName.split(' ')[0]}</Text>
                    </PressScale>
                  );
                })}
              </ScrollView>
            </View>
          ) : null}
          {error ? <Text style={{ color: colors.accent, fontSize: 14, textAlign: 'center' }}>{error}</Text> : null}
        </>
      ) : null}
    </ScrollView>
  );
}

function VerdictButton({ v, selected, onPress }: { v: Verdict; selected: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  const pop = usePop(selected);
  return (
    <Animated.View style={[{ width: '48%' }, selected ? pop : null]}>
      <PressScale onPress={onPress} accessibilityRole="radio" accessibilityState={{ selected }} style={{ minHeight: 56, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: selected ? colors.verdictSolid[v] : colors.card }}>
        <Text style={{ fontSize: 17, fontWeight: '600', color: selected ? '#FFFFFF' : colors.text }}>{verdictLabel[v]}</Text>
      </PressScale>
    </Animated.View>
  );
}
