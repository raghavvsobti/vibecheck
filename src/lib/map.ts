import type { Category, CheckIn, Item, Verdict } from './types';

/** Everything friends said about one place, as one pin. */
export type Pin = { id: string; item: Item; lat: number; lon: number; entries: CheckIn[]; top: Verdict; latest: string };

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

export type Region = { lat: number; lon: number; zoom: number };

/** A starting view: you, then the newest pin, then the whole world. */
export function startRegion(me: { lat: number; lon: number } | null, pins: Pin[], live: { lat: number; lon: number }[]): Region {
  if (me) return { ...me, zoom: 11 };
  if (live[0]) return { lat: live[0].lat, lon: live[0].lon, zoom: 9 };
  if (pins[0]) return { lat: pins[0].lat, lon: pins[0].lon, zoom: 5 };
  return { lat: 22, lon: 60, zoom: 1.5 };
}

/** "5 min ago", "2 h ago" for a live spot. */
export function freshLabel(iso: string, now = Date.now()): string {
  const m = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (m < 2) return 'Here now';
  if (m < 60) return `${m} min ago`;
  return `${Math.round(m / 60)} h ago`;
}
