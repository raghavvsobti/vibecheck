// The UAE places guide: which places to suggest, how to find them by name, and the extra facts on their page.
import type { MediaCategory, MediaInfo, MediaRow, Near } from './freeMedia.ts';
import { matchScore, norm } from './smartSearch.ts';
import { UAE_PLACES, type GuidePlace } from './uae.ts';

const CENTRE: Record<string, Near> = {
  Dubai: { lat: 25.2, lon: 55.27 },
  'Abu Dhabi': { lat: 24.45, lon: 54.38 },
  Sharjah: { lat: 25.35, lon: 55.39 },
  Ajman: { lat: 25.41, lon: 55.44 },
  'Umm Al Quwain': { lat: 25.56, lon: 55.56 },
  'Ras Al Khaimah': { lat: 25.79, lon: 55.94 },
  Fujairah: { lat: 25.13, lon: 56.33 },
};
const BY_ID = new Map(UAE_PLACES.map((p) => [`${p.source}:${p.id}`, p]));

export function kmBetween(a: Near, b: Near): number {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lon - a.lon) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(h));
}

/** Where to measure from, when the guide is any use to you: you are within 60 km of an emirate, or you set no city and your phone is set to the UAE. */
export function guideBase(near?: Near | null, country?: string): Near | null {
  if (!near) return country?.toUpperCase() === 'AE' ? CENTRE.Dubai : null;
  return Object.values(CENTRE).some((c) => kmBetween(near, c) <= 60) || UAE_PLACES.some((p) => p.lat !== undefined && p.lon !== undefined && kmBetween(near, { lat: p.lat, lon: p.lon }) <= 40) ? near : null;
}

const row = (p: GuidePlace): MediaRow => ({
  category: p.cat,
  source: p.source,
  external_id: p.id,
  title: p.title,
  subtitle: [p.kinds.find((k) => k !== 'Restaurant') ?? p.kinds[0], [p.area, p.emirate].filter(Boolean).join(', ')].filter(Boolean).join(' · '),
  image_url: p.image ?? null,
  backdrop_url: null,
  genres: p.kinds,
  ...(p.lat !== undefined && p.lon !== undefined ? { lat: p.lat, lon: p.lon } : {}),
});

/** The same number for the same day and place, so the picks hold still today and change tomorrow. */
function dice(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296;
}

// How many km feel like "one step further" for each kind. You drive two hours for a mountain, not for dinner.
const STEP: Record<GuidePlace['cat'], number> = { place: 100, experience: 45, food: 15 };

// The better known a place is, the more often it comes up: it has its own article or map entry, a photo, and a spot we are sure of.
const known = (p: GuidePlace) => (p.source === 'guide' ? 0 : 0.6) + (p.image ? 0.6 : 0) + (p.lat !== undefined ? 0.4 : 0);

/** Today's picks from the guide, closer ones more often, with a new mix each day. Empty when you are not near the UAE. */
export function guideRows(cat: MediaCategory, near?: Near | null, country?: string, max = 18, day = new Date().toISOString().slice(0, 10)): MediaRow[] {
  const base = guideBase(near, country);
  if (!base) return [];
  return UAE_PLACES.filter((p) => p.cat === cat)
    .map((p) => {
      const at = p.lat !== undefined && p.lon !== undefined ? { lat: p.lat, lon: p.lon } : CENTRE[p.emirate];
      return { p, s: kmBetween(base, at) / STEP[p.cat] + dice(`${day}:${p.id}`) * 2 - known(p) };
    })
    .sort((a, b) => a.s - b.s)
    .slice(0, max)
    .map((x) => row(x.p));
}

/** Guide places whose name is close to what you typed, or whose name, kind and area hold every word of it ("fort fujairah"). */
export function guideSearch(q: string, cats: MediaCategory[]): MediaRow[] {
  const full = norm(q).replace(/\brak\b/, 'ras al khaimah').replace(/\buaq\b/, 'umm al quwain');
  const words = full.split(' ').filter((w) => w.length > 1);
  if (!words.length) return [];
  return UAE_PLACES.filter((p) => cats.includes(p.cat))
    .map((p) => {
      const has = norm([p.title, p.area, p.emirate, ...p.kinds].filter(Boolean).join(' ')).split(' ');
      const all = words.length > 1 && words.every((w) => has.some((h) => h.startsWith(w)));
      return { p, s: Math.max(matchScore(p.title, full), all ? 0.7 : 0) };
    })
    .filter((x) => x.s >= 0.65)
    .sort((a, b) => b.s - a.s)
    .slice(0, 8)
    .map((x) => row(x.p));
}

const price = (p: GuidePlace) => {
  const [lo, hi] = p.price;
  if (hi === 0) return 'Free';
  if (lo === 0) return `Free to about AED ${hi}`;
  return `About AED ${lo === hi ? lo : `${lo} to ${hi}`}${p.cat === 'food' ? ' per person' : ''}`;
};

/** Adds the guide's line, price and tips to a place's page. Leaves everything else as it is. */
export function withGuide(source: string, id: string, info: MediaInfo): MediaInfo {
  const p = BY_ID.get(`${source}:${id}`);
  if (!p) return info;
  const extra = [
    { label: 'Rough price', value: price(p) },
    ...(p.when ? [{ label: 'Best time', value: p.when }] : []),
    ...(p.dur ? [{ label: 'Time needed', value: p.dur }] : []),
    ...(p.who ? [{ label: 'Good for', value: p.who }] : []),
    ...(p.note ? [{ label: 'Good to know', value: p.note }] : []),
  ];
  const where = [p.area, p.emirate, 'United Arab Emirates'].filter(Boolean).join(', ');
  const map = { label: 'Directions', url: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${p.title}, ${where}`)}` };
  return {
    ...info,
    tagline: p.line,
    facts: [...extra, ...(source === 'guide' ? [{ label: 'Where', value: [p.area, p.emirate].filter(Boolean).join(', ') }] : []), ...info.facts],
    tags: info.tags.length ? info.tags : p.kinds,
    coords: info.coords ?? (p.lat !== undefined && p.lon !== undefined ? { lat: p.lat, lon: p.lon } : undefined),
    links: info.links.some((l) => l.label === 'Directions') ? info.links : [...info.links, map],
    image_url: info.image_url ?? p.image,
    backdrop_url: info.backdrop_url ?? p.image,
    credit: [info.credit, p.credit].filter(Boolean).join('. ') || undefined,
  };
}
