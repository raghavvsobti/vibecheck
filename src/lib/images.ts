import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

/**
 * Some networks block or drop TMDB's picture server, and the first try often fails while a phone wakes its connection.
 * So a picture gets more than one chance: the usual address, TMDB's second address, then a copy through our own site.
 * The route that works is remembered, so the rest of the posters go straight there.
 */
const TMDB = 'https://image.tmdb.org/';
const ROUTES = [TMDB, 'https://media.themoviedb.org/', 'https://vibecheck-landing-nu.vercel.app/img/'];
let best = 0;

/** Addresses to try for one picture, the most promising first. */
export function routesFor(uri: string): string[] {
  if (!uri.startsWith(TMDB)) return [uri];
  const path = uri.slice(TMDB.length);
  return ROUTES.map((_, i) => ROUTES[(best + i) % ROUTES.length] + path);
}

const waiting = new Set<() => void>();
/** Gives every picture that failed another go. Called on pull to refresh and when you come back to the app. */
export const retryImages = () => [...waiting].forEach((f) => f());
AppState.addEventListener('change', (s) => {
  if (s === 'active') retryImages();
});

const PAUSES = [3000, 12000, 45000];

/** The address to load now, or undefined while there is nothing to show. Give `key` to the image so a new try really starts over. */
export function useImage(uri?: string) {
  const [at, setAt] = useState({ uri, step: 0, round: 0, down: false });
  // A different picture in the same place starts fresh.
  const now = at.uri === uri ? at : { uri, step: 0, round: 0, down: false };
  const { step, round, down } = now;
  // Fixed for a whole round: `best` may change while other posters load.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const routes = useMemo(() => (uri ? routesFor(uri) : []), [uri, round]);
  const src = down ? undefined : routes[step];

  const onError = useCallback(() => {
    setAt((o) => {
      const cur = o.uri === uri ? o : { uri, step: 0, round: 0, down: false };
      return cur.step + 1 < routes.length ? { ...cur, step: cur.step + 1 } : { ...cur, down: true };
    });
  }, [uri, routes.length]);
  const onLoad = useCallback(() => {
    const i = ROUTES.findIndex((r) => src?.startsWith(r));
    if (i >= 0) best = i;
  }, [src]);

  useEffect(() => {
    if (!down || !uri) return;
    const again = () => setAt((o) => (o.uri === uri && o.down ? { uri, step: 0, round: o.round + 1, down: false } : o));
    waiting.add(again);
    const t = PAUSES[round] ? setTimeout(again, PAUSES[round]) : null;
    return () => {
      waiting.delete(again);
      if (t) clearTimeout(t);
    };
  }, [down, uri, round]);

  return { src, key: `${src}#${round}`, onError, onLoad };
}
