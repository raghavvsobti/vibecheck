import AsyncStorage from '@react-native-async-storage/async-storage';
import { geocodeCity } from '../../supabase/functions/_shared/freeMedia';

/** The area to search restaurants and activities around: your profile city, or one you pick. */
export type NearPlace = { lat: number; lon: number; label: string };

const KEY = 'nextflix-near';
let current: NearPlace | null = null;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

/** Your saved area. Several screens ask at once on start, so they all wait for the same read. */
export async function getNear(): Promise<NearPlace | null> {
  loading ??= AsyncStorage.getItem(KEY)
    .then((raw) => {
      if (raw) current = JSON.parse(raw);
    })
    .catch(() => {});
  await loading;
  return current;
}

/** Looks up a city and makes it the search area. Returns null when the city is not found. */
export async function setNearCity(city: string): Promise<NearPlace | null> {
  const found = await geocodeCity(city.trim());
  if (!found) return null;
  await getNear();
  current = found;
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
