import type { Category, CheckIn, Item, Verdict } from './types';

export type Intent = { key: string; label: string; categories: Category[] };

/** What you might be in the mood for. Each one narrows the deck to a few categories. */
export const intents: Intent[] = [
  { key: 'watch', label: 'Watch', categories: ['movie', 'tv'] },
  { key: 'eat', label: 'Eat', categories: ['food'] },
  { key: 'go', label: 'Go out', categories: ['place', 'experience', 'adventure', 'country'] },
  { key: 'play', label: 'Play', categories: ['game'] },
  { key: 'read', label: 'Read', categories: ['book'] },
];

/** The likely mood for the hour: food at meal times, going out on weekend mornings, a screen otherwise. */
export function defaultIntent(now = new Date()): number {
  const h = now.getHours();
  const weekend = now.getDay() === 0 || now.getDay() === 6;
  if ((h >= 12 && h < 15) || (h >= 18 && h < 21)) return 1;
  if (weekend && h >= 7 && h < 12) return 2;
  return 0;
}

export const dayWord = (now = new Date()) => (now.getHours() >= 17 || now.getHours() < 4 ? 'tonight' : 'today');

export type Group = { item: Item; entries: CheckIn[]; latest: string; score: number };

const POINTS: Record<Verdict, number> = { loved: 2, liked: 1, timepass: 0, skip: -1 };

/** One group per thing, with each friend's latest verdict on it. Newest activity first. */
export function groupByItem(rows: CheckIn[]): Group[] {
  const map = new Map<string, Group>();
  for (const c of [...rows].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
    let g = map.get(c.item.id);
    if (!g) {
      g = { item: c.item, entries: [], latest: c.createdAt, score: 0 };
      map.set(c.item.id, g);
    }
    if (g.entries.some((e) => e.user.id === c.user.id)) continue;
    g.entries.push(c);
    g.score += POINTS[c.verdict];
  }
  return [...map.values()];
}

/** The deck: things friends rated well that you have not done, saved or passed. Best loved first. */
export function buildDeck(picks: CheckIn[], categories: Category[], hide: Set<string>): Group[] {
  return groupByItem(picks.filter((p) => categories.includes(p.item.category)))
    .filter((g) => g.score > 0 && !hide.has(g.item.id))
    .sort((a, b) => b.score - a.score || b.latest.localeCompare(a.latest));
}

/** "Aisha, Omar and 2 more". */
export function names(entries: CheckIn[]): string {
  const n = entries.map((e) => e.user.displayName.split(' ')[0]);
  if (n.length <= 2) return n.join(' and ');
  return `${n[0]}, ${n[1]} and ${n.length - 2} more`;
}

const isGood = (v: Verdict) => v === 'loved' || v === 'liked';

/** A hot take: at least two friends agree, and this person went the other way. */
export function isHotTake(entries: CheckIn[], e: CheckIn): boolean {
  const others = entries.filter((x) => x.id !== e.id);
  if (others.length < 2) return false;
  const good = others.filter((x) => isGood(x.verdict)).length;
  const most = good >= others.length * (2 / 3) ? true : good <= others.length / 3 ? false : null;
  return most !== null && isGood(e.verdict) !== most && e.verdict !== 'timepass';
}

/** Rounds for Guess the vibe: one friend's verdict on one thing, in a shuffled order. */
export function guessRounds(picks: CheckIn[], meId: string | undefined): CheckIn[] {
  const seen = new Set<string>();
  const pool = picks.filter((p) => {
    const k = `${p.user.id}:${p.item.id}`;
    if (p.user.id === meId || p.user.id === 'me' || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, 20);
}

/** "3 months ago", "2 years ago" for a throwback. */
export function longAgo(iso: string, now = Date.now()): string {
  const days = Math.floor((now - new Date(iso).getTime()) / 86400000);
  if (days >= 365) return `${Math.floor(days / 365)} ${days >= 730 ? 'years' : 'year'} ago`;
  const m = Math.max(1, Math.floor(days / 30));
  return `${m} ${m === 1 ? 'month' : 'months'} ago`;
}

/** One thing you loved at least two months back. Changes daily. */
export function throwback(mine: CheckIn[], now = Date.now()): CheckIn | null {
  const old = mine.filter((c) => c.verdict === 'loved' && now - new Date(c.doneOn ?? c.createdAt).getTime() > 60 * 86400000);
  if (!old.length) return null;
  old.sort((a, b) => a.id.localeCompare(b.id));
  return old[Math.floor(now / 86400000) % old.length];
}

export type Blend = { together: Item[]; fromThem: CheckIn[]; fromMe: CheckIn[]; again: Item[] };

/** What two friends could do together, from both histories and what both saved. */
export function blend(mine: CheckIn[], theirs: CheckIn[], bothSaved: Item[]): Blend {
  const last = (list: CheckIn[]) => {
    const m = new Map<string, CheckIn>();
    for (const c of [...list].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) m.set(c.item.id, c);
    return m;
  };
  const me = last(mine);
  const them = last(theirs);
  const rank = (a: CheckIn, b: CheckIn) => POINTS[b.verdict] - POINTS[a.verdict] || b.createdAt.localeCompare(a.createdAt);
  return {
    together: bothSaved.filter((i) => !me.has(i.id) && !them.has(i.id)),
    fromThem: [...them.values()].filter((c) => isGood(c.verdict) && !me.has(c.item.id)).sort(rank).slice(0, 12),
    fromMe: [...me.values()].filter((c) => isGood(c.verdict) && !them.has(c.item.id)).sort(rank).slice(0, 12),
    again: [...them.values()].filter((c) => c.verdict === 'loved' && me.get(c.item.id)?.verdict === 'loved').map((c) => c.item).slice(0, 8),
  };
}
