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
