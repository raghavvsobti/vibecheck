import type { QueryClient } from '@tanstack/react-query';
import { AppState } from 'react-native';
import { useSyncExternalStore } from 'react';
import { GONE, mediaName } from './chatText';
import { repo } from './repo';
import type { Chat, LiveMessage, Message, Profile, Quote, Seen } from './types';

/**
 * Chat over a websocket, for every chat you are in. Messages, ticks, typing, reactions and who is online come that way
 * and go straight on screen. While the live connection works the screens only double-check now and then. While it does
 * not, they look every few seconds, so a message never waits for you to refresh.
 */
let up = false;
/** The live connection says it works, but a message came in without it. */
let doubt = false;
const heard = new Set<string>();

const good = () => up && !doubt;
export const messagesEvery = () => (good() ? 10_000 : 4_000);
export const chatsEvery = () => (good() ? 30_000 : 8_000);
export const time = (iso: string) => Date.parse(iso);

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

const patch = (qc: QueryClient, chatId: string, change: (list: Message[]) => Message[]) => qc.setQueryData<Message[]>(['messages', chatId], (old) => change(old ?? []));
export const patchMessage = (qc: QueryClient, chatId: string, id: string, change: (m: Message) => Message) => patch(qc, chatId, (l) => l.map((m) => (m.id === id ? change(m) : m)));

/** Puts a message in its chat without asking the server. A cut-off copy never replaces the full one. */
function put(qc: QueryClient, m: Message, cutOff = false) {
  patch(qc, m.chatId, (old) => {
    const had = old.find((x) => x.id === m.id);
    if (had && cutOff) return old;
    // Keep what the live row does not carry: the photo already on screen, reactions, the title.
    const full: Message = had ? { ...m, item: m.deleted ? undefined : had.item, reactions: m.deleted ? [] : had.reactions, quote: m.quote ?? had.quote, media: m.media && { ...m.media, url: had.media?.url ?? m.media.url } } : m;
    const list = had ? old.map((x) => (x.id === m.id ? full : x)) : [...old, full];
    return list.sort((a, b) => time(a.createdAt) - time(b.createdAt));
  });
}

/** What the server says, plus what only this phone has: messages still going out, and older pages you scrolled to. */
export function merge(old: Message[] | undefined, now: Message[]): Message[] {
  if (!old?.length) return now;
  const ids = new Set(now.map((m) => m.id));
  const url = new Map(old.map((m) => [m.id, m.media?.url]));
  const first = now[0] ? time(now[0].createdAt) : Infinity;
  const older = now.length >= 100 ? old.filter((m) => !ids.has(m.id) && !m.status && time(m.createdAt) < first) : [];
  const leaving = old.filter((m) => !ids.has(m.id) && m.status);
  // A photo you sent keeps showing from your phone, so it does not blink.
  return [...older, ...now.map((m) => (m.media && url.get(m.id) ? { ...m, media: { ...m.media, url: url.get(m.id) } } : m)), ...leaving];
}

/** Ticks only move forward. An answer that left the server a moment before a live tick must not take it back. */
export function mergeChats(old: Chat[] | undefined, now: Chat[]): Chat[] {
  const later = (a: string, b: string) => (time(a) > time(b) ? a : b);
  return now.map((c) => {
    const was = old?.find((x) => x.id === c.id)?.receipts;
    return was ? { ...c, receipts: c.receipts?.map((r) => { const o = was.find((x) => x.userId === r.userId); return o ? { ...r, deliveredAt: later(r.deliveredAt, o.deliveredAt), readAt: later(r.readAt, o.readAt) } : r; }) } : c;
  });
}

/** Someone from this chat, from what is already on the phone. */
function person(qc: QueryClient, chatId: string, id: string): Profile | undefined {
  return (
    qc.getQueryData<Chat[]>(['chats'])?.find((c) => c.id === chatId)?.members.find((p) => p.id === id) ??
    qc.getQueryData<Message[]>(['messages', chatId])?.find((m) => m.sender.id === id)?.sender ??
    qc.getQueryData<Profile[]>(['friends'])?.find((p) => p.id === id)
  );
}

export const quoteOf = (m: Message): Quote => ({
  id: m.id,
  senderId: m.sender.id,
  name: m.mine ? 'You' : m.sender.displayName,
  text: m.deleted ? GONE : m.body || (m.media ? mediaName[m.media.kind] : (m.item?.title ?? 'A pick')),
  kind: m.media?.kind,
  url: m.media?.kind === 'image' ? m.media.url : undefined,
});

const patchChat = (qc: QueryClient, chatId: string, change: (c: Chat) => Chat) => qc.setQueryData<Chat[]>(['chats'], (old) => old?.map((c) => (c.id === chatId ? change(c) : c)));

/** The list of chats: the newest text, on top, unread unless you are looking at it. */
function bump(qc: QueryClient, m: LiveMessage, mine: boolean) {
  const open = !!qc.getQueryCache().find({ queryKey: ['messages', m.chatId] })?.getObserversCount();
  qc.setQueryData<Chat[]>(['chats'], (old) => {
    const c = old?.find((x) => x.id === m.chatId);
    if (!old || !c || time(c.lastAt) >= time(m.createdAt)) return old;
    const next: Chat = { ...c, lastId: m.id, lastText: m.body || (m.media ? mediaName[m.media.kind] : c.lastText), lastSenderId: m.senderId, lastAt: m.createdAt, unread: mine || open ? c.unread : c.unread + 1 };
    const rest = old.filter((x) => x !== c);
    const at = next.pinned ? 0 : rest.filter((x) => x.pinned).length;
    return [...rest.slice(0, at), next, ...rest.slice(at)];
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

// --- Typing ---------------------------------------------------------------------------
/** chat -> person -> when their "typing" runs out. */
const typing = new Map<string, Map<string, ReturnType<typeof setTimeout>>>();
let typingNow: Record<string, string[]> = {};
const typingListeners = new Set<() => void>();
const NOBODY: string[] = [];
function setTypist(chatId: string, userId: string, on: boolean) {
  const people = typing.get(chatId) ?? new Map();
  const had = people.get(userId);
  if (!on && !had) return;
  if (had) clearTimeout(had);
  if (on) people.set(userId, setTimeout(() => setTypist(chatId, userId, false), 6000));
  else people.delete(userId);
  typing.set(chatId, people);
  if (on && had) return;
  typingNow = { ...typingNow, [chatId]: [...people.keys()] };
  typingListeners.forEach((l) => l());
}
/** Who is typing in this chat right now. */
export const useTyping = (chatId: string): string[] =>
  useSyncExternalStore(
    (l) => {
      typingListeners.add(l);
      return () => typingListeners.delete(l);
    },
    () => typingNow[chatId] ?? NOBODY,
    () => NOBODY,
  );

// --- Ticks -----------------------------------------------------------------------------
export type Tick = 'sending' | 'failed' | 'sent' | 'delivered' | 'read';
let blue = true;
/** With your own read receipts off, you do not see other people's. */
export const blueTicks = (on?: boolean) => (on === undefined ? blue : (blue = on));
/** In a group: delivered or read once it is so for everyone. */
export function tickOf(m: Pick<Message, 'status' | 'createdAt'>, receipts: Chat['receipts']): Tick {
  if (m.status) return m.status;
  if (!receipts?.length) return 'sent';
  const at = time(m.createdAt);
  if (blue && receipts.every((r) => time(r.readAt) >= at)) return 'read';
  if (receipts.every((r) => Math.max(time(r.deliveredAt), time(r.readAt)) >= at)) return 'delivered';
  return 'sent';
}

let telling: ReturnType<typeof setTimeout> | null = null;
/** Tells senders their messages reached this phone. Several at once become one call. */
export function tellDelivered() {
  telling ??= setTimeout(() => {
    telling = null;
    repo.markDelivered().catch(() => {});
  }, 250);
}

const BEAT = 45_000;

export function startChat(qc: QueryClient, me: Profile): () => void {
  client = qc;
  early.forEach((m) => put(qc, m, true));
  early = [];
  const lastTyped = new Map<string, string | null>();
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['messages'] });
    qc.invalidateQueries({ queryKey: ['chats'] });
  };
  const stop = repo.onChat({
    message(m, isNew) {
      const mine = m.senderId === me.id;
      const sender = mine ? me : person(qc, m.chatId, m.senderId);
      const quoted = m.replyTo ? qc.getQueryData<Message[]>(['messages', m.chatId])?.find((x) => x.id === m.replyTo) : undefined;
      // The live connection carries the message itself. A shared title needs its poster, so that one waits for the fetch.
      if (sender && (!m.hasItem || !isNew)) {
        const full: Message = { id: m.id, chatId: m.chatId, sender, mine, body: m.body, createdAt: m.createdAt, media: m.media, replyTo: m.replyTo, quote: quoted && quoteOf(quoted), forwarded: m.forwarded, editedAt: m.editedAt, deleted: m.deleted };
        // An edit or a delete only touches a message that is on this phone.
        if (isNew || qc.getQueryData<Message[]>(['messages', m.chatId])?.some((x) => x.id === m.id)) put(qc, full);
      }
      if (!isNew) return void qc.invalidateQueries({ queryKey: ['chats'] });
      heard.add(m.id);
      doubt = false;
      bump(qc, m, mine);
      if (!mine) {
        setTypist(m.chatId, m.senderId, false);
        tellDelivered();
      }
      qc.invalidateQueries({ queryKey: ['messages', m.chatId], refetchType: 'all' });
      qc.invalidateQueries({ queryKey: ['chats'] });
    },
    member(r) {
      if (r.userId === me.id) return;
      patchChat(qc, r.chatId, (c) => ({ ...c, receipts: (c.receipts ?? []).map((x) => (x.userId === r.userId ? { userId: r.userId, deliveredAt: r.deliveredAt, readAt: r.readAt } : x)) }));
      const key = r.chatId + r.userId;
      // The row also changes for ticks. Only a new typing time means typing.
      if (r.typingAt && r.typingAt !== lastTyped.get(key) && time(r.typingAt) > Math.max(time(r.readAt), time(r.deliveredAt))) setTypist(r.chatId, r.userId, true);
      if (!r.typingAt) setTypist(r.chatId, r.userId, false);
      lastTyped.set(key, r.typingAt);
    },
    reaction(r) {
      patchMessage(qc, r.chatId, r.messageId, (m) => ({ ...m, reactions: [...(m.reactions ?? []).filter((x) => x.userId !== r.userId), ...(r.emoji ? [{ userId: r.userId, emoji: r.emoji }] : [])] }));
    },
    seen(userId, s) {
      if (userId !== me.id) qc.setQueryData<Record<string, Seen>>(['seen'], (old) => ({ ...old, [userId]: s }));
    },
    verdict() {
      qc.invalidateQueries({ queryKey: ['chat-verdicts'] });
    },
    state(now) {
      if (now === up) return;
      up = now;
      // Back: fetch what came in meanwhile. Gone: start looking more often.
      refresh();
    },
  });

  const here = () => AppState.currentState !== 'background' && AppState.currentState !== 'inactive';
  const beat = () => {
    if (here()) repo.iAm(true).catch(() => {});
  };
  beat();
  tellDelivered();
  repo.chatPrivacy().then((p) => blueTicks(p.read), () => {});
  const pulse = setInterval(beat, BEAT);
  const state = AppState.addEventListener('change', (s) => {
    if (s === 'active') {
      beat();
      tellDelivered();
    } else if (s === 'background') repo.iAm(false).catch(() => {});
  });
  return () => {
    clearInterval(pulse);
    state.remove();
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
  const last = before.length ? time(before[before.length - 1].createdAt) : 0;
  const fresh = now.slice(-20).filter((m) => !m.mine && !known.has(m.id) && time(m.createdAt) > last);
  if (!fresh.length) return;
  // The live copy sometimes lands a moment after the list.
  setTimeout(() => {
    if (!good() || fresh.every((m) => heard.has(m.id))) return;
    doubt = true;
    lookAgain();
  }, 3000);
}
