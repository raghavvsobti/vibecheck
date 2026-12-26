import { cuisineGroup } from '../../supabase/functions/_shared/taste';
import { kmBetween } from '../../supabase/functions/_shared/guide';
import type { Category, CheckIn, Item, MyItem, Suggestion, Taste, Verdict } from './types';

/**
 * Decides what to try next. It runs on the phone, so your ratings never leave it to be ranked.
 *
 * Four signals, strongest first:
 *   1. Friends who rated it, each counted by how often you two agree.
 *   2. Your taste: genres and cuisines from what you rated, saved, passed on, and picked in the quick start.
 *   3. "Because you loved X" pairs, and what is popular now.
 *   4. How close it is: restaurants most, then activities, then places worth a drive.
 */

const WEIGHT: Record<Verdict, number> = { loved: 1, liked: 0.6, timepass: -0.1, skip: -1 };
const isGood = (v: Verdict) => v === 'loved' || v === 'liked';

export type Rec = { item: Item; entries: CheckIn[]; score: number; reason: string };

export type RecInput = {
  friends: CheckIn[];
  mine: MyItem[];
  taste: Taste | null;
  /** Genres of things you saved and passed on. Weaker signals than a rating. */
  saved?: Item[];
  passed?: Item[];
  suggestions?: Suggestion[];
  popular?: Item[];
  /** Ids to leave out: saved or passed already. What you rated is always left out. */
  hide?: Set<string>;
  near?: { lat: number; lon: number } | null;
};

/** The labels taste is learned on. Restaurants fold into the cuisine choices, so Sushi counts as Japanese. */
const labels = (item: { category?: string; genres?: string[] }) => [...new Set((item.genres ?? []).map((g) => (item.category === 'food' ? cuisineGroup(g) : g)))];
// Every restaurant is a "Restaurant". It says nothing about taste.
const PLAIN = new Set(['Restaurant', 'Fast food', 'Food court']);

/** How you feel about each genre or cuisine, from -1 to 1. More evidence moves it further from 0. */
export function affinities(a: Pick<RecInput, 'mine' | 'taste' | 'saved' | 'passed'>): Map<string, number> {
  const sum = new Map<string, number>();
  const add = (item: { category?: string; genres?: string[] }, w: number) => {
    for (const g of labels(item)) if (!PLAIN.has(g)) sum.set(g, (sum.get(g) ?? 0) + w);
  };
  for (const g of [...(a.taste?.genres ?? []), ...(a.taste?.cuisines ?? [])]) sum.set(g, (sum.get(g) ?? 0) + 2);
  for (const m of a.mine) add(m, WEIGHT[m.verdict]);
  for (const i of a.saved ?? []) add(i, 0.3);
  for (const i of a.passed ?? []) add(i, -0.25);
  return new Map([...sum].map(([g, s]) => [g, s / (Math.abs(s) + 2)]));
}

/** How far to trust each friend, 0.15 to 1. Starts at 0.5 and moves with every thing you both rated. */
export function trust(friends: CheckIn[], mine: MyItem[]): Map<string, number> {
  const my = new Map(mine.map((m) => [m.itemId, m.verdict]));
  const tally = new Map<string, { n: number; agree: number }>();
  const seen = new Set<string>();
  for (const c of friends) {
    const k = `${c.user.id}:${c.item.id}`;
    const v = my.get(c.item.id);
    if (seen.has(k)) continue;
    seen.add(k);
    const t = tally.get(c.user.id) ?? { n: 0, agree: 0 };
    if (v) {
      t.n += 1;
      t.agree += v === c.verdict ? 1 : isGood(v) === isGood(c.verdict) ? 0.7 : 0;
    }
    tally.set(c.user.id, t);
  }
  return new Map([...tally].map(([id, t]) => [id, Math.max(0.15, (t.agree + 1) / (t.n + 2))]));
}

/** How much closeness adds, and how far still counts as near you. Far places lose nothing: the Taj Mahal stays a fine idea. */
const CLOSE: Partial<Record<Category, { full: number; end: number; add: number }>> = { place: { full: 25, end: 160, add: 0.35 }, experience: { full: 15, end: 90, add: 0.35 } };
function closeness(category: Category, d: number): number {
  if (category === 'food') return d <= 2 ? 0.4 : d >= 12 ? -0.5 : 0.4 - (d - 2) * 0.09;
  const c = CLOSE[category];
  return c ? c.add * Math.min(1, Math.max(0, (c.end - d) / (c.end - c.full))) : 0;
}
const away = (d: number) => (d < 1 ? 'under 1 km away' : `${Math.round(d)} km away`);

const people = (fans: CheckIn[]) => {
  const n = fans.map((f) => f.user.displayName.split(' ')[0]);
  return n.length === 1 ? n[0] : n.length === 2 ? `${n[0]} and ${n[1]}` : `${n[0]} and ${n.length - 1} others`;
};

export function recommend(a: RecInput, limit = 20): Rec[] {
  const done = new Set(a.mine.map((m) => m.itemId));
  const feel = affinities(a);
  const trusted = trust(a.friends, a.mine);

  type Cand = { item: Item; entries: CheckIn[]; because?: string; pop: number };
  const pool = new Map<string, Cand>();
  const at = (item: Item) => {
    if (done.has(item.id) || a.hide?.has(item.id)) return null;
    let c = pool.get(item.id);
    if (!c) {
      c = { item, entries: [], pop: 0 };
      pool.set(item.id, c);
    }
    return c;
  };
  // Newest first, so a friend's latest verdict on a thing is the one that counts.
  for (const p of [...a.friends].sort((x, y) => y.createdAt.localeCompare(x.createdAt))) {
    const c = at(p.item);
    if (c && !c.entries.some((e) => e.user.id === p.user.id)) c.entries.push(p);
  }
  (a.suggestions ?? []).forEach((s, i) => {
    const c = at(s.item);
    if (!c) return;
    c.because ??= s.because;
    c.pop = Math.max(c.pop, 0.5 - i * 0.008);
  });
  (a.popular ?? []).forEach((item, i) => {
    const c = at(item);
    if (c) c.pop = Math.max(c.pop, 0.45 - i * 0.015);
  });

  const scored = [...pool.values()].map((c) => {
    const f = c.entries.reduce((n, e) => n + (trusted.get(e.user.id) ?? 0.5) * WEIGHT[e.verdict], 0);
    // Several fans add up, but the tenth adds less than the second.
    const social = Math.sign(f) * Math.log2(1 + Math.abs(f)) * 1.6;
    const known = labels(c.item).filter((g) => feel.has(g)).sort((x, y) => feel.get(y)! - feel.get(x)!);
    const best = known.slice(0, 2);
    const worst = known.length ? Math.min(0, feel.get(known[known.length - 1])!) : 0;
    const taste = (best.length ? best.reduce((n, g) => n + feel.get(g)!, 0) / best.length : 0) + worst * 0.6;
    const d = a.near && c.item.lat !== undefined && c.item.lon !== undefined && (c.item.category === 'food' || c.item.category in CLOSE) ? kmBetween(a.near, { lat: c.item.lat, lon: c.item.lon }) : null;
    const close = d === null ? 0 : closeness(c.item.category, d);
    const nearby = d !== null && d < (CLOSE[c.item.category]?.end ?? 12) ? away(d) : null;
    const score = social + taste * 1.4 + (c.because ? 0.6 : 0) + Math.max(0, c.pop) + close;

    const fans = c.entries.filter((e) => isGood(e.verdict));
    const like = best.find((g) => feel.get(g)! >= 0.2);
    const reason = fans.length
      ? `${people(fans)} ${fans.some((e) => e.verdict === 'loved') ? 'loved it' : 'liked it'}`
      : c.because
        ? `Because you loved ${c.because}`
        : like
          ? `You like ${like}${nearby ? `, ${nearby}` : ''}`
          : nearby
            ? nearby[0].toUpperCase() + nearby.slice(1)
            : c.item.category === 'place' || c.item.category === 'experience'
              ? 'Worth a visit'
              : 'Popular right now';
    return { item: c.item, entries: c.entries, score, reason, lead: best[0], from: fans.length ? undefined : c.because, disliked: c.entries.length > 0 && !fans.length };
  });

  // Something only disliked by friends is not a recommendation, whatever its genre.
  const left = scored.filter((x) => x.score > 0 && !x.disliked).sort((x, y) => y.score - x.score);
  // Keep the list varied: each repeat of the same lead genre in the last few costs a little.
  const out: Rec[] = [];
  const leads: (string | undefined)[] = [];
  const froms: (string | undefined)[] = [];
  while (left.length && out.length < limit) {
    let bi = 0;
    let bs = -Infinity;
    for (let i = 0; i < Math.min(left.length, 30); i++) {
      const s = left[i].score - 0.18 * leads.slice(-4).filter((l) => l && l === left[i].lead).length - 0.35 * froms.slice(-4).filter((f) => f && f === left[i].from).length;
      if (s > bs) [bi, bs] = [i, s];
    }
    const [{ item, entries, score, reason, lead, from }] = left.splice(bi, 1);
    leads.push(lead);
    froms.push(from);
    out.push({ item, entries, score, reason });
  }
  return out;
}
