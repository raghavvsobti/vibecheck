// Typo-tolerant ranking and spelling help shared by the app and the media Edge Function.
/* eslint-disable @typescript-eslint/no-explicit-any */

/** Lowercase, no accents, no punctuation, single spaces. "Café  Coffee-Day!" → "cafe coffee day". */
export function norm(s: string): string {
  return s
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(' ')
    .map((w) => NUM[w] ?? w)
    .join(' ');
}

// "Part Two", "Part 2" and "Part II" are the same thing.
const NUM: Record<string, string> = { one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', ii: '2', iii: '3', iv: '4' };

/** Edits to turn a into b, counting a swap of two letters as one edit. */
export function editDistance(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const d: number[][] = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  }
  return d[a.length][b.length];
}

/** How well one typed word matches one title word: 1 exact, high for a prefix, lower for a near miss. */
function wordScore(q: string, w: string): number {
  if (q === w) return 1;
  if (w.startsWith(q)) return q.length >= 3 ? 0.9 : 0.6;
  if (q.length >= 4 && w.includes(q)) return 0.7;
  const allowed = q.length <= 3 ? 0 : q.length <= 6 ? 1 : 2;
  // Compare with the same-length start of the word too, so "batmn" still meets "batman" and "beirt" meets "beirut".
  const dist = Math.min(editDistance(q, w), editDistance(q, w.slice(0, q.length)) + (w.length > q.length ? 0.5 : 0));
  return dist <= allowed ? 0.75 - dist * 0.15 : 0;
}

/**
 * 0 to 1: how well a title answers a query, word by word, forgiving typos and missing words.
 * "habib beirt" vs "Habib Beirut" ≈ 0.9, "xero" vs "Xero Degrees" ≈ 0.85, "intersteller" vs "Interstellar" ≈ 0.7.
 */
export function matchScore(title: string, query: string): number {
  const t = norm(title);
  const q = norm(query);
  if (!q || !t) return 0;
  if (t === q) return 1;
  const qs = q.split(' ');
  const ts = t.split(' ');
  let sum = 0;
  for (const w of qs) sum += Math.max(0, ...ts.map((x) => wordScore(w, x)));
  let s = sum / qs.length;
  // Whole-string closeness helps short titles typed as one word ("spiderman" vs "Spider-Man").
  const qj = q.replace(/ /g, '');
  const tj = t.replace(/ /g, '');
  const joined = editDistance(qj, tj);
  s = Math.max(s, 1 - joined / Math.max(qj.length, tj.length) - 0.1);
  if (qj.length >= 5) s = Math.max(s, 0.85 - editDistance(qj, tj.slice(0, qj.length)) * 0.15);
  if (t.startsWith(q)) s += 0.1;
  // A long title that matches only one short word is a weaker hit.
  if (ts.length > qs.length + 3) s -= 0.05;
  return Math.max(0, Math.min(1, s));
}

/** Best matches first. Keeps the source's own order for ties, so popular results stay on top. */
export function rankByMatch<T>(rows: T[], query: string, titleOf: (r: T) => string, bonus?: (r: T) => number): T[] {
  return rows
    .map((r, i) => ({ r, i, s: matchScore(titleOf(r), query) + (bonus?.(r) ?? 0) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.r);
}

/** True when the best result is a clear match, so no spelling help is needed. */
export function goodEnough<T>(rows: T[], query: string, titleOf: (r: T) => string): boolean {
  return rows.some((r) => matchScore(titleOf(r), query) >= 0.7);
}

const WIKI_UA = 'VibeCheck/1.0 (https://github.com/raghavvsobti/nextflixapp)';

/** Wikipedia's "did you mean": "intersteller" → "interstellar", "habib beirt" → "habib beirut". Null when it has none. */
export async function spellSuggest(q: string): Promise<string | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 4000);
  try {
    const r = await fetch(
      `https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&origin=*&list=search&srsearch=${encodeURIComponent(q)}&srinfo=suggestion&srprop=&srlimit=1`,
      { headers: { 'Api-User-Agent': WIKI_UA, 'User-Agent': WIKI_UA }, signal: ctl.signal },
    );
    if (!r.ok) return null;
    const j: any = await r.json();
    const s: string | undefined = j?.query?.searchinfo?.suggestion;
    return s && norm(s) !== norm(q) ? s : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
