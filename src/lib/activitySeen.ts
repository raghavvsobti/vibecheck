import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

/** When you last looked at Activity, kept on this phone per account. Newer things count on the bell and get a dot. */
const key = (me: string) => `vibecheck-activity-seen-${me}`;
let owner = '';
/** null: not read from the phone yet. */
let seen: number | null = null;
const listeners = new Set<() => void>();
const set = (at: number | null) => {
  seen = at;
  listeners.forEach((l) => l());
};

async function load(me: string) {
  owner = me;
  set(null);
  const raw = await AsyncStorage.getItem(key(me)).catch(() => null);
  if (owner !== me || seen !== null) return;
  if (raw !== null) return set(Number(raw) || 0);
  // First time: the last two days count as new, not your whole history.
  set(Date.now() - 2 * 86400000);
}

export function markActivitySeen(at: number) {
  if (!owner || seen === null || at <= seen) return;
  set(at);
  AsyncStorage.setItem(key(owner), String(at)).catch(() => {});
}

export function useActivitySeen(me: string | undefined): number | null {
  useEffect(() => {
    if (me && me !== owner) load(me);
  }, [me]);
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => seen,
    () => seen,
  );
}
