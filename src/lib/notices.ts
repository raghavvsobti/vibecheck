import { useEffect } from 'react';
import { AppState, Linking, Platform } from 'react-native';
import { router } from 'expo-router';
import { getLinkingURL } from 'expo-linking';
import * as Notifications from 'expo-notifications';
import * as BackgroundTask from 'expo-background-task';
import * as TaskManager from 'expo-task-manager';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { repo } from './repo';
import { showFromNotice } from './chatLive';
import { DOING_TRAY, VERDICT } from './doing';
import { safePath } from './noticePath';
import type { Notice, NoticeStatus, Verdict } from './types';

/**
 * Notifications on phones. Two ways in:
 *  - Push, instant, when this build has Firebase (Android). The server sends it and the phone shows it.
 *  - Otherwise the app looks for itself: live while it runs, and every 15 minutes or more in the background.
 */
const CHANNEL = 'updates';
const TASK = 'vibecheck-new-notices';
const ARRIVED = 'vibecheck-message-arrived';
const SEEN = 'vibecheck-notice-seen';
const TOKEN = 'vibecheck-push-token';
/** Android reopens a closed app on the link that first started it, often the sign-in link. That page then moves on to Home. */
const SIGN_IN = '/auth-callback';
const ASKED = 'vibecheck-notices-asked';

/** The screen you are on. A message in the chat you are reading needs no banner. */
let here = '';
/** A tapped screen that waits for the sign-in page to finish. */
let waiting: string | null = null;
export const setHere = (path: string) => {
  here = path;
  if (waiting && path !== SIGN_IN) {
    const url = waiting;
    waiting = null;
    if (url !== path) router.push(url as '/activity');
  }
  // Opening a chat clears its notification.
  if (path.startsWith('/chats/')) clearFor(path).catch(() => {});
};

/** Messages, picks and reactions of one chat. */
async function clearFor(path: string) {
  for (const n of await Notifications.getPresentedNotificationsAsync()) if (n.request.content.data?.url === path) await Notifications.dismissNotificationAsync(n.request.identifier);
}

Notifications.setNotificationHandler({
  handleNotification: async (n) => {
    // While you use the app, chat messages slide in from the top (see banner). No second one from the phone.
    const url = n.request.content.data?.url;
    const show = !(AppState.currentState === 'active' && (url === here || (typeof url === 'string' && url.startsWith('/chats/'))));
    return { shouldShowBanner: show, shouldShowList: show, shouldPlaySound: show, shouldSetBadge: false };
  },
});

async function show(n: Notice) {
  await Notifications.scheduleNotificationAsync({
    identifier: n.tag,
    content: { title: n.title, body: n.body, data: { url: n.url, id: n.id }, ...(n.url.startsWith('/chats/') ? { categoryIdentifier: MESSAGE } : {}) },
    trigger: Platform.OS === 'android' ? { channelId: CHANNEL } : null,
  });
}

const lastSeen = async () => {
  const v = await AsyncStorage.getItem(SEEN);
  return v === null ? null : Number(v);
};
async function markSeen(id: number) {
  if (id > ((await lastSeen()) ?? -1)) await AsyncStorage.setItem(SEEN, String(id));
}

let checking: Promise<void> | null = null;
/** Looks for what came in since last time. Quiet when you are already in the app: the badges show it there. */
export function checkNow(quiet = false): Promise<void> {
  checking ??= (async () => {
    const seen = await lastSeen();
    // First time on this phone: start from now.
    if (seen === null) return void (await AsyncStorage.setItem(SEEN, String(await repo.latestNotice())));
    const fresh = await repo.newNotices(seen);
    const viaPush = !!(await AsyncStorage.getItem(TOKEN));
    // One per chat or event: the newest.
    const latest = new Map(fresh.map((n) => [n.tag, n]));
    for (const n of latest.values()) if (!quiet && !(viaPush && n.pushed)) await show(n);
    if (fresh.length) await markSeen(fresh[fresh.length - 1].id);
  })().finally(() => {
    checking = null;
  });
  return checking;
}

// Defined at load, because Android starts the app without any screen to run it.
TaskManager.defineTask(TASK, async () => {
  try {
    // The app is open: the live listener has it.
    if (AppState.currentState !== 'active') await checkNow();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch {
    // Signed out or no signal. The next run tries again.
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

// A message push wakes the app for a moment, also when it is closed. The sender then gets two ticks.
// The same task gets the answer you type into a notification while the app is closed.
TaskManager.defineTask(ARRIVED, async ({ data }) => {
  const r = data as Notifications.NotificationResponse | undefined;
  if (r?.actionIdentifier) await answered(r);
  else await repo.markDelivered().catch(() => {});
});

/** Reply and Mark as read, on the notification itself. */
const MESSAGE = 'message';
const setButtons = () =>
  Notifications.setNotificationCategoryAsync(MESSAGE, [
    { identifier: 'reply', buttonTitle: 'Reply', textInput: { submitButtonTitle: 'Send', placeholder: 'Message' }, options: { opensAppToForeground: false } },
    { identifier: 'read', buttonTitle: 'Mark as read', options: { opensAppToForeground: false } },
  ]);

const parse = (v: unknown): Record<string, unknown> => {
  try {
    const o = typeof v === 'string' ? JSON.parse(v) : v;
    return o && typeof o === 'object' ? (o as Record<string, unknown>) : {};
  } catch {
    return {};
  }
};
/** Where the notification leads. In the background the phone hands it over in a rawer form. */
function urlOf(r: Notifications.NotificationResponse): string | null {
  const c = r.notification?.request?.content as unknown as Record<string, unknown> | undefined;
  const t = r.notification?.request?.trigger as unknown as { remoteMessage?: { data?: unknown } } | undefined;
  for (const v of [c?.data, c?.dataString, t?.remoteMessage?.data]) {
    const o = parse(v);
    const url = safePath(o.url) ?? safePath(parse(o.body).url) ?? safePath(parse(o.dataString).url);
    if (url) return url;
  }
  return null;
}
/** The same answer always gets the same id, so when the phone reports it twice, it is one message. */
function idFrom(text: string): string {
  let hex = '';
  for (let n = 0; n < 4; n++) {
    let h = 0x811c9dc5 ^ (n * 0x9e3779b1);
    for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
    hex += ((h ^ (h >>> 15)) >>> 0).toString(16).padStart(8, '0');
  }
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-a${hex.slice(17, 20)}-${hex.slice(20, 32)}`;
}

/** "How was it?" answered on the notification. */
function logged(r: Notifications.NotificationResponse): Promise<void> {
  const tray = r.notification.request.identifier;
  const key = `${r.actionIdentifier}|${tray}`;
  const had = answers.get(key);
  if (had) return had;
  const work = (async () => {
    try {
      await repo.answerDoing(tray.slice(DOING_TRAY.length), r.actionIdentifier.slice(VERDICT.length) as Verdict);
      await Notifications.dismissNotificationAsync(tray);
    } catch {
      answers.delete(key);
      await Notifications.scheduleNotificationAsync({ identifier: tray, content: { title: 'That did not save', body: 'Tap to answer in the app.', data: { url: '/activity' } }, trigger: Platform.OS === 'android' ? { channelId: CHANNEL } : null });
    }
  })();
  answers.set(key, work);
  return work;
}

const answers = new Map<string, Promise<void>>();
/** A reply or "read" from the notification. Null when it was a normal tap. */
function answered(r: Notifications.NotificationResponse): Promise<void> | null {
  if (r.actionIdentifier?.startsWith(VERDICT)) return logged(r);
  if (r.actionIdentifier !== 'reply' && r.actionIdentifier !== 'read') return null;
  const chatId = urlOf(r)?.match(/^\/chats\/(.+)$/)?.[1];
  const tray = r.notification.request.identifier;
  const text = r.userText?.trim() ?? '';
  const key = `${r.actionIdentifier}|${tray}|${r.notification.date}|${text}`;
  const had = answers.get(key);
  if (had) return had;
  const work = (async () => {
    if (!chatId) return;
    try {
      if (r.actionIdentifier === 'reply' && text) await repo.sendMessage(chatId, { id: idFrom(key), body: text });
      await repo.markRead(chatId).catch(() => {});
      await Notifications.dismissNotificationAsync(tray);
    } catch {
      // Taking its place also stops the little circle that spins after you send.
      await Notifications.scheduleNotificationAsync({ identifier: tray, content: { title: 'Your reply did not go out', body: `"${text}". Tap to open the chat.`, data: { url: `/chats/${chatId}` } }, trigger: Platform.OS === 'android' ? { channelId: CHANNEL } : null });
    }
  })();
  answers.set(key, work);
  return work;
}

export async function noticeStatus(): Promise<NoticeStatus> {
  const p = await Notifications.getPermissionsAsync();
  // eslint-disable-next-line import/namespace
  const provisional = p.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL;
  if (p.granted || provisional) return (await AsyncStorage.getItem(TOKEN)) ? 'instant' : 'checks';
  return p.canAskAgain ? 'off' : 'blocked';
}

/** Asks for permission. When the phone no longer lets the app ask, the caller sends you to the phone's settings. */
export async function turnOnNotices(): Promise<NoticeStatus> {
  await makeChannel();
  await AsyncStorage.setItem(ASKED, '1');
  const p = await Notifications.requestPermissionsAsync();
  if (p.granted) await connect();
  return noticeStatus();
}

async function makeChannel() {
  if (Platform.OS !== 'android') return;
  // eslint-disable-next-line import/namespace
  await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Friends, picks and messages', importance: Notifications.AndroidImportance.HIGH });
}

/** Signs this phone up for push when the build has Firebase, and for background checks either way. */
async function connect() {
  await setButtons().catch(() => {});
  // You are in the app now, so what came in before counts as seen.
  if (AppState.currentState === 'active' || (await lastSeen()) === null) await checkNow(true);
  if (!(await TaskManager.isTaskRegisteredAsync(TASK))) await BackgroundTask.registerTaskAsync(TASK, { minimumInterval: 15 }).catch(() => {});
  // Also carries answers from notifications the phone made itself, so it does not wait for Firebase.
  await Notifications.registerTaskAsync(ARRIVED).catch(() => {});
  if (Platform.OS !== 'android') return;
  let token: string;
  try {
    token = String((await Notifications.getDevicePushTokenAsync()).data);
  } catch {
    // No Firebase in this build. The checks above cover it.
    await AsyncStorage.removeItem(TOKEN);
    return;
  }
  await repo.registerDevice({ token, platform: 'android' });
  await AsyncStorage.setItem(TOKEN, token);
}

/** Runs while you are signed in. `onNews` refreshes the screens. Returns a function that stops it. */
export function startNotices(onNews: (n?: Pick<Notice, 'url' | 'tag'>) => void): () => void {
  let alive = true;
  const setUp = async () => {
    await makeChannel();
    let p = await Notifications.getPermissionsAsync();
    // Ask once on our own. After that it is your call, in Settings or Activity.
    if (!p.granted && p.canAskAgain && !(await AsyncStorage.getItem(ASKED))) {
      await AsyncStorage.setItem(ASKED, '1');
      p = await Notifications.requestPermissionsAsync();
    }
    if (alive && p.granted) await connect();
  };
  setUp().catch(() => {});

  const stop = repo.onNotice(async (n) => {
    if (!alive) return;
    onNews(n);
    const p = await Notifications.getPermissionsAsync().catch(() => null);
    if (p?.granted && !(await AsyncStorage.getItem(TOKEN))) await show(n).catch(() => {});
    // With push, the background check still looks at this one, in case the push did not arrive. In the app you have seen it.
    if (AppState.currentState === 'active' || !(await AsyncStorage.getItem(TOKEN))) await markSeen(n.id);
  });
  const state = AppState.addEventListener('change', (s) => {
    if (s !== 'active') return;
    // Refresh first. The check only decides which notifications count as seen.
    onNews();
    checkNow(true).catch(() => {});
  });
  // A push that lands while the app is open: show what it is about, too.
  const arrived = Notifications.addNotificationReceivedListener((n) => {
    fromNotice(n);
    const url = n.request.content.data?.url;
    onNews(typeof url === 'string' ? { url, tag: n.request.identifier } : undefined);
  });
  const rotated = Notifications.addPushTokenListener(() => connect().catch(() => {}));
  return () => {
    alive = false;
    stop();
    state.remove();
    arrived.remove();
    rotated.remove();
  };
}

/** The notification already holds the message. Put it in its chat, so it is there before the network answers. */
function fromNotice(n: Notifications.Notification) {
  const c = n.request.content;
  showFromNotice({ ...c.data, title: c.title, body: c.body }, n.date);
}

/**
 * Taps. Android wakes the app without a screen for background checks, and that copy of the app sometimes gets the tap,
 * before any screen exists. So catch taps as soon as this file loads, and keep one until a screen is there to open it.
 */
const TAP = 'vibecheck-notice-tap';
let open: ((url: string) => void) | null = null;
function tapped(r: Notifications.NotificationResponse) {
  if (answered(r)) return Notifications.clearLastNotificationResponse();
  fromNotice(r.notification);
  const url = safePath(r.notification.request.content.data?.url);
  Notifications.clearLastNotificationResponse();
  if (!url) return;
  if (open) open(url);
  else AsyncStorage.setItem(TAP, JSON.stringify({ url, at: Date.now() })).catch(() => {});
}
Notifications.addNotificationResponseReceivedListener(tapped);
const early = Notifications.getLastNotificationResponse();
if (early) tapped(early);

/** Tapping a notification opens the right screen, also when the tap is what started the app. */
let linkChecked = false;
/**
 * A link that Android hands over too early or too late. When it closed the app by itself, it reopens it on the link of
 * last time, and the new one arrives before anybody listens. On a busy phone it also takes longer to name the link than
 * the app waits. Both end on the wrong screen, so look once more after the start.
 */
async function lostLink(go: (path: string) => void) {
  if (Platform.OS !== 'android' || linkChecked) return;
  linkChecked = true;
  const newest = getLinkingURL();
  const first = await Linking.getInitialURL();
  // Friend invites come this way too.
  const m = newest?.match(/^vibecheck:\/\/+((?:chats|item|friend|invite|party)\/[\w-]+)$/);
  if (!m) return;
  await new Promise((r) => setTimeout(r, 800));
  // The same link as at the start, and we are somewhere else: you went there yourself.
  if (newest !== first || here === '/') go(`/${m[1]}`);
}

export function useNoticeTaps() {
  useEffect(() => {
    const go = (url: string) => {
      if (here === SIGN_IN) waiting = url;
      else if (url !== here) router.push(url as '/activity');
    };
    const saved = async () => {
      const raw = await AsyncStorage.getItem(TAP);
      if (!raw) return;
      await AsyncStorage.removeItem(TAP);
      const { url, at } = JSON.parse(raw);
      const path = safePath(url);
      if (path && Date.now() - at < 60_000) go(path);
    };
    const look = () => saved().catch(() => {});
    open = go;
    look();
    lostLink(go).catch(() => {});
    // The other copy may still be writing it down.
    const again = [setTimeout(look, 700), setTimeout(look, 2500)];
    const state = AppState.addEventListener('change', (s) => {
      if (s === 'active') look();
    });
    return () => {
      open = null;
      again.forEach(clearTimeout);
      state.remove();
    };
  }, []);
}

/** Signing out: this phone stops getting your notifications. Call it while still signed in. */
export async function stopNotices() {
  const token = await AsyncStorage.getItem(TOKEN);
  await AsyncStorage.multiRemove([TOKEN, SEEN]);
  await Notifications.dismissAllNotificationsAsync().catch(() => {});
  await BackgroundTask.unregisterTaskAsync(TASK).catch(() => {});
  await Notifications.unregisterTaskAsync(ARRIVED).catch(() => {});
  if (token) await repo.forgetDevice(token).catch(() => {});
}
