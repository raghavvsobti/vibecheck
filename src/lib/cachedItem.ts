import type { QueryClient } from '@tanstack/react-query';
import type { Item } from './types';

const isItem = (v: unknown): v is Item => !!v && typeof v === 'object' && typeof (v as Item).id === 'string' && typeof (v as Item).title === 'string' && typeof (v as Item).category === 'string';

function find(v: unknown, id: string, depth: number): Item | null {
  if (!v || typeof v !== 'object' || depth > 4) return null;
  if (isItem(v) && v.id === id) return v;
  for (const child of Array.isArray(v) ? v : Object.values(v as object)) {
    const hit = find(child, id, depth + 1);
    if (hit) return hit;
  }
  return null;
}

/** Looks for an item the app already loaded on some screen, so the next screen can show it with no wait. */
export function cachedItem(qc: QueryClient, id: string | undefined): Item | null {
  if (!id) return null;
  for (const [, data] of qc.getQueriesData({})) {
    const hit = find(data, id, 0);
    if (hit) return hit;
  }
  return null;
}
