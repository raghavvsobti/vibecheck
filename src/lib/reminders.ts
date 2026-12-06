import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import type { FriendBirthday } from './types';

const KEY = 'nextflix-birthday-reminders';
const PREFIX = 'bday-';
const CHANNEL = 'birthdays';

export async function remindersOn(): Promise<boolean> {
  return (await AsyncStorage.getItem(KEY)) !== 'off';
}

export async function setRemindersOn(on: boolean, list: FriendBirthday[]) {
  await AsyncStorage.setItem(KEY, on ? 'on' : 'off');
  await syncBirthdayReminders(list);
}

/** Show reminders even while the app is open. */
if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

/**
 * One yearly reminder at 9:00 on each friend's birthday. Runs on the phone, so it needs no server.
 * Replaces the earlier set each time, so new friends and changed dates are picked up.
 */
export async function syncBirthdayReminders(list: FriendBirthday[]) {
  if (Platform.OS === 'web') return;
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(scheduled.filter((n) => n.identifier.startsWith(PREFIX)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
    if (!(await remindersOn()) || list.length === 0) return;

    if (Platform.OS === 'android') {
      // eslint-disable-next-line import/namespace
      await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Birthdays', importance: Notifications.AndroidImportance.HIGH });
    }
    const perm = await Notifications.getPermissionsAsync();
    const granted = perm.granted || (perm.canAskAgain && (await Notifications.requestPermissionsAsync()).granted);
    if (!granted) return;

    for (const b of list) {
      const first = b.profile.displayName.split(' ')[0];
      await Notifications.scheduleNotificationAsync({
        identifier: `${PREFIX}${b.profile.id}`,
        content: { title: `It's ${first}'s birthday today`, body: `Wish ${first} a happy birthday.`, data: { url: '/activity' } },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.YEARLY,
          channelId: CHANNEL,
          month: b.month - 1,
          day: b.month === 2 && b.day === 29 ? 28 : b.day,
          hour: 9,
          minute: 0,
        },
      });
    }
  } catch {
    // Reminders are a nice extra. Never break the app over them.
  }
}
