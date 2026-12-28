import AsyncStorage from '@react-native-async-storage/async-storage';
import type { QueryClient } from '@tanstack/react-query';
import { Platform } from 'react-native';
import type { Chat, Message } from './types';

/**
 * Keeps your recent chats on the phone, so a chat opens at once and also with no signal, and unsent messages and drafts
 * survive closing the app. It stays in the app's own storage and goes when you sign out.
 * The website keeps nothing: other people may use that computer.
 */
const KEY = 'vibecheck-chats';
const ON = Platform.OS !== 'web';
const CHATS = 15;
const MESSAGES = 40;

type Saved = { v: 1; me: string; chats: Chat[]; messages: Record<string, Message[]>; drafts: Record<string, string> };
let owner = '';
let drafts: Record<string, string> = {};
let timer: ReturnType<typeof setTimeout> | null = null;

// A server link stops working after a day, but the phone finds the photo it already loaded by its path. Files the app made
// itself may be gone after a restart, so those links only stay on messages that still have to go out.
const kept = (url: string | undefined) => (url?.startsWith('http') ? url : undefined);
const lean = (m: Message): Message => ({ ...m, media: m.media && { ...m.media, url: m.status ? m.media.url : kept(m.media.url) }, quote: m.quote && { ...m.quote, url: undefined } });

async function save(qc: QueryClient) {
  const me = owner;
  const chats = qc.getQueryData<Chat[]>(['chats']);
  if (!ON || !me || !chats) return;
  const messages: Saved['messages'] = {};
  for (const c of chats) {
    const all = qc.getQueryData<Message[]>(['messages', c.id]);
    if (!all?.length) continue;
    // Unsent ones always stay, whatever the chat's place in the list.
    const keep = Object.keys(messages).length < CHATS ? all.slice(-MESSAGES) : all.filter((m) => m.status);
    if (keep.length) messages[c.id] = keep.map(lean);
  }
  await AsyncStorage.setItem(KEY, JSON.stringify({ v: 1, me, chats, messages, drafts } satisfies Saved)).catch(() => {});
  // Signed out while this was being written: take it back out.
  if (owner !== me) await AsyncStorage.removeItem(KEY).catch(() => {});
}
const soon = (qc: QueryClient) => {
  timer ??= setTimeout(() => {
    timer = null;
    save(qc);
  }, 1500);
};

let store: QueryClient | null = null;
/** Fills in what was here last time, then keeps saving. `onReady` runs once the old copy is in. */
export function keepChats(qc: QueryClient, me: string, onReady: () => void): () => void {
  let stopped = false;
  if (owner !== me) drafts = {};
  owner = me;
  store = qc;
  (async () => {
    const raw = ON ? await AsyncStorage.getItem(KEY).catch(() => null) : null;
    if (stopped) return;
    try {
      const s = raw ? (JSON.parse(raw) as Saved) : null;
      if (s?.v === 1 && s.me === me) {
        // Marked as old, so every screen still asks the server.
        if (!qc.getQueryData(['chats'])) qc.setQueryData(['chats'], s.chats, { updatedAt: 1 });
        for (const [id, list] of Object.entries(s.messages)) {
          const now = qc.getQueryData<Message[]>(['messages', id]);
          if (!now) qc.setQueryData(['messages', id], list, { updatedAt: 1 });
          else {
            const unsent = list.filter((m) => m.status && !now.some((x) => x.id === m.id));
            if (unsent.length) qc.setQueryData(['messages', id], [...now, ...unsent]);
          }
        }
        drafts = { ...s.drafts, ...drafts };
      }
    } catch {
      // Unreadable: start clean.
    }
    onReady();
  })();
  const unsubscribe = qc.getQueryCache().subscribe((e) => {
    const k = e.query.queryKey[0];
    if (e.type === 'updated' && e.action.type === 'success' && (k === 'chats' || k === 'messages')) soon(qc);
  });
  return () => {
    stopped = true;
    unsubscribe();
    if (timer) {
      clearTimeout(timer);
      timer = null;
      save(qc);
    }
  };
}

export async function forgetChats() {
  owner = '';
  drafts = {};
  if (timer) clearTimeout(timer);
  timer = null;
  await AsyncStorage.removeItem(KEY).catch(() => {});
}

export const draftOf = (chatId: string) => drafts[chatId] ?? '';
export function keepDraft(chatId: string, text: string) {
  if (text.trim()) drafts[chatId] = text;
  else delete drafts[chatId];
  if (store) soon(store);
}
