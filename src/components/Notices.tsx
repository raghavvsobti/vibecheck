import AsyncStorage from '@react-native-async-storage/async-storage';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { usePathname } from 'expo-router';
import { useCallback, useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { AppState, Linking, Platform, View } from 'react-native';
import { Text } from '@/components/Text';
import { Toggle } from '@/components/Toggle';
import { PressScale } from '@/components/ui';
import { tell } from '@/lib/dialog';
import { noticeStatus, setHere, startNotices, turnOnNotices, useNoticeTaps } from '@/lib/notices';
import { bannerPath } from '@/lib/banner';
import { startChat } from '@/lib/chatLive';
import { useDoing } from '@/hooks/data';
import { syncQuestion } from '@/lib/doingNotice';
import { syncNudges } from '@/lib/nudges';
import { repo } from '@/lib/repo';
import type { NoticeKind, NoticeStatus } from '@/lib/types';
import { useAuth } from '@/state/auth';
import { useTheme } from '@/theme';

const FRESH = ['activity', 'chats', 'messages', 'parties', 'friends', 'people', 'feed'];

/** Listens for news while you are signed in, and opens the right screen when you tap a notification. Draws nothing. */
export function NoticeListener() {
  const qc = useQueryClient();
  const { profile, demo } = useAuth();
  const me = profile?.id;
  useEffect(() => {
    if (!me || demo) return;
    // The chat has its own live connection with the message in it. Refreshing the whole app for each one costs data and battery.
    return startNotices((n) => {
      if (!n?.url.startsWith('/chats/') || n.tag.startsWith('pick-')) FRESH.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
    });
  }, [me, demo, qc]);
  useEffect(() => {
    if (!profile || demo) return;
    return startChat(qc, profile);
    // Only a different person starts it over, not a new profile photo.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me, demo, qc]);
  useNoticeTaps();
  // The question in four hours sits on this phone, and goes when you answered it somewhere else.
  const doing = useDoing().data;
  useEffect(() => {
    if (me && !demo && doing) syncQuestion(doing);
  }, [me, demo, doing]);
  const path = usePathname();
  useEffect(() => {
    setHere(path);
    bannerPath(path);
  }, [path]);
  // The next days of fun reminders, planned again each time you open the app.
  useEffect(() => {
    if (me && !demo) syncNudges();
  }, [me, demo]);
  return null;
}

/** Whether this phone or browser shows notifications. Looks again when you come back from the phone's settings. */
function useNoticeStatus() {
  const [status, setStatus] = useState<NoticeStatus | null>(null);
  const look = useCallback(() => {
    noticeStatus().then(setStatus, () => {});
  }, []);
  useEffect(() => {
    look();
    // Signing up for push finishes a moment after the app opens.
    const later = setTimeout(look, 4000);
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') look();
    });
    return () => {
      clearTimeout(later);
      sub.remove();
    };
  }, [look]);
  const turnOn = async () => {
    if (status === 'blocked') {
      if (Platform.OS === 'web') tell('Notifications are blocked', 'Allow notifications for this site in your browser, then reload the page.');
      else Linking.openSettings();
      return;
    }
    if (status === 'addToHome') {
      tell('One step first', 'In Safari tap Share, then Add to Home Screen. Open VibeCheck from there and turn this on.');
      return;
    }
    try {
      setStatus(await turnOnNotices());
    } catch (e) {
      tell('That did not work', e instanceof Error ? e.message : 'Try again.');
    }
  };
  return { status, turnOn };
}

const isOn = (s: NoticeStatus | null) => s === 'instant' || s === 'checks';

const KINDS: { kind: NoticeKind; label: string; detail: string }[] = [
  { kind: 'picks', label: 'Picks for you', detail: 'A friend sends you something to try.' },
  { kind: 'messages', label: 'Messages', detail: 'Chats and groups.' },
  { kind: 'friends', label: 'Friend requests', detail: 'New requests, and yes to yours.' },
  { kind: 'plans', label: 'Plans', detail: 'Invites, and who is in.' },
  { kind: 'checkins', label: 'Check-ins', detail: 'Reactions to yours, and check-ins friends want you to see.' },
];

/** The notification switches in Settings. */
export function NoticeRows({ Row }: { Row: ComponentType<{ label: string; detail?: string; onPress?: () => void; right?: ReactNode }> }) {
  const { colors } = useTheme();
  const { status, turnOn } = useNoticeStatus();
  const qc = useQueryClient();
  const muted = useQuery({ queryKey: ['muted-notices'], queryFn: () => repo.mutedNotices(), enabled: isOn(status) });
  if (!status) return null;
  if (status === 'unsupported') return <Row label="Notifications" detail="This browser does not support them." />;
  if (!isOn(status))
    return (
      <Row
        label="Turn on notifications"
        detail={status === 'blocked' ? 'They are blocked right now. Tap to see how to allow them.' : 'Know when a friend sends you a pick, a message or an invite.'}
        onPress={turnOn}
        right={<Ionicons name="notifications-outline" size={20} color={colors.accent} />}
      />
    );
  const off = muted.data ?? [];
  const flip = async (kind: NoticeKind, on: boolean) => {
    const next = on ? off.filter((k) => k !== kind) : [...off, kind];
    qc.setQueryData(['muted-notices'], next);
    try {
      await repo.muteNotices(next);
    } catch {
      qc.setQueryData(['muted-notices'], off);
      tell('Not saved', 'Check your connection and try again.');
    }
  };
  return (
    <>
      <Row label="Notifications are on" detail={status === 'instant' ? 'They arrive right away.' : 'With the app closed, your phone looks for news about every 15 minutes. Battery saver slows this down.'} />
      {KINDS.map((k) => (
        <Row
          key={k.kind}
          label={k.label}
          detail={k.detail}
          right={<Toggle value={!off.includes(k.kind)} disabled={!muted.data} onValueChange={(v) => flip(k.kind, v)} trackColor={{ true: colors.accent }} accessibilityLabel={k.label} />}
        />
      ))}
    </>
  );
}

const HIDE = 'vibecheck-notice-card-hidden';

/** On Activity, while notifications are off: one tap to turn them on. */
export function NoticeCard() {
  const { colors } = useTheme();
  const { demo } = useAuth();
  const { status, turnOn } = useNoticeStatus();
  const [hidden, setHidden] = useState(true);
  useEffect(() => {
    AsyncStorage.getItem(HIDE).then((v) => setHidden(v === '1'), () => {});
  }, []);
  if (demo || hidden || !status || isOn(status) || status === 'unsupported') return null;
  return (
    <View style={{ backgroundColor: colors.card, borderRadius: 16, padding: 16, gap: 12 }}>
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center' }}>
        <Ionicons name="notifications-outline" size={24} color={colors.accent} />
        <View style={{ flex: 1 }}>
          <Text style={{ fontSize: 16, fontWeight: '700', color: colors.text }}>Notifications are off</Text>
          <Text style={{ fontSize: 13, color: colors.muted, marginTop: 2 }}>Know when a friend sends you a pick, a message or an invite.</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <PressScale onPress={turnOn} accessibilityRole="button" style={{ minHeight: 44, paddingHorizontal: 20, borderRadius: 22, justifyContent: 'center', backgroundColor: colors.accent }}>
          <Text style={{ fontSize: 15, fontWeight: '700', color: colors.onAccent }}>Turn on</Text>
        </PressScale>
        <PressScale
          onPress={() => {
            setHidden(true);
            AsyncStorage.setItem(HIDE, '1').catch(() => {});
          }}
          accessibilityRole="button"
          style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 22, justifyContent: 'center' }}
        >
          <Text style={{ fontSize: 15, fontWeight: '600', color: colors.muted }}>Not now</Text>
        </PressScale>
      </View>
    </View>
  );
}
