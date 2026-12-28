import type { Profile, Seen } from '@/lib/types';

export const clock = (iso: string) => {
  const d = new Date(iso);
  return `${d.getHours() % 12 || 12}:${String(d.getMinutes()).padStart(2, '0')} ${d.getHours() < 12 ? 'AM' : 'PM'}`;
};
export const dayOf = (iso: string) => {
  const d = new Date(iso);
  const today = new Date();
  const diff = Math.round((new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86400000);
  if (diff <= 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: d.getFullYear() === today.getFullYear() ? undefined : 'numeric' });
};
export const seenText = (s: Seen | undefined): string | undefined => {
  if (!s) return undefined;
  if (s.online) return 'online';
  const day = dayOf(s.at);
  return `last seen ${day === 'Today' || day === 'Yesterday' ? day.toLowerCase() : day} at ${clock(s.at)}`;
};
export const mmss = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
/** One to three emoji and nothing else: shown big. */
export const isBigEmoji = (t: string) => t.length > 0 && t.length <= 14 && /^(?:[\uD83C-\uD83E][\uDC00-\uDFFF]|[\u2600-\u27BF\u2B00-\u2BFF]|\uFE0F|\u200D)+$/.test(t);

/** What you type after @ for each person: the first name, or the full one when two share it. */
export function tagNames(people: Pick<Profile, 'id' | 'displayName'>[]): { id: string; tag: string }[] {
  const first = (p: Pick<Profile, 'displayName'>) => p.displayName.trim().split(/\s+/)[0];
  return people.map((p) => ({ id: p.id, tag: people.some((o) => o.id !== p.id && first(o).toLowerCase() === first(p).toLowerCase()) ? p.displayName.trim() : first(p) }));
}
