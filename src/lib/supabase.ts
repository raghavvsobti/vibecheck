import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
import { sessionStorage } from './secureStorage';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/** Requests that do no harm when they arrive twice. A message carries its own id, so the server keeps one. */
const TWICE = /\/rest\/v1\/(messages|rpc\/(chat_list|mark_read|mark_delivered|i_am|set_typing|friends_seen))/;
/** Longer than a normal answer takes, also from far away. */
const HEDGE = 2000;

/**
 * Phones lose connections without a word, and a request on a lost one never gets an answer. So chat requests that take
 * too long go out a second time on a new connection, and the first answer wins. Every request gives up after a while,
 * so screens never wait forever. Uploads and media searches have no limit here.
 */
const patientFetch: typeof fetch = async (input, init) => {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  const get = (init?.method ?? 'GET') === 'GET';
  // The server accepts the same sign-in refresh twice within ten seconds.
  const twice = TWICE.test(url) || url.includes('/auth/v1/token?grant_type=refresh_token');
  const limit = twice ? 9_000 : url.includes('/rest/v1/') ? (get ? 12_000 : 45_000) : url.includes('/auth/v1/') ? 30_000 : 0;
  if (!limit) return fetch(input, init);
  const tries: AbortController[] = [];
  const go = (fresh: boolean) => {
    const stop = new AbortController();
    tries.push(stop);
    const headers = new Headers(init?.headers);
    if (fresh) headers.set('x-fresh-connection', '1');
    return fetch(input, { ...init, headers, signal: stop.signal });
  };
  return new Promise<Response>((resolve, reject) => {
    let open = 0;
    let done = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const end = (winner?: AbortController) => {
      done = true;
      timers.forEach(clearTimeout);
      tries.forEach((t) => t !== winner && t.abort());
    };
    const start = (fresh: boolean) => {
      if (done) return;
      open++;
      const request = go(fresh);
      const mine = tries[tries.length - 1];
      request.then(
        (r) => {
          if (done) return;
          end(mine);
          // The rest of the answer gets no more time than its start did.
          setTimeout(() => mine.abort(), limit);
          resolve(r);
        },
        (e) => {
          open--;
          // Another try may still make it.
          if (done || open) return;
          end();
          reject(e);
        },
      );
    };
    init?.signal?.addEventListener('abort', () => {
      if (done) return;
      end();
      reject(new DOMException('Aborted', 'AbortError'));
    });
    timers.push(
      setTimeout(() => {
        if (done) return;
        end();
        reject(new TypeError('Network request timed out'));
      }, limit),
    );
    // Browsers look after their own connections, and would ask the server about the extra header first.
    if (twice && Platform.OS !== 'web') timers.push(setTimeout(() => start(true), HEDGE), setTimeout(() => start(true), HEDGE * 2.5));
    start(false);
  });
};

/** Null until you add the keys to .env (see .env.example). The app runs in demo mode. */
export const supabase =
  url && anonKey
    ? createClient(url, anonKey, {
        auth: { storage: sessionStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
        global: { fetch: patientFetch },
        // Notices a dead websocket in seconds, not in a minute.
        realtime: { heartbeatIntervalMs: 10_000 },
      })
    : null;

// Refresh the session only while the app is in the foreground.
if (supabase) {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}
