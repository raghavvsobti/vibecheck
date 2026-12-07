import type { CheckIn, ForYouItem, Verdict } from './types';

const WEIGHT: Record<Verdict, number> = { loved: 3, liked: 2, timepass: 0.5, skip: -2 };

/**
 * What to try next: titles friends liked that you have not checked in, ranked by how much they liked them
 * and how well the genres match the ones you love.
 */
export function forYou(picks: CheckIn[], mine: { itemId: string; verdict: Verdict; genres: string[] }[], limit = 20): ForYouItem[] {
  const done = new Set(mine.map((m) => m.itemId));
  const taste = new Map<string, number>();
  for (const m of mine) for (const g of m.genres) taste.set(g, (taste.get(g) ?? 0) + WEIGHT[m.verdict]);

  const by = new Map<string, { picks: CheckIn[]; score: number }>();
  for (const p of picks) {
    if (done.has(p.item.id)) continue;
    const e = by.get(p.item.id) ?? { picks: [], score: 0 };
    if (e.picks.some((x) => x.user.id === p.user.id)) continue;
    e.picks.push(p);
    e.score += WEIGHT[p.verdict];
    by.set(p.item.id, e);
  }
  return [...by.values()]
    .map((e) => {
      const item = e.picks[0].item;
      const genre = (item.genres ?? []).reduce((n, g) => n + Math.max(0, taste.get(g) ?? 0), 0);
      const fans = e.picks.filter((p) => p.verdict === 'loved' || p.verdict === 'liked');
      const names = fans.map((p) => p.user.displayName.split(' ')[0]);
      const top = (item.genres ?? []).find((g) => (taste.get(g) ?? 0) > 0);
      const who = names.length === 0 ? '' : names.length === 1 ? names[0] : names.length === 2 ? `${names[0]} and ${names[1]}` : `${names[0]} and ${names.length - 1} others`;
      const verb = fans.some((p) => p.verdict === 'loved') ? 'loved it' : 'liked it';
      const reason = who ? `${who} ${verb}${top ? ` · you like ${top}` : ''}` : top ? `You like ${top}` : '';
      return { item, reason, score: e.score + Math.min(genre, 9) * 0.3 };
    })
    .filter((x) => x.score > 1 && x.reason)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit);
}
