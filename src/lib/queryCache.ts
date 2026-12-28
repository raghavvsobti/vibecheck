import AsyncStorage from '@react-native-async-storage/async-storage';
import { dehydrate, hydrate, type DehydratedState, type QueryClient } from '@tanstack/react-query';
import { forgetChats } from './chatStore';
import type { Profile } from './types';

/**
 * Keeps the last thing each main screen showed on the phone, so the app opens on real content
 * and refreshes behind it. It also means Home opens with no signal.
 * Live locations and people searches are never written. Chats have their own place (see chatStore).
 */
const KEY = 'vibecheck-screens';
/** Raise this when the shape of saved data changes. Older copies are then ignored. */
const VERSION = 2;
const MAX_AGE = 7 * 24 * 60 * 60 * 1000;
/** Android cannot read back a stored value over 2 MB. */
const MAX_CHARS = 900_000;
const KEEP = new Set(['feed', 'picks', 'saved', 'lists', 'my-items', 'friends', 'birthdays', 'parties', 'activity', 'prompts', 'matches', 'trending', 'hot', 'item', 'item-extra', 'my-taste', 'suggest']);
/** The first things to leave out when the copy is too big. */
const BULKY = new Set(['item', 'item-extra', 'suggest', 'trending', 'hot', 'picks']);

type Saved = { v: number; at: number; profile: Profile; state: DehydratedState };
let owner: Profile | null = null;

/** Fills the cache from the last visit and returns whose it is. Null when there is nothing usable. */
export async function restoreScreens(qc: QueryClient): Promise<Profile | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Saved;
    if (s.v !== VERSION || !s.profile?.id || Date.now() - s.at > MAX_AGE) return null;
    hydrate(qc, s.state);
    return s.profile;
  } catch {
    return null;
  }
}

/** Whose screens these are. Saving only happens while someone is signed in. */
export function setScreensOwner(p: Profile | null) {
  owner = p;
}

export async function forgetScreens() {
  owner = null;
  await forgetChats();
  await AsyncStorage.removeItem(KEY).catch(() => {});
}

async function save(qc: QueryClient) {
  const profile = owner;
  if (!profile) return;
  const pack = (skip?: Set<string>) =>
    JSON.stringify({
      v: VERSION,
      at: Date.now(),
      profile,
      state: dehydrate(qc, {
        shouldDehydrateMutation: () => false,
        shouldDehydrateQuery: (q) => q.state.status === 'success' && KEEP.has(String(q.queryKey[0])) && !skip?.has(String(q.queryKey[0])),
      }),
    } satisfies Saved);
  let text = pack();
  if (text.length > MAX_CHARS) text = pack(BULKY);
  if (text.length > MAX_CHARS) return;
  await AsyncStorage.setItem(KEY, text).catch(() => {});
  // Signed out while this was being written: take it back out.
  if (owner?.id !== profile.id) await AsyncStorage.removeItem(KEY).catch(() => {});
}

/** Saves a few seconds after things settle, not on every change. Returns a function that stops it. */
export function watchScreens(qc: QueryClient): () => void {
  let t: ReturnType<typeof setTimeout> | null = null;
  const stop = qc.getQueryCache().subscribe((e) => {
    if (t || e.type !== 'updated' || e.action.type !== 'success' || !KEEP.has(String(e.query.queryKey[0]))) return;
    t = setTimeout(() => {
      t = null;
      save(qc);
    }, 3000);
  });
  return () => {
    stop();
    if (t) clearTimeout(t);
  };
}
