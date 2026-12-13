import { useSyncExternalStore } from 'react';

// The website draws Skia effects with CanvasKit, a WebAssembly build of Skia (about 3 MB over the wire).
// It loads after the first screen is up. Until then the effects show a plain version, then switch over.
let ready = false;
let started = false;
const listeners = new Set<() => void>();

export function loadSkiaWeb() {
  if (started || typeof window === 'undefined') return;
  started = true;
  import('@shopify/react-native-skia/lib/module/web')
    .then(({ LoadSkiaWeb }) => LoadSkiaWeb({ locateFile: () => '/canvaskit.wasm' }))
    .then(() => {
      ready = true;
      listeners.forEach((l) => l());
    })
    // No WebAssembly or a failed download: the plain versions stay. Nothing breaks.
    .catch((e) => console.warn('[skia-web] not loaded', e));
}

export function useSkiaReady(): boolean {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => ready,
    () => false,
  );
}
