import type { FriendBirthday } from './types';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const monthName = (m: number) => MONTHS[m - 1] ?? '';
export const daysInMonth = (m: number, y = 2024) => new Date(y, m, 0).getDate();

/** "7 December" or "7 December 1996". */
export const birthdayLabel = (b: { month: number; day: number; year?: number }) => `${b.day} ${monthName(b.month)}${b.year ? ` ${b.year}` : ''}`;

/** Days from today until the next birthday (0 means today). 29 February counts as 28 February in other years. */
export function daysUntil(b: { month: number; day: number }, now = new Date()): number {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const on = (y: number) => {
    const day = b.month === 2 && b.day === 29 && daysInMonth(2, y) === 28 ? 28 : b.day;
    return new Date(y, b.month - 1, day);
  };
  let next = on(today.getFullYear());
  if (next < today) next = on(today.getFullYear() + 1);
  return Math.round((next.getTime() - today.getTime()) / 86400000);
}

export type UpcomingBirthday = FriendBirthday & { inDays: number; turning?: number };

/** Friends whose birthday is today or within the next `days` days, soonest first. */
export function upcoming(list: FriendBirthday[], days = 7, now = new Date()): UpcomingBirthday[] {
  return list
    .map((b) => {
      const inDays = daysUntil(b, now);
      const yearOfNext = new Date(now.getTime() + inDays * 86400000).getFullYear();
      return { ...b, inDays, turning: b.year ? yearOfNext - b.year : undefined };
    })
    .filter((b) => b.inDays <= days)
    .sort((a, b) => a.inDays - b.inDays);
}

export const whenLabel = (inDays: number) => (inDays === 0 ? 'Today' : inDays === 1 ? 'Tomorrow' : `In ${inDays} days`);
