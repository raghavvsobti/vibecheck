import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Location from 'expo-location';
import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '@/state/auth';
import { supabase } from '@/lib/supabase';
import { repo } from '@/lib/repo';

const KEY = 'vibecheck-share-location';
const EVERY = 3 * 60 * 1000;

/** About 100 m. Friends see the area you are in, not the door you are standing at. */
const blur = (n: number) => Math.round(n * 1000) / 1000;

export type Spot = { lat: number; lon: number };

/** Where the phone is, or null when permission is missing or the fix fails. */
export async function currentSpot(ask: boolean): Promise<Spot | null> {
  try {
    let p = await Location.getForegroundPermissionsAsync();
    if (!p.granted && ask && p.canAskAgain) p = await Location.requestForegroundPermissionsAsync();
    if (!p.granted) return null;
    const at = (await Location.getLastKnownPositionAsync({ maxAge: 2 * 60 * 1000 })) ?? (await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }));
    return { lat: at.coords.latitude, lon: at.coords.longitude };
  } catch {
    return null;
  }
}

/**
 * Sharing is off until you turn it on. Returns [on, set]. `set(true)` asks for permission and
 * resolves false when it is refused. `set(false)` removes your spot from the server (ghost mode).
 */
export function useShareLocation(): [boolean, (on: boolean) => Promise<boolean>] {
  const qc = useQueryClient();
  const { profile, demo } = useAuth();
  const key = KEY + ':' + (profile?.id || 'none');
  const { data } = useQuery({ queryKey: ['pref', key], queryFn: async () => (await AsyncStorage.getItem(key)) === '1', staleTime: Infinity, enabled: !!profile });
  const eligibility = useQuery({ queryKey: ['share-eligibility', profile?.id], enabled: !!profile, queryFn: async () => demo ? true : (await supabase?.rpc('can_share_live_location'))?.data === true, staleTime: 30000 });
  const allowed = eligibility.data === true;
  const set = async (on: boolean) => {
    if (on) {
      if (!allowed) return false;
      const at = await currentSpot(true);
      if (!at) return false;
      try { await repo.shareLocation({ lat: blur(at.lat), lon: blur(at.lon) }); } catch { return false; }
    } else {
      try { await repo.shareLocation(null); } catch { return false; }
    }
    qc.setQueryData(['pref', key], on);
    await AsyncStorage.setItem(key, on ? '1' : '0').catch(() => {});
    return true;
  };
  return [!!profile && allowed && !!data, set];
}

/** While the app is open and sharing is on, refresh your spot every few minutes. Nothing runs in the background. */
export function useLocationBeacon(signedIn: boolean) {
  const [shared] = useShareLocation();
  const on = shared && signedIn;
  useEffect(() => {
    if (!on) return;
    let stop = false;
    const send = async () => {
      if (stop || AppState.currentState !== 'active') return;
      const at = await currentSpot(false);
      if (at && !stop) repo.shareLocation({ lat: blur(at.lat), lon: blur(at.lon) }).catch(() => {});
    };
    send();
    const t = setInterval(send, EVERY);
    const sub = AppState.addEventListener('change', (s) => s === 'active' && send());
    return () => {
      stop = true;
      clearInterval(t);
      sub.remove();
    };
  }, [on]);
}
