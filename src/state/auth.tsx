import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import * as Linking from 'expo-linking';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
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
  startDemo: () => Promise<void>;
  saveProfile: (input: ProfileInput) => Promise<void>;
  signOut: () => Promise<void>;
  deleteAccount: () => Promise<void>;
};

const DEMO_FLAG = 'nextflix-demo-signed-in';

/** Where Supabase sends people after they tap the link in a sign-in email. Add it under Authentication > URL Configuration. */
export const AUTH_REDIRECT = Linking.createURL('auth-callback');

/** Reads the session Supabase puts in the link (either #access_token=… or ?code=…) and signs in. */
async function signInFromLink(url: string): Promise<'ok' | 'none' | string> {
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

  const load = useCallback(async () => {
    try {
      const p = await repo.getMyProfile();
      setProfile(p);
      setStatus(p ? 'ready' : 'needsProfile');
    } catch (e) {
      // A network error must not sign a valid user out. Only a missing session does.
      const msg = e instanceof Error ? e.message : String(e);
      setLoadError(msg);
      if (msg === 'Not signed in') setStatus('signedOut');
      else if (/network|fetch|timed? ?out|connection/i.test(msg)) setStatus('offline');
      else setStatus('serverError');
    }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      if (supabase) {
        const { data } = await supabase.auth.getSession();
        if (!alive) return;
        if (data.session) await load();
        else setStatus('signedOut');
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
      if (!alive) return;
      if (r === 'ok') {
        setLinkError('');
        await load();
      } else if (r !== 'none') setLinkError(r);
    };
    Linking.getInitialURL().then(fromLink);
    const linkSub = Linking.addEventListener('url', (e) => fromLink(e.url));
    const sub = supabase?.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        setProfile(null);
        setStatus('signedOut');
        qc.clear();
      }
    });
    return () => {
      alive = false;
      sub?.data.subscription.unsubscribe();
      linkSub.remove();
    };
  }, [load, qc]);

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
      async signOut() {
        await repo.signOut();
        await AsyncStorage.removeItem(DEMO_FLAG);
        setProfile(null);
        setStatus('signedOut');
        qc.clear();
      },
      async deleteAccount() {
        await repo.deleteAccount();
        await AsyncStorage.removeItem(DEMO_FLAG);
        setProfile(null);
        setStatus('signedOut');
        qc.clear();
      },
    }),
    [status, profile, load, qc, linkError, loadError],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside AuthProvider');
  return v;
}
