import type { Category, CheckIn, Item, LivePerson, Profile, Verdict } from './types';

/** Everything friends said about one place, as one pin. */
export type Pin = { id: string; item: Item; lat: number; lon: number; entries: CheckIn[]; top: Verdict; latest: string; /** On your list, and nobody you know has rated it yet. */ want?: boolean };

const RANK: Verdict[] = ['loved', 'liked', 'timepass', 'skip'];

export type MapFilter = 'all' | 'eat' | 'go' | 'do';
export const mapFilters: { key: MapFilter; label: string; cats: Category[] }[] = [
  { key: 'all', label: 'All', cats: ['place', 'food', 'experience', 'adventure', 'country'] },
  { key: 'eat', label: 'Eat', cats: ['food'] },
  { key: 'go', label: 'Places', cats: ['place', 'country'] },
  { key: 'do', label: 'Do', cats: ['experience', 'adventure'] },
];

/** One pin per place, with each person's latest verdict. The sticker shows the most common good verdict. */
export function buildPins(rows: CheckIn[], cats: Category[], max = 120): Pin[] {
  const map = new Map<string, Pin>();
  for (const c of [...rows].sort((a, b) => b.createdAt.localeCompare(a.createdAt))) {
    if (c.item.lat === undefined || c.item.lon === undefined || !cats.includes(c.item.category)) continue;
    let p = map.get(c.item.id);
    if (!p) {
      p = { id: c.item.id, item: c.item, lat: c.item.lat, lon: c.item.lon, entries: [], top: c.verdict, latest: c.createdAt };
      map.set(c.item.id, p);
    }
    if (!p.entries.some((e) => e.user.id === c.user.id)) p.entries.push(c);
  }
  for (const p of map.values()) {
    const n = (v: Verdict) => p.entries.filter((e) => e.verdict === v).length;
    p.top = [...RANK].sort((a, b) => n(b) - n(a) || RANK.indexOf(a) - RANK.indexOf(b))[0];
  }
  return [...map.values()].slice(0, max);
}

export type LatLon = { lat: number; lon: number };

/** A place with no verdicts yet: one from your list, or one you just searched for. Null when nobody knows where it is. */
export function barePin(item: Item, want: boolean): Pin | null {
  if (item.lat === undefined || item.lon === undefined) return null;
  return { id: item.id, item, lat: item.lat, lon: item.lon, entries: [], top: 'liked', latest: '', want };
}

/** One thing on the map: a place or a person. `me` marks your own dot. */
export type MapSpot = LatLon & { id: string; pin?: Pin; person?: LivePerson; me?: boolean };
export const pinSpot = (p: Pin): MapSpot => ({ id: `pin-${p.id}`, lat: p.lat, lon: p.lon, pin: p });
export const meSpot = (at: LatLon, profile: Profile): MapSpot => ({ id: 'me', ...at, me: true, person: { profile, ...at, updatedAt: new Date().toISOString() } });
export const personSpot = (l: LivePerson): MapSpot => ({ id: `live-${l.profile.id}`, lat: l.lat, lon: l.lon, person: l });

const RAD = Math.PI / 180;

/** Metres between two spots, along the ground. */
export function metres(a: LatLon, b: LatLon): number {
  const h = Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lon - a.lon) * RAD) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** "Right here", "450 m away", "2,190 km away". */
export function awayLabel(m: number): string {
  if (m < 150) return 'Right here';
  if (m < 950) return `${Math.round(m / 50) * 50} m away`;
  const km = m / 1000;
  return `${km < 10 ? km.toFixed(1) : Math.round(km).toString().replace(/\B(?=(\d{3})+$)/g, ',')} km away`;
}

/* ---------- bunches: things too close together to draw apart ---------- */

/** The most stickers or faces one bunch draws. Past this the last one is a count. */
export const BUNCH_SHOW = 7;
/** How big each one in a bunch of `n` is, in px. */
export const bunchFace = (n: number): number => (n <= 3 ? 40 : 34);

/** `n` spots (up to 7) packed like honeycomb round 0,0, one unit apart. */
export function honeycomb(n: number): [number, number][] {
  const H = 0.8660254;
  if (n <= 1) return [[0, 0]];
  if (n === 2) return [[-0.5, 0], [0.5, 0]];
  if (n === 3) return [[0, -H * 0.667], [-0.5, H * 0.333], [0.5, H * 0.333]];
  if (n === 4) return [[-0.75, -H / 2], [0.25, -H / 2], [-0.25, H / 2], [0.75, H / 2]];
  if (n === 5) return [[-0.5, -H / 2], [0.5, -H / 2], [-1, H / 2], [0, H / 2], [1, H / 2]];
  const ring: [number, number][] = [[0, 0], [1, 0], [0.5, H], [-0.5, H], [-1, 0], [-0.5, -H], [0.5, -H]];
  return ring.slice(0, n);
}

/** Half the width of a bunch of `n`, in px. */
export function bunchRadius(n: number): number {
  if (n <= 1) return 30;
  const k = Math.min(n, BUNCH_SHOW);
  const s = bunchFace(k);
  return Math.max(...honeycomb(k).map(([x, y]) => Math.hypot(x, y))) * (s + 2) + s / 2 + 2;
}

/** Screen px between two spots at a map zoom. */
export function pxApart(a: LatLon, b: LatLon, zoom: number): number {
  const cos = Math.max(0.25, Math.cos(((a.lat + b.lat) / 2) * RAD));
  return ((metres(a, b) / 40_075_017) * 512 * 2 ** zoom) / cos;
}

export type Bunch = LatLon & { id: string; spots: MapSpot[] };
export const holdsPeople = (b: Bunch) => !!b.spots[0].person;

const order = (s: MapSpot) => (s.me ? 0 : s.person ? 1 : 2);

/**
 * Gathers spots so nothing covers its neighbour at this zoom. People and places share a bunch, faces
 * first, so a face never hides under stickers. They come apart again as you zoom in.
 */
export function bunches(spots: readonly MapSpot[], zoom: number): Bunch[] {
  let groups = [...spots].sort((a, b) => order(a) - order(b)).map((s) => [s]);
  for (let joined = true; joined; ) {
    joined = false;
    const out: MapSpot[][] = [];
    for (const g of groups) {
      const near = out.find((o) => pxApart(o[0], g[0], zoom) < (bunchRadius(o.length) + bunchRadius(g.length)) * 0.95);
      if (near) {
        near.push(...g);
        joined = true;
      } else out.push([...g]);
    }
    groups = out;
  }
  return groups.map((g) => ({ id: g[0].id, lat: g[0].lat, lon: g[0].lon, spots: g.sort((a, b) => order(a) - order(b)) }));
}

/** Zoom in half steps, so bunches only change when it matters. */
export const zoomStep = (zoom: number): number => Math.round(zoom * 2) / 2;

const first = (name: string) => name.trim().split(/\s+/)[0] ?? '';

/** The words under a bunch: "Aisha & Omar", "You & 3 more", "6 places", "2 friends, 4 places". */
export function bunchLabel(b: Bunch): string {
  const n = b.spots.length;
  const lead = b.spots[0];
  if (lead.pin) return n === 1 ? lead.pin.item.title : `${n} places`;
  const name = (s: MapSpot) => (s.me ? 'You' : first(s.person!.profile.displayName));
  if (n === 1) return name(lead);
  if (n === 2 && b.spots[1].person) return `${name(lead)} & ${name(b.spots[1])}`;
  if (lead.me || !b.spots[n - 1].pin) return `${name(lead)} & ${n - 1} more`;
  return countLabel(b.spots).replace(' and ', ', ');
}

/** How warm a place glows. Loved is hot, Timepass is lukewarm, Skip gives off nothing. */
const WARM: Record<Verdict, number> = { loved: 1, liked: 0.55, timepass: 0.2, skip: 0 };
export const warmth = (p: Pin): number => Math.min(4, p.entries.reduce((n, e) => n + WARM[e.verdict], 0));

/* ---------- the camera ---------- */

export type Region = LatLon & { zoom: number };
/** west, south, east, north: the order MapLibre wants. */
export type Bounds = [number, number, number, number];

/** The box round every spot, or null when they are all in one place. */
export function boundsOf(spots: readonly LatLon[]): Bounds | null {
  if (!spots.length) return null;
  const lat = spots.map((s) => s.lat);
  const lon = spots.map((s) => s.lon);
  const b: Bounds = [Math.min(...lon), Math.min(...lat), Math.max(...lon), Math.max(...lat)];
  return b[2] - b[0] < 0.001 && b[3] - b[1] < 0.001 ? null : b;
}

/** How close to fly for one place: a country from high up, a restaurant down among the buildings. */
export function closeUp(c: Category): number {
  return c === 'country' ? 4.8 : c === 'place' ? 13.5 : 15;
}

/**
 * The spot to aim the camera at so `s` shows `px` above the middle, clear of the card at the bottom.
 * `pitch` is how far the map leans back: a leaning map shows more ground per px toward the top.
 */
export function aimAbove(s: LatLon, zoom: number, px: number, pitch = 0): LatLon {
  const perPx = (78271.517 * Math.cos(s.lat * RAD)) / 2 ** zoom;
  const ground = (px * perPx) / Math.max(0.4, Math.cos(pitch * RAD));
  return { lat: Math.max(-84, s.lat - ground / 111_320), lon: s.lon };
}

const mercY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (Math.max(-84, Math.min(84, lat)) * RAD) / 2)) / (2 * Math.PI);

/** What the map shows right now, nearest the middle first. On the planet: the side that faces you, people first. */
export function inView(spots: readonly MapSpot[], view: Region, width: number, height: number, earth: boolean): MapSpot[] {
  if (earth) {
    const seen = spots.filter((s) => metres(s, view) < 8_500_000);
    return [...seen.filter((s) => s.person), ...seen.filter((s) => !s.person)];
  }
  const world = 512 * 2 ** view.zoom;
  const hits: { s: MapSpot; d: number }[] = [];
  for (const s of spots) {
    const dx = (((((s.lon - view.lon + 180) % 360) + 360) % 360) - 180) / 360 * world;
    const dy = (mercY(view.lat) - mercY(s.lat)) * world;
    if (Math.abs(dx) < width / 2 && Math.abs(dy) < height / 2) hits.push({ s, d: Math.hypot(dx, dy) });
  }
  return hits.sort((a, b) => a.d - b.d).map((h) => h.s);
}

/** "3 friends and 14 places". */
export function countLabel(spots: readonly MapSpot[]): string {
  const f = spots.filter((s) => s.person).length;
  const p = spots.length - f;
  const parts = [f ? `${f} ${f === 1 ? 'friend' : 'friends'}` : '', p ? `${p} ${p === 1 ? 'place' : 'places'}` : ''].filter(Boolean);
  return parts.join(' and ');
}

/** Where the light lines start when the app does not know where you are: the area you check in at most. */
export function homeSpot(pins: readonly Pin[], myId?: string): LatLon | null {
  const cells = new Map<string, { at: LatLon; n: number }>();
  for (const p of pins) {
    if (p.item.category === 'country' || !p.entries.some((e) => e.user.id === myId || e.user.id === 'me')) continue;
    const key = `${Math.round(p.lat)},${Math.round(p.lon)}`;
    const c = cells.get(key);
    if (c) c.n += 1;
    else cells.set(key, { at: { lat: p.lat, lon: p.lon }, n: 1 });
  }
  return [...cells.values()].sort((a, b) => b.n - a.n)[0]?.at ?? null;
}

/** The names that start with what you typed first, then the ones that hold it. Accents and case do not matter. */
export function findSpots(spots: readonly MapSpot[], text: string, max = 5): MapSpot[] {
  const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  const q = fold(text);
  if (!q) return [];
  const hits = spots
    .map((s) => ({ s, name: fold(s.pin?.item.title ?? s.person?.profile.displayName ?? '') }))
    .filter((h) => h.name.startsWith(q) || h.name.includes(` ${q}`));
  return hits.sort((a, b) => Number(!a.name.startsWith(q)) - Number(!b.name.startsWith(q))).slice(0, max).map((h) => h.s);
}

/** "5 min ago", "2 h ago" for a live spot. */
export function freshLabel(iso: string, now = Date.now()): string {
  const m = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (m < 2) return 'Here now';
  if (m < 60) return `${m} min ago`;
  return `${Math.round(m / 60)} h ago`;
}

/** A spot from the last 15 minutes. */
export const isFresh = (iso: string): boolean => Date.now() - new Date(iso).getTime() < 15 * 60000;
