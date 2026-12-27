import AsyncStorage from '@react-native-async-storage/async-storage';
import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { forgetScreens, restoreScreens, setScreensOwner, watchScreens } from '@/lib/queryCache';
import { stopNotices } from '@/lib/notices';
import { repo } from '@/lib/repo';
import { supabase } from '@/lib/supabase';
import type { Profile, ProfileInput } from '@/lib/types';

export type AuthStatus = 'loading' | 'offline' | 'serverError' | 'signedOut' | 'needsProfile' | 'ready';

type AuthValue = {
  status: AuthStatus;
  /** Set when a sign-in link was opened but did not work (expired, already used). */
  linkError: string;
  /** The real error behind the offline or server-error screen. */
  loadError: string;
  retry: () => Promise<void>;
  profile: Profile | null;
  demo: boolean;
  sendCode: (email: string) => Promise<void>;
  verifyCode: (email: string, code: string) => Promise<void>;
  /** Opens Google in an in-app browser. Resolves quietly if the person cancels. */
  signInWithGoogle: () => Promise<void>;
  startDemo: () => Promise<void>;
  saveProfile: (input: ProfileInput) => Promise<void>;
  /** Re-read your own profile, e.g. after a new photo. */
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
};

const DEMO_FLAG = 'nextflix-demo-signed-in';

/** Where Supabase sends people after they tap the link in a sign-in email. Add it under Authentication > URL Configuration. */
export const AUTH_REDIRECT = Linking.createURL('auth-callback');

// The same redirect can reach us twice (from openAuthSessionAsync and from the app's url listener).
// Share one attempt per URL so a one-time code is never exchanged twice.
const linkAttempts = new Map<string, Promise<'ok' | 'none' | string>>();

/** Reads the session Supabase puts in the link (either #access_token=… or ?code=…) and signs in. */
function signInFromLink(url: string): Promise<'ok' | 'none' | string> {
  let p = linkAttempts.get(url);
  if (!p) {
    p = readLink(url);
    linkAttempts.set(url, p);
  }
  return p;
}

async function readLink(url: string): Promise<'ok' | 'none' | string> {
  if (!supabase || !url.includes('auth-callback')) return 'none';
  const params = new URLSearchParams([url.split('#')[1] ?? '', url.split('?')[1]?.split('#')[0] ?? ''].filter(Boolean).join('&'));
  const err = params.get('error_description');
  if (err) return err.replace(/\+/g, ' ');
  const access = params.get('access_token');
  const refresh = params.get('refresh_token');
  if (access && refresh) {
    const { error } = await supabase.auth.setSession({ access_token: access, refresh_token: refresh });
    return error ? error.message : 'ok';
  }
  const code = params.get('code');
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    return error ? error.message : 'ok';
  }
  return 'none';
}
const Ctx = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [profile, setProfile] = useState<Profile | null>(null);
  const [linkError, setLinkError] = useState('');
  const [loadError, setLoadError] = useState('');

  /** Whose saved screens the app opened with, if any. */
  const shownFor = useRef<string | null>(null);
  const forget = useCallback(() => {
    shownFor.current = null;
    setProfile(null);
    setStatus('signedOut');
    qc.clear();
    return forgetScreens();
  }, [qc]);

  const load = useCallback(async () => {
    try {
      const p = await repo.getMyProfile();
      // The saved screens belong to another account: drop them before anything shows.
      if (shownFor.current && shownFor.current !== p?.id) {
        qc.clear();
        await forgetScreens();
      }
      shownFor.current = p?.id ?? null;
      setProfile(p);
      setStatus(p ? 'ready' : 'needsProfile');
    } catch (e) {
      // A network error must not sign a valid user out. Only a missing session does.
      const msg = e instanceof Error ? e.message : String(e);
      setLoadError(msg);
      if (msg === 'Not signed in') await forget();
      // The last visit is on screen. Leave it there: each list refreshes when the connection returns.
      else if (shownFor.current) return;
      else if (/network|fetch|timed? ?out|connection/i.test(msg)) setStatus('offline');
      else setStatus('serverError');
    }
  }, [qc, forget]);

  // Saved screens follow the signed-in account. The demo keeps its own data on the phone already.
  useEffect(() => {
    setScreensOwner(supabase && status === 'ready' ? profile : null);
  }, [status, profile]);
  useEffect(() => (supabase ? watchScreens(qc) : undefined), [qc]);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (supabase) {
        // Open on what you saw last time. The session check and the refresh run behind it.
        const last = await restoreScreens(qc);
        if (!alive) return;
        if (last) {
          shownFor.current = last.id;
          setProfile(last);
          setStatus('ready');
        }
        const { data, error } = await supabase.auth.getSession();
        if (!alive) return;
        if (data.session) await load();
        else if (error && isAuthRetryableFetchError(error)) {
          // No signal, and the session needs a refresh. That is offline, not signed out.
          setLoadError(error.message);
          if (!last) setStatus('offline');
        } else await forget();
      } else {
        const flag = await AsyncStorage.getItem(DEMO_FLAG);
        if (!alive) return;
        if (flag) await load();
        else setStatus('signedOut');
      }
    })();
    // Signing in by tapping the link in the email: the link opens the app with the session in it.
    const fromLink = async (url: string | null) => {
      if (!url) return;
      const r = await signInFromLink(url);
      // On the website the sign-in tokens sit in the address bar. Take them out of it and out of the history.
      if (r !== 'none' && Platform.OS === 'web' && typeof window !== 'undefined') window.history.replaceState(null, '', '/');
      if (!alive) return;
      if (r === 'ok') {
        setLinkError('');
        await load();
      } else if (r !== 'none') setLinkError(r);
    };
    Linking.getInitialURL().then(fromLink);
    const linkSub = Linking.addEventListener('url', (e) => fromLink(e.url));
    const sub = supabase?.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') forget();
    });
    return () => {
      alive = false;
      sub?.data.subscription.unsubscribe();
      linkSub.remove();
    };
  }, [load, qc, forget]);

  const value = useMemo<AuthValue>(
    () => ({
      status,
      linkError,
      loadError,
      retry: load,
      profile,
      demo: !supabase,
      async sendCode(email) {
        if (!supabase) return;
        const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: AUTH_REDIRECT } });
        if (error) throw new Error(error.message);
      },
      async verifyCode(email, code) {
        if (!supabase) return;
        const { error } = await supabase.auth.verifyOtp({ email, token: code, type: 'email' });
        if (error) throw new Error(error.message);
        await load();
      },
      async signInWithGoogle() {
        if (!supabase) return;
        if (Platform.OS === 'web') {
          // On the website, go to Google in the same tab and come back to /auth-callback.
          // A popup gets blocked by browsers and breaks in iPhone Safari.
          const { error } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: AUTH_REDIRECT } });
          if (error) throw new Error(error.message);
          return;
        }
        const { data, error } = await supabase.auth.signInWithOAuth({
          provider: 'google',
          options: { redirectTo: AUTH_REDIRECT, skipBrowserRedirect: true },
        });
        if (error) throw new Error(error.message);
        if (!data.url) throw new Error('Google sign-in is not available right now.');
        const result = await WebBrowser.openAuthSessionAsync(data.url, AUTH_REDIRECT);
        if (result.type !== 'success') return; // cancelled or dismissed: stay quiet
        const r = await signInFromLink(result.url);
        if (r === 'none') throw new Error('Google sign-in did not finish. Try again.');
        if (r !== 'ok') throw new Error(r);
        setLinkError('');
        await load();
      },
      async startDemo() {
        await AsyncStorage.setItem(DEMO_FLAG, '1');
        await load();
      },
      async saveProfile(input) {
        const p = await repo.saveMyProfile(input);
        setProfile(p);
        setStatus('ready');
        qc.invalidateQueries();
      },
      async refreshProfile() {
        const p = await repo.getMyProfile();
        if (p) setProfile(p);
      },
      async signOut() {
        await stopNotices().catch(() => {});
        await repo.signOut();
        await AsyncStorage.removeItem(DEMO_FLAG);
        await forget();
      },
      async deleteAccount() {
        await stopNotices().catch(() => {});
        await repo.deleteAccount();
        await AsyncStorage.removeItem(DEMO_FLAG);
        await forget();
      },
    }),
    [status, profile, load, qc, linkError, loadError, forget],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside AuthProvider');
  return v;
}
