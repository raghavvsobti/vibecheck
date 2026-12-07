import AsyncStorage from '@react-native-async-storage/async-storage';
import { geocodeCity } from '../../supabase/functions/_shared/freeMedia';

/** The area to search restaurants and activities around: your profile city, or one you pick. */
export type NearPlace = { lat: number; lon: number; label: string };

const KEY = 'nextflix-near';
let current: NearPlace | null = null;
let loaded = false;
const listeners = new Set<() => void>();

export async function getNear(): Promise<NearPlace | null> {
  if (!loaded) {
    loaded = true;
    try {
      const raw = await AsyncStorage.getItem(KEY);
      if (raw) current = JSON.parse(raw);
    } catch {
      current = null;
    }
  }
  return current;
}

/** Looks up a city and makes it the search area. Returns null when the city is not found. */
export async function setNearCity(city: string): Promise<NearPlace | null> {
  const found = await geocodeCity(city.trim());
  if (!found) return null;
  current = found;
  loaded = true;
  await AsyncStorage.setItem(KEY, JSON.stringify(found)).catch(() => {});
  listeners.forEach((l) => l());
  return found;
}

export function onNearChange(l: () => void) {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
