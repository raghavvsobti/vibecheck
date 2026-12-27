import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { Text } from '@/components/Text';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { BirthdaysSection } from '@/components/Birthdays';
import { NoticeCard } from '@/components/Notices';
import { PartiesSection } from '@/components/Parties';
import { Poster } from '@/components/Poster';
import { RowsSkeleton } from '@/components/Skeleton';
import { Screen } from '@/components/Screen';
import { Avatar, EmptyState, PressScale, SectionLabel, Separator } from '@/components/ui';
import { useActivity, useFriendBirthdays, useDismissPrompt, useFriendActions, usePostCheckIn, useWatchPrompts } from '@/hooks/data';
import { useRefresh } from '@/hooks/refresh';
import { upcoming } from '@/lib/birthdays';
import { avatarColor, initials, timeAgo } from '@/lib/format';
import type { ActivityEvent, WatchPrompt } from '@/lib/types';
import { fade, layout } from '@/theme/motion';
import { display, useTheme, verdictLabel, verdicts, type Verdict } from '@/theme';

const providerLabel: Record<string, string> = { netflix: 'Netflix', prime: 'Prime Video', trakt: 'Trakt', other: 'your history' };

export default function Activity() {
  const { colors } = useTheme();
  const prompts = useWatchPrompts();
  const events = useActivity();
  const pull = useRefresh('prompts', 'activity', 'birthdays', 'parties');
  const first = prompts.data?.[0];
  const rest = (prompts.data?.length ?? 1) - 1;
  const loading = prompts.isLoading || events.isLoading;
  const birthdays = upcoming(useFriendBirthdays().data ?? [], 7);
  const empty = !loading && !first && (events.data?.length ?? 0) === 0 && birthdays.length === 0;

  return (
    <Screen title="Activity"
      {...pull}
    >
      <NoticeCard />
      <BirthdaysSection />
      <PartiesSection />
      {loading ? <RowsSkeleton count={4} round /> : null}
      {first ? (
        <View>
          <PromptCard key={first.id} prompt={first} />
          {rest > 0 ? (
            <Text style={{ fontSize: 13, color: colors.muted, paddingHorizontal: 8, paddingTop: 8 }}>{`${rest} more to rate after this one.`}</Text>
          ) : null}
        </View>
      ) : null}
      {(events.data?.length ?? 0) > 0 ? (
        <View>
          <SectionLabel>Recent</SectionLabel>
          <View style={{ backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden' }}>
            {events.data!.map((e, i) => (
              <View key={e.id}>
                {i > 0 ? <Separator /> : null}
                <EventRow event={e} />
              </View>
            ))}
          </View>
        </View>
      ) : null}
      {empty ? <EmptyState title="All caught up" body="Friend picks and watch prompts show up here. Import your Netflix history in Settings." /> : null}
    </Screen>
  );
}

function PromptCard({ prompt }: { prompt: WatchPrompt }) {
  const { colors } = useTheme();
  const post = usePostCheckIn();
  const dismiss = useDismissPrompt();
  const qc = useQueryClient();
  const [choice, setChoice] = useState<Verdict | null>(null);

  const pick = (v: Verdict) => {
    setChoice(v);
    post.mutate(
      { item: prompt.item, verdict: v, visibility: 'friends', recommendTo: [], promptId: prompt.id },
      {
        onSuccess: () => setTimeout(() => qc.invalidateQueries({ queryKey: ['prompts'] }), 1600),
        onError: () => setChoice(null),
      },
    );
  };

  return (
    <Animated.View layout={layout} style={{ backgroundColor: colors.card, borderRadius: 22, overflow: 'hidden' }}>
      <View>
        <Poster item={prompt.item} height={150} radius={0} backdrop />
        <View style={{ position: 'absolute', left: 14, top: 12, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, backgroundColor: 'rgba(0,0,0,0.55)' }}>
          <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '600' }}>{`From ${providerLabel[prompt.provider] ?? 'your history'}`}</Text>
        </View>
      </View>
      <View style={{ padding: 16, gap: 12 }}>
        {choice === null ? (
          <Animated.View key="ask" entering={FadeIn} exiting={FadeOut} style={{ gap: 12 }}>
            <Text style={{ ...display, fontSize: 20, lineHeight: 25, color: colors.text }}>{`You finished watching ${prompt.item.title}. How was it?`}</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {verdicts.map((v) => (
                <PressScale key={v} onPress={() => pick(v)} accessibilityRole="button" style={{ width: '48.5%', minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.verdictBg[v] }}>
                  <Text style={{ fontSize: 16, fontWeight: '600', color: colors.verdictFg[v] }}>{verdictLabel[v]}</Text>
                </PressScale>
              ))}
            </View>
            <PressScale onPress={() => dismiss.mutate(prompt.id)} style={{ minHeight: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 15, color: colors.muted }}>Not now</Text>
            </PressScale>
          </Animated.View>
        ) : (
          <Animated.View key="done" entering={fade()} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.okBg, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="checkmark" size={22} color={colors.ok} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 17, fontWeight: '700', color: colors.text }}>{`Posted: ${verdictLabel[choice]}`}</Text>
              <Text style={{ fontSize: 14, color: colors.muted }}>Your friends can see it now.</Text>
            </View>
          </Animated.View>
        )}
      </View>
    </Animated.View>
  );
}

function B({ children }: { children: string }) {
  return <Text style={{ fontWeight: '600' }}>{children}</Text>;
}

function EventRow({ event }: { event: ActivityEvent }) {
  const { colors } = useTheme();
  const { accept, remove } = useFriendActions();
  const [state, setState] = useState<'open' | 'accepted' | 'deleted'>('open');
  const who = event.type === 'rec-seen' ? event.by : event.from;
  const first = who.displayName.split(' ')[0];
  let title: ReactNode;
  let sub = timeAgo(event.createdAt);
  let subColor: string | undefined;
  let action: ReactNode = null;
  let href: string | null = null;

  if (event.type === 'rec') {
    title = <><B>{first}</B> sent you a pick: <B>{event.item.title}</B></>;
    if (event.message) sub = `"${event.message}" · ${sub}`;
    href = `/item/${event.item.id}`;
  } else if (event.type === 'rec-seen') {
    title = <><B>{first}</B> tried your pick <B>{event.item.title}</B></>;
    sub = `${verdictLabel[event.verdict]} · ${sub}`;
    subColor = colors.verdictFg[event.verdict];
    href = `/item/${event.item.id}`;
  } else if (event.type === 'checkin') {
    title = <><B>{first}</B> checked in <B>{event.item.title}</B></>;
    sub = `${verdictLabel[event.verdict]}${event.note ? ` · "${event.note}"` : ''} · ${sub}`;
    subColor = colors.verdictFg[event.verdict];
    href = `/item/${event.item.id}`;
  } else if (event.type === 'joined') {
    title = <><B>{first}</B> accepted your invite. You are friends now.</>;
    href = `/friend/${event.from.id}`;
  } else {
    title = <><B>{first}</B> {state === 'accepted' ? 'is now your friend' : state === 'deleted' ? 'request removed' : 'wants to be friends'}</>;
    href = `/friend/${event.from.id}`;
    if (state === 'open') {
      action = (
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <PressScale onPress={() => accept.mutate(event.from.id, { onSuccess: () => setState('accepted') })} accessibilityRole="button" style={{ minHeight: 32, paddingHorizontal: 14, borderRadius: 8, justifyContent: 'center', backgroundColor: colors.accent }}>
            <Text style={{ fontSize: 14, fontWeight: '600', color: colors.onAccent }}>Confirm</Text>
          </PressScale>
          <PressScale onPress={() => remove.mutate(event.from.id, { onSuccess: () => setState('deleted') })} accessibilityRole="button" style={{ minHeight: 32, paddingHorizontal: 12, borderRadius: 8, justifyContent: 'center', backgroundColor: colors.fill }}>
            <Text style={{ fontSize: 14, fontWeight: '600', color: colors.text }}>Delete</Text>
          </PressScale>
        </View>
      );
    }
  }

  const profileHref = `/friend/${who.id}`;
  // The photo always opens their profile. The text opens the title, or the profile for friend requests.
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, paddingHorizontal: 16 }}>
      <PressScale haptic={false} onPress={() => router.push(profileHref as never)} accessibilityRole="button" accessibilityLabel={`${who.displayName}, open profile`}>
        <Avatar initials={initials(who.displayName)} color={avatarColor(who.id)} uri={who.avatarUrl} size={40} />
      </PressScale>
      <PressScale haptic={false} style={{ flex: 1 }} onPress={() => router.push((href ?? profileHref) as never)} accessibilityRole="button">
        <Text style={{ fontSize: 15, lineHeight: 20, color: colors.text }}>{title}</Text>
        <Text numberOfLines={2} style={{ fontSize: 13, color: subColor ?? colors.muted, fontWeight: subColor ? '600' : '400' }}>{sub}</Text>
      </PressScale>
      {action}
    </View>
  );
}
