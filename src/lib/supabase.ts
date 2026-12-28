import { createClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';
import { sessionStorage } from './secureStorage';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/**
 * A request sent as the phone wakes sometimes never gets an answer. Screens wait for it and stop updating.
 * So give up after a while and let them ask again. Chat gives up soonest. Writes get longer, and uploads and media searches have no limit here.
 */
const patientFetch: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const read = (init?.method ?? 'GET') === 'GET';
  const chat = url.includes('/rest/v1/messages') || url.includes('/rpc/chat_list');
  const limit = chat ? 8_000 : url.includes('/rest/v1/') ? (read ? 12_000 : 45_000) : url.includes('/auth/v1/') ? 30_000 : 0;
  if (!limit) return fetch(input, init);
  const stop = new AbortController();
  let late = false;
  setTimeout(() => {
    late = true;
    stop.abort();
  }, limit);
  init?.signal?.addEventListener('abort', () => stop.abort());
  try {
    return await fetch(input, { ...init, signal: stop.signal });
  } catch (e) {
    throw late ? new TypeError('Network request timed out') : e;
  }
};

/** Null until you add the keys to .env (see .env.example). The app runs in demo mode. */
export const supabase =
  url && anonKey
    ? createClient(url, anonKey, {
        auth: { storage: sessionStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
        global: { fetch: patientFetch },
      })
    : null;

// Refresh the session only while the app is in the foreground.
if (supabase) {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
