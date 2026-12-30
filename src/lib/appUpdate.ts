import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import { AppState, Linking, Platform } from 'react-native';
import { useEffect, useSyncExternalStore } from 'react';

/**
 * In-app updates for the sideloaded Android APK.
 * CI bakes the build number in as EXPO_PUBLIC_BUILD and publishes each APK as GitHub release `apk-N`.
 * The app asks GitHub for the newest one. If it is newer, Home shows an Update card.
 * Tapping it downloads the APK into the cache and hands it to Android's installer.
 * iPhone and web never see the card: iOS cannot install from inside an app, and the website is always current.
 */

const REPO = 'raghavvsobti/vibecheck';
const RELEASES = `https://github.com/${REPO}/releases`;
/** This build's number. 0 for local and dev builds, which never offer updates. */
export const BUILD = Number(process.env.EXPO_PUBLIC_BUILD ?? 0) || 0;
const MODE = process.env.EXPO_PUBLIC_SUPABASE_URL ? 'live' : 'demo';
const LATER_KEY = 'vibecheck-update-later';
/** GitHub allows 60 unsigned calls an hour per network. One check every 30 minutes stays far below that. */
const EVERY = 30 * 60 * 1000;

export const updatesSupported = Platform.OS === 'android' && BUILD > 0 && process.env.EXPO_PUBLIC_DISTRIBUTION !== 'play';

export type Release = { build: number; url: string; size: number };
export type UpdateState =
  | { phase: 'idle' | 'checking' | 'current' | 'offline' }
  | { phase: 'available'; release: Release }
  | { phase: 'downloading'; release: Release; progress: number }
  | { phase: 'installing'; release: Release }
  | { phase: 'failed'; release: Release };

let state: UpdateState = { phase: 'idle' };
let laterFor = 0;
let lastCheck = 0;
const listeners = new Set<() => void>();
const set = (s: UpdateState) => {
  state = s;
  listeners.forEach((l) => l());
};

type GhRelease = { tag_name: string; draft: boolean; prerelease: boolean; assets: { name: string; size: number; browser_download_url: string }[] };

/** Newest APK release for this app's mode (live or demo), or null. */
async function newest(): Promise<Release | null> {
  const res = await fetch(`https://api.github.com/repos/${REPO}/releases?per_page=15`, { headers: { Accept: 'application/vnd.github+json' } });
  if (!res.ok) throw new Error(`GitHub ${res.status}`);
  const list = (await res.json()) as GhRelease[];
  for (const r of list) {
    const m = /^apk-(\d+)$/.exec(r.tag_name);
    if (!m || r.draft || r.prerelease) continue;
    const apk = r.assets.find((a) => a.name.endsWith('.apk') && a.name.includes(`-${MODE}-`));
    if (apk) return { build: Number(m[1]), url: apk.browser_download_url, size: apk.size };
  }
  return null;
}

/** Ask GitHub for a newer build. `force` skips the wait, for the Settings row. */
export async function checkForUpdate(force = false) {
  if (!updatesSupported) return;
  if (state.phase === 'downloading' || state.phase === 'installing' || state.phase === 'checking') return;
  if (!force && Date.now() - lastCheck < EVERY) return;
  lastCheck = Date.now();
  const before = state;
  set({ phase: 'checking' });
  try {
    const r = await newest();
    set(r && r.build > BUILD ? { phase: 'available', release: r } : { phase: 'current' });
  } catch {
    // Keep an update already found. Losing it because one check failed would hide the card.
    set(before.phase === 'available' || before.phase === 'failed' ? before : { phase: 'offline' });
  }
}

const apkFile = (build: number) => new File(Paths.cache, `vibecheck-${build}.apk`);

/** Download the APK, then open Android's installer. Android asks once to allow installs from VibeCheck. */
export async function installUpdate() {
  if (!updatesSupported) return;
  if (state.phase !== 'available' && state.phase !== 'failed' && state.phase !== 'installing') return;
  const release = state.release;
  const file = apkFile(release.build);
  try {
    // A finished download from an earlier tap is reused. A partial one is replaced.
    if (!(file.exists && file.size === release.size)) {
      set({ phase: 'downloading', release, progress: 0 });
      await File.downloadFileAsync(release.url, file, {
        idempotent: true,
        onProgress: ({ bytesWritten, totalBytes }) => set({ phase: 'downloading', release, progress: Math.min(1, bytesWritten / (totalBytes > 0 ? totalBytes : release.size)) }),
      });
    }
    set({ phase: 'installing', release });
    await File.preview(file, { mimeType: 'application/vnd.android.package-archive' });
  } catch {
    // No installer handoff on this phone: let the browser download it instead. The person taps the file to install.
    set({ phase: 'failed', release });
    Linking.openURL(release.url).catch(() => Linking.openURL(RELEASES).catch(() => {}));
  }
}

/** Hide the Home card until the next build comes out. Settings still offers it. */
export function updateLater() {
  if (state.phase !== 'available' && state.phase !== 'failed') return;
  laterFor = state.release.build;
  AsyncStorage.setItem(LATER_KEY, String(laterFor)).catch(() => {});
  set({ ...state });
}

/** Old APKs left in the cache after an update. They are 60 MB each. */
function sweep() {
  try {
    for (const f of new Directory(Paths.cache).list()) {
      const m = /^vibecheck-(\d+)\.apk$/.exec(f.name);
      if (m && Number(m[1]) <= BUILD && f instanceof File) f.delete();
    }
  } catch {
    // Nothing to clean, or the cache is not readable. Either way it is harmless.
  }
}

let started = false;
/** Checks on launch and whenever the app comes back to the front. Call once, from the root layout. */
export function useUpdateWatcher() {
  useEffect(() => {
    if (!updatesSupported || started) return;
    started = true;
    sweep();
    AsyncStorage.getItem(LATER_KEY)
      .then((v) => {
        laterFor = Number(v) || 0;
      })
      .catch(() => {})
      .finally(() => checkForUpdate());
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'active') checkForUpdate();
    });
    return () => {
      sub.remove();
      started = false;
    };
  }, []);
}

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

export function useAppUpdate() {
  const s = useSyncExternalStore(subscribe, () => state);
  const hidden = (s.phase === 'available' || s.phase === 'failed') && s.release.build === laterFor;
  return { state: s, showCard: updatesSupported && s.phase !== 'idle' && s.phase !== 'checking' && s.phase !== 'current' && s.phase !== 'offline' && !hidden };
}
