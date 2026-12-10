import type { Category, CheckIn, Item, Verdict } from './types';

const POINTS: Record<Verdict, number> = { loved: 1, liked: 0.75, timepass: 0.35, skip: 0 };
const good = (v: Verdict) => v === 'loved' || v === 'liked';

export type VibeResult = { pct: number; total: number; label: string; line: string; tone: 'pass' | 'mixed' | 'fail' };

/** The vibe check: one score from everyone's verdicts. Null when nobody rated it. */
export function vibeCheck(counts: Record<Verdict, number>): VibeResult | null {
  const total = counts.loved + counts.liked + counts.timepass + counts.skip;
  if (!total) return null;
  const pct = Math.round(((counts.loved * POINTS.loved + counts.liked * POINTS.liked + counts.timepass * POINTS.timepass) / total) * 100);
  const people = `${total} ${total === 1 ? 'friend' : 'friends'} checked`;
  if (pct >= 70) return { pct, total, tone: 'pass', label: 'Vibe check passed', line: `${people}. Your circle is into it.` };
  if (pct >= 40) return { pct, total, tone: 'mixed', label: 'Mixed vibes', line: `${people}. Your circle is split.` };
  return { pct, total, tone: 'fail', label: 'Vibe check failed', line: `${people}. Most say skip it.` };
}

export type Persona = { title: string; icon: string; tone: string; total: number; top: { category: Category; count: number }[] };

const TYPES: { title: string; icon: string; cats: Category[] }[] = [
  { title: 'Binge Boss', icon: 'film', cats: ['movie', 'tv'] },
  { title: 'Bookworm', icon: 'book', cats: ['book'] },
  { title: 'Player One', icon: 'game-controller', cats: ['game'] },
  { title: 'Globetrotter', icon: 'earth', cats: ['place', 'country'] },
  { title: 'Foodie', icon: 'restaurant', cats: ['food'] },
  { title: 'Thrill Seeker', icon: 'flash', cats: ['experience', 'adventure'] },
];

/** Latest check-in per item, so re-watches count once. */
export function latestPerItem(list: CheckIn[]): CheckIn[] {
  const seen = new Set<string>();
  return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).filter((c) => (seen.has(c.item.id) ? false : (seen.add(c.item.id), true)));
}

/** A title for someone's taste, from what they check in most and how hard they judge. */
export function persona(all: CheckIn[]): Persona {
  const list = latestPerItem(all);
  const count = new Map<Category, number>();
  for (const c of list) count.set(c.item.category, (count.get(c.item.category) ?? 0) + 1);
  const top = [...count.entries()].map(([category, n]) => ({ category, count: n })).sort((a, b) => b.count - a.count);
  if (list.length < 3) return { title: 'Fresh Start', icon: 'sparkles', tone: 'Three check-ins unlock your vibe type', total: list.length, top };
  const scored = TYPES.map((t) => ({ t, n: t.cats.reduce((s, c) => s + (count.get(c) ?? 0), 0) })).sort((a, b) => b.n - a.n);
  const best = scored[0];
  const spread = scored.filter((s) => s.n >= Math.max(2, best.n * 0.6)).length;
  const type = spread >= 4 ? { title: 'All Rounder', icon: 'infinite' } : best.t;
  const harsh = list.filter((c) => !good(c.verdict)).length / list.length;
  const loved = list.filter((c) => c.verdict === 'loved').length / list.length;
  const tone = harsh >= 0.4 ? 'Tough critic' : loved >= 0.6 ? 'Easy to please' : 'Balanced taste';
  return { title: type.title, icon: type.icon, tone, total: list.length, top };
}

export type Compare = { pct: number | null; shared: number; bothLoved: Item[]; clash: { item: Item; mine: Verdict; theirs: Verdict }[] };

/** How two people's verdicts line up on the things both checked in. */
export function compare(mine: CheckIn[], theirs: CheckIn[]): Compare {
  const me = new Map(latestPerItem(mine).map((c) => [c.item.id, c]));
  const bothLoved: Item[] = [];
  const clash: Compare['clash'] = [];
  let shared = 0;
  let score = 0;
  for (const t of latestPerItem(theirs)) {
    const m = me.get(t.item.id);
    if (!m) continue;
    shared += 1;
    score += 1 - Math.abs(POINTS[m.verdict] - POINTS[t.verdict]);
    if (good(m.verdict) && good(t.verdict)) bothLoved.push(t.item);
    else if (good(m.verdict) !== good(t.verdict)) clash.push({ item: t.item, mine: m.verdict, theirs: t.verdict });
  }
  return { pct: shared ? Math.round((score / shared) * 100) : null, shared, bothLoved, clash };
}

/** Friends' loved and liked picks you have not tried. For the Pick for me button. */
export function surprisePool(picks: CheckIn[], doneIds: Set<string>): { item: Item; by: string; verdict: Verdict }[] {
  const seen = new Set<string>();
  const out: { item: Item; by: string; verdict: Verdict }[] = [];
  for (const p of picks) {
    if (!good(p.verdict) || doneIds.has(p.item.id) || seen.has(p.item.id)) continue;
    seen.add(p.item.id);
    out.push({ item: p.item, by: p.user.displayName.split(' ')[0], verdict: p.verdict });
  }
  return out;
}

const when = (c: CheckIn) => new Date(c.doneOn ? `${c.doneOn}T12:00:00` : c.createdAt);
const WEEK = 7 * 24 * 60 * 60 * 1000;
/** Monday-based week number since 1970, so streaks do not depend on the year. */
const weekOf = (d: Date) => Math.floor((d.getTime() - 4 * 24 * 60 * 60 * 1000) / WEEK);

/** Weeks in a row with at least one check-in, counting this week or last week as the latest. */
export function weekStreak(all: CheckIn[], now = new Date()): number {
  const weeks = new Set(all.map((c) => weekOf(when(c))));
  let w = weekOf(now);
  if (!weeks.has(w)) w -= 1;
  let n = 0;
  while (weeks.has(w)) {
    n += 1;
    w -= 1;
  }
  return n;
}

export type Recap = {
  year: number;
  total: number;
  byCategory: { category: Category; count: number }[];
  loved: number;
  skipped: number;
  lovedItems: Item[];
  bestMonth: { name: string; count: number } | null;
  countries: string[];
  adventures: string[];
  persona: Persona;
};

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Everything one person checked in during a year, boiled down for the recap story. */
export function recap(all: CheckIn[], year: number): Recap {
  const list = latestPerItem(all.filter((c) => when(c).getFullYear() === year));
  const p = persona(list);
  const months = new Array<number>(12).fill(0);
  for (const c of list) months[when(c).getMonth()] += 1;
  const top = months.reduce((best, n, i) => (n > months[best] ? i : best), 0);
  const titles = (cat: Category) => [...new Set(list.filter((c) => c.item.category === cat).map((c) => c.item.title))];
  return {
    year,
    total: list.length,
    byCategory: p.top,
    loved: list.filter((c) => c.verdict === 'loved').length,
    skipped: list.filter((c) => c.verdict === 'skip').length,
    lovedItems: list.filter((c) => c.verdict === 'loved').map((c) => c.item),
    bestMonth: list.length ? { name: MONTHS[top], count: months[top] } : null,
    countries: titles('country'),
    adventures: titles('adventure'),
    persona: p,
  };
}
