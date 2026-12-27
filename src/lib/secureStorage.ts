import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// The sign-in session goes in the phone's keystore, not in plain app storage.
// A session is larger than one keystore entry allows, so it is split into parts.
const PART = 1800;
// Readable while the phone is locked, once it was unlocked after a restart. Background checks for new notifications need the session.
const OPT = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK };
const safe = (k: string) => k.replace(/[^A-Za-z0-9._-]/g, '_');

async function clear(key: string) {
  const n = Number((await SecureStore.getItemAsync(`${key}.n`)) ?? 0);
  for (let i = 0; i < n; i++) await SecureStore.deleteItemAsync(`${key}.${i}`);
  await SecureStore.deleteItemAsync(`${key}.n`);
}

const native = {
  async getItem(raw: string): Promise<string | null> {
    const key = safe(raw);
    try {
      const n = Number((await SecureStore.getItemAsync(`${key}.n`)) ?? 0);
      if (n > 0) {
        const parts = await Promise.all(Array.from({ length: n }, (_, i) => SecureStore.getItemAsync(`${key}.${i}`)));
        if (parts.every((p): p is string => p !== null)) return parts.join('');
      }
    } catch {
      // Fall through to the old place.
    }
    // Sessions saved by older builds lived in plain storage. Move them over once.
    const old = await AsyncStorage.getItem(raw).catch(() => null);
    if (old !== null) {
      await native.setItem(raw, old);
      await AsyncStorage.removeItem(raw).catch(() => {});
    }
    return old;
  },
  async setItem(raw: string, value: string): Promise<void> {
    const key = safe(raw);
    try {
      await clear(key);
      const n = Math.ceil(value.length / PART);
      for (let i = 0; i < n; i++) await SecureStore.setItemAsync(`${key}.${i}`, value.slice(i * PART, (i + 1) * PART), OPT);
      await SecureStore.setItemAsync(`${key}.n`, String(n), OPT);
    } catch {
      // A phone without a working keystore still gets to stay signed in.
      await AsyncStorage.setItem(raw, value);
    }
  },
  async removeItem(raw: string): Promise<void> {
    await clear(safe(raw)).catch(() => {});
    await AsyncStorage.removeItem(raw).catch(() => {});
  },
};

/**
 * Supabase asks for the session before every request, and the keystore takes a few milliseconds and several reads each time.
 * Keep the last value in memory. Writes still go to the keystore, one after the other.
 */
const memory = new Map<string, Promise<string | null>>();
let writes: Promise<unknown> = Promise.resolve();
const queue = (job: () => Promise<void>) => {
  const next = writes.then(job, job);
  writes = next.catch(() => {});
  return next;
};
const cached = {
  getItem(key: string): Promise<string | null> {
    let v = memory.get(key);
    if (!v) {
      v = native.getItem(key);
      memory.set(key, v);
      // A failed read is not an answer. Try the keystore again next time.
      v.catch(() => memory.delete(key));
    }
    return v;
  },
  setItem(key: string, value: string): Promise<void> {
    memory.set(key, Promise.resolve(value));
    return queue(() => native.setItem(key, value));
  },
  removeItem(key: string): Promise<void> {
    memory.set(key, Promise.resolve(null));
    return queue(() => native.removeItem(key));
  },
};

export const sessionStorage = Platform.OS === 'web' ? AsyncStorage : cached;
