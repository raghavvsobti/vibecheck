import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { verdictLabel } from '@/theme';
import { DOING_TRAY, VERDICT } from './doing';
import { nudgeChoice } from './nudges';
import type { DoingNow } from './types';

const CHANNEL = 'how-was-it';
const CATEGORY = 'howwasit';
/** Android shows three buttons at most. A tap on the notification itself brings all four. */
const BUTTONS = ['loved', 'liked', 'skip'] as const;

let busy: Promise<void> = Promise.resolve();
/** One question on the phone for what you are on now. Old ones leave. */
export function syncQuestion({ mine, due }: DoingNow): Promise<void> {
  if (Platform.OS === 'web') return Promise.resolve();
  busy = busy.then(async () => {
    const want = mine ? DOING_TRAY + mine.id : null;
    const planned = (await Notifications.getAllScheduledNotificationsAsync()).map((n) => n.identifier).filter((i) => i.startsWith(DOING_TRAY));
    await Promise.all(planned.filter((i) => i !== want).map((i) => Notifications.cancelScheduledNotificationAsync(i)));
    const open = new Set(due.map((d) => DOING_TRAY + d.id));
    for (const n of await Notifications.getPresentedNotificationsAsync()) if (n.request.identifier.startsWith(DOING_TRAY) && !open.has(n.request.identifier)) await Notifications.dismissNotificationAsync(n.request.identifier);
    if (!mine || !want || planned.includes(want) || !(await Notifications.getPermissionsAsync()).granted) return;
    const at = new Date(mine.askAt);
    if (at.getTime() < Date.now() + 5000) return;
    // eslint-disable-next-line import/namespace
    if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'How was it?', importance: Notifications.AndroidImportance.HIGH });
    // The words of your own verdict pack.
    await Notifications.setNotificationCategoryAsync(CATEGORY, BUTTONS.map((v) => ({ identifier: VERDICT + v, buttonTitle: verdictLabel[v], options: { opensAppToForeground: false } })));
    const hi = (await nudgeChoice()) === 'hi';
    await Notifications.scheduleNotificationAsync({
      identifier: want,
      content: { title: hi ? `${mine.item.title} kaisa tha?` : `How was ${mine.item.title}?`, body: hi ? 'Ek tap mein bata do.' : 'One tap and your friends know.', categoryIdentifier: CATEGORY, data: { url: '/activity' } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: CHANNEL },
    });
  }).catch(() => {});
  return busy;
}
