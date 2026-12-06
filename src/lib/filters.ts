import { doneAt, howLabel, type CheckIn, type Item, type Profile, type Verdict } from './types';

/** Filters for any list of check-ins. Empty arrays mean "any". */
export type Filters = {
  genres: string[];
  people: string[];
  verdicts: Verdict[];
  released: string[];
  checkedIn: string[];
  how: string[];
  sort: SortKey;
};

export type SortKey = 'newest' | 'oldest' | 'friends' | 'loved' | 'year' | 'title';

export const SORTS: { key: SortKey; label: string }[] = [
  { key: 'newest', label: 'Newest check-in' },
  { key: 'oldest', label: 'Oldest check-in' },
  { key: 'friends', label: 'Most friends' },
  { key: 'loved', label: 'Most loved' },
  { key: 'year', label: 'Release year' },
  { key: 'title', label: 'Title A to Z' },
];

export const EMPTY_FILTERS: Filters = { genres: [], people: [], verdicts: [], released: [], checkedIn: [], how: [], sort: 'newest' };

/** Number of active filter groups (sort not counted). */
export const activeCount = (f: Filters) =>
  [f.genres, f.people, f.verdicts, f.released, f.checkedIn, f.how].filter((a) => a.length > 0).length;

/** Release year, read from the subtitle ("2024", "2019 · Netflix", "Yuval Noah Harari · 2011"). */
export function yearOf(it: Item): number | undefined {
  const m = (it.subtitle ?? '').match(/\b(1[89]\d\d|20\d\d)\b/);
  return m ? Number(m[1]) : undefined;
}

/** "2020s", "1990s", "Older". */
export function eraOf(it: Item): string | undefined {
  const y = yearOf(it);
  if (!y) return undefined;
  if (y < 1980) return 'Older';
  return `${Math.floor(y / 10) * 10}s`;
}

/** When the check-in happened, in buckets people think in. */
export function whenOf(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const days = (now.getTime() - d.getTime()) / 86400000;
  if (days <= 7) return 'This week';
  if (days <= 31) return 'This month';
  if (d.getFullYear() === now.getFullYear()) return 'This year';
  return String(d.getFullYear());
}

/** Choices that exist in this data, so no filter ever leads to an empty dead end. */
export function optionsOf(rows: CheckIn[]) {
  const count = (vals: (string | undefined)[]) => {
    const m = new Map<string, number>();
    for (const v of vals) if (v) m.set(v, (m.get(v) ?? 0) + 1);
    return m;
  };
  const genres = count(rows.flatMap((c) => c.item.genres ?? []));
  const people = new Map<string, Profile>();
  for (const c of rows) if (!people.has(c.user.id)) people.set(c.user.id, c.user);
  const eraOrder = (e: string) => (e === 'Older' ? 0 : Number(e.slice(0, 4)));
  const whenOrder = ['This week', 'This month', 'This year'];
  return {
    genres: [...genres.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([g]) => g),
    people: [...people.values()],
    verdicts: (['loved', 'liked', 'timepass', 'skip'] as Verdict[]).filter((v) => rows.some((c) => c.verdict === v)),
    released: [...count(rows.map((c) => eraOf(c.item))).keys()].sort((a, b) => eraOrder(b) - eraOrder(a)),
    checkedIn: [...count(rows.map((c) => whenOf(doneAt(c)))).keys()].sort((a, b) => {
      const ia = whenOrder.indexOf(a), ib = whenOrder.indexOf(b);
      if (ia >= 0 || ib >= 0) return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      return Number(b) - Number(a);
    }),
    how: [...count(rows.map((c) => howLabel(c))).entries()].sort((a, b) => b[1] - a[1]).map(([h]) => h),
  };
}

const any = <T,>(want: T[], has: T | undefined) => want.length === 0 || (has !== undefined && want.includes(has));

export function matches(c: CheckIn, f: Filters): boolean {
  if (f.genres.length && !(c.item.genres ?? []).some((g) => f.genres.includes(g))) return false;
  return (
    any(f.people, c.user.id) &&
    any(f.verdicts, c.verdict) &&
    any(f.released, eraOf(c.item)) &&
    any(f.checkedIn, whenOf(doneAt(c))) &&
    any(f.how, howLabel(c))
  );
}

/** Filter and sort check-ins (one row per check-in). */
export function applyFilters(rows: CheckIn[], f: Filters): CheckIn[] {
  const out = rows.filter((c) => matches(c, f));
  const t = (c: CheckIn) => new Date(doneAt(c)).getTime();
  const byItem = new Map<string, CheckIn[]>();
  for (const c of out) byItem.set(c.item.id, [...(byItem.get(c.item.id) ?? []), c]);
  const friends = (c: CheckIn) => byItem.get(c.item.id)?.length ?? 0;
  const loved = (c: CheckIn) => byItem.get(c.item.id)?.filter((x) => x.verdict === 'loved').length ?? 0;
  const cmp: Record<SortKey, (a: CheckIn, b: CheckIn) => number> = {
    newest: (a, b) => t(b) - t(a),
    oldest: (a, b) => t(a) - t(b),
    friends: (a, b) => friends(b) - friends(a) || t(b) - t(a),
    loved: (a, b) => loved(b) - loved(a) || friends(b) - friends(a) || t(b) - t(a),
    year: (a, b) => (yearOf(b.item) ?? 0) - (yearOf(a.item) ?? 0) || t(b) - t(a),
    title: (a, b) => a.item.title.localeCompare(b.item.title),
  };
  return out.sort(cmp[f.sort]);
}
