import type { QueryClient } from '@tanstack/react-query';
import { repo } from './repo';
import type { Chat, LiveMessage, Message, Profile } from './types';

/**
 * New chat messages over a websocket, for every chat you are in. The message itself comes that way and goes straight on screen. While the live connection works the screens only double-check
 * now and then. While it does not, they look every few seconds, so a message never waits for you to refresh.
 */
let up = false;
/** The live connection says it works, but a message came in without it. */
let doubt = false;
const heard = new Set<string>();

const good = () => up && !doubt;
export const messagesEvery = () => (good() ? 10_000 : 4_000);
export const chatsEvery = () => (good() ? 30_000 : 8_000);

/** An id for a message you are about to send. */
export const newId = (): string =>
  globalThis.crypto?.randomUUID?.() ??
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    return (c === 'x' ? r : (r & 3) | 8).toString(16);
  });

let client: QueryClient | null = null;
/** From a tap that came before the app was ready. */
let early: Message[] = [];

/** Puts a message in its chat without asking the server. A cut-off copy never replaces the full one. */
function put(qc: QueryClient, m: Message, cutOff = false) {
  qc.setQueryData<Message[]>(['messages', m.chatId], (old = []) => {
    const at = old.findIndex((x) => x.id === m.id);
    if (at >= 0) return cutOff ? old : old.map((x, i) => (i === at ? { ...x, body: m.body, createdAt: m.createdAt } : x));
    return [...old, m];
  });
}

/** Someone from this chat, from what is already on the phone. */
function person(qc: QueryClient, chatId: string, id: string): Profile | undefined {
  return (
    qc.getQueryData<Message[]>(['messages', chatId])?.find((m) => m.sender.id === id)?.sender ??
    qc.getQueryData<Chat[]>(['chats'])?.find((c) => c.id === chatId)?.members.find((p) => p.id === id) ??
    qc.getQueryData<Profile[]>(['friends'])?.find((p) => p.id === id)
  );
}

/** The list of chats: the newest text, on top, unread unless you are looking at it. */
function bump(qc: QueryClient, m: LiveMessage, mine: boolean) {
  const open = !!qc.getQueryCache().find({ queryKey: ['messages', m.chatId] })?.getObserversCount();
  qc.setQueryData<Chat[]>(['chats'], (old) => {
    const c = old?.find((x) => x.id === m.chatId);
    if (!old || !c || c.lastAt >= m.createdAt) return old;
    return [{ ...c, lastText: m.body || c.lastText, lastSenderId: m.senderId, lastAt: m.createdAt, unread: mine || open ? c.unread : c.unread + 1 }, ...old.filter((x) => x !== c)];
  });
}

/** A notification about a message holds its text and sender. Shows it in the chat, also when the network is not ready yet. */
export function showFromNotice(n: Record<string, unknown> | undefined, at: number) {
  const chatId = typeof n?.url === 'string' ? /^\/chats\/([0-9a-f-]+)$/.exec(n.url)?.[1] : undefined;
  if (!n || !chatId || typeof n.message !== 'string' || typeof n.actor !== 'string' || typeof n.body !== 'string') return;
  const name = String(n.title ?? '').split(' in ')[0] || 'Friend';
  const m: Message = { id: n.message, chatId, sender: { id: n.actor, handle: '', displayName: name, isPublic: false }, mine: false, body: n.body, createdAt: new Date(at).toISOString() };
  if (client) put(client, { ...m, sender: person(client, chatId, m.sender.id) ?? m.sender }, true);
  else early.push(m);
}

export function startChat(qc: QueryClient, me: Profile): () => void {
  client = qc;
  early.forEach((m) => put(qc, m, true));
  early = [];
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['messages'] });
    qc.invalidateQueries({ queryKey: ['chats'] });
  };
  const stop = repo.onChat(
    (m) => {
      heard.add(m.id);
      doubt = false;
      const mine = m.senderId === me.id;
      const sender = mine ? me : person(qc, m.chatId, m.senderId);
      // The live connection carries the message itself. A shared title needs its poster, so that one waits for the fetch.
      if (sender && !m.hasItem) put(qc, { id: m.id, chatId: m.chatId, sender, mine, body: m.body, createdAt: m.createdAt });
      bump(qc, m, mine);
      // While you are sending, your own bubbles are still on their way. The send refreshes the chat when it is done.
      if (!qc.isMutating({ mutationKey: ['send', m.chatId] })) qc.invalidateQueries({ queryKey: ['messages', m.chatId], refetchType: 'all' });
      qc.invalidateQueries({ queryKey: ['chats'] });
    },
    (now) => {
      if (now === up) return;
      up = now;
      // Back: fetch what came in meanwhile. Gone: start looking more often.
      refresh();
    },
  );
  return () => {
    client = null;
    up = false;
    doubt = false;
    heard.clear();
    stop();
  };
}

/** Compares a fresh list with the one on screen. A friend's message the live connection never mentioned means it is not to be trusted. */
export function checkHeard(before: Message[] | undefined, now: Message[], lookAgain: () => void) {
  if (!before || !good()) return;
  const known = new Set(before.map((m) => m.id));
  const last = before.at(-1)?.createdAt ?? '';
  const fresh = now.slice(-20).filter((m) => !m.mine && !known.has(m.id) && m.createdAt > last);
  if (!fresh.length) return;
  // The live copy sometimes lands a moment after the list.
  setTimeout(() => {
    if (!good() || fresh.every((m) => heard.has(m.id))) return;
    doubt = true;
    lookAgain();
  }, 3000);
}
