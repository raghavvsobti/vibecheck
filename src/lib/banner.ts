import { AppState } from 'react-native';
import { useSyncExternalStore } from 'react';
import type { Profile } from './types';

/** A message from another chat while you use the app: a strip that slides in from the top. */
export type Banner = { id: string; chatId: string; title: string; text: string; from?: Profile; photo?: string };
let now: Banner | null = null;
let path = '';
const shown = new Set<string>();
const listeners = new Set<() => void>();
const set = (b: Banner | null) => {
  now = b;
  listeners.forEach((l) => l());
};
/** The list of chats already shows it, and so does the chat itself. */
const visible = (chatId: string) => path === '/chats' || path === `/chats/${chatId}`;

export function bannerPath(p: string) {
  path = p;
  if (now && visible(now.chatId)) set(null);
}
export function showBanner(b: Banner) {
  if (AppState.currentState === 'background' || shown.has(b.id) || visible(b.chatId)) return;
  shown.add(b.id);
  set(b);
}
export const hideBanner = (id?: string) => {
  if (!id || now?.id === id) set(null);
};
export const useBanner = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => now,
    () => null,
  );
