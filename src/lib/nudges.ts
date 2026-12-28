import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { planNudges, type Lang } from './nudgeLines';
import { repo } from './repo';
import type { Item, ListKind } from './types';

/**
 * Small reminders with a joke, from your own saved list. The phone plans them itself for the next six days each time
 * you open the app. Stop opening it, and they stop too. Nothing comes before you choose a language.
 */
const KEY = 'vibecheck-nudge-lang';
const CHANNEL = 'nudges';
export type NudgeChoice = Lang | 'off' | null;
export const nudgesHere = Platform.OS !== 'web';

export const nudgeChoice = async () => ((await AsyncStorage.getItem(KEY)) as NudgeChoice) ?? null;
export const useNudgeChoice = () => useQuery({ queryKey: ['nudge-lang'], queryFn: nudgeChoice, enabled: nudgesHere, staleTime: Infinity });

async function clear() {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(all.filter((n) => n.identifier.startsWith('nudge-')).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
}

let busy: Promise<void> = Promise.resolve();
export function syncNudges(): Promise<void> {
  if (!nudgesHere) return Promise.resolve();
  busy = busy.then(async () => {
    const lang = await nudgeChoice();
    if (!lang || lang === 'off') return clear();
    if (!(await Notifications.getPermissionsAsync()).granted) return;
    const kinds: ListKind[] = ['watch', 'visit', 'read', 'play'];
    const lists = await Promise.all(kinds.map((k) => repo.lists(k)));
    const saved: Partial<Record<ListKind, Item[]>> = {};
    kinds.forEach((k, i) => (saved[k] = lists[i].filter((e) => !e.doneAt).map((e) => e.item)));
    // Its own channel, so the phone can silence these alone.
    // eslint-disable-next-line import/namespace
    if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Fun reminders', importance: Notifications.AndroidImportance.DEFAULT });
    await clear();
    for (const n of planNudges(new Date(), saved, lang))
      await Notifications.scheduleNotificationAsync({ identifier: n.id, content: { title: n.title, body: n.body, data: { url: n.url } }, trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: n.at, channelId: CHANNEL } });
  }).catch(() => {});
  return busy;
}

export async function chooseNudges(choice: Lang | 'off') {
  await AsyncStorage.setItem(KEY, choice);
  if (choice !== 'off') {
    const p = await Notifications.getPermissionsAsync();
    if (!p.granted && p.canAskAgain) await Notifications.requestPermissionsAsync();
  }
  await syncNudges();
}
