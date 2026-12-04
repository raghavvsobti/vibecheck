import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { repo } from '@/lib/repo';
import { supabase } from '@/lib/supabase';
import type { Profile, ProfileInput } from '@/lib/types';

export type AuthStatus = 'loading' | 'offline' | 'signedOut' | 'needsProfile' | 'ready';

type AuthValue = {
  status: AuthStatus;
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
const Ctx = createContext<AuthValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [profile, setProfile] = useState<Profile | null>(null);

  const load = useCallback(async () => {
    try {
      const p = await repo.getMyProfile();
      setProfile(p);
      setStatus(p ? 'ready' : 'needsProfile');
    } catch (e) {
      // A network error must not sign a valid user out. Only a missing session does.
      const msg = e instanceof Error ? e.message : '';
      setStatus(msg === 'Not signed in' ? 'signedOut' : 'offline');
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
    };
  }, [load, qc]);

  const value = useMemo<AuthValue>(
    () => ({
      status,
      retry: load,
      profile,
      demo: !supabase,
      async sendCode(email) {
        if (!supabase) return;
        const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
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
    [status, profile, load, qc],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside AuthProvider');
  return v;
}
