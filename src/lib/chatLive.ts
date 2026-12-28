import type { QueryClient } from '@tanstack/react-query';
import { AppState } from 'react-native';
import { useSyncExternalStore } from 'react';
import { showBanner } from './banner';
import { keepChats } from './chatStore';
import { GONE, mediaName } from './chatText';
import { anyWaiting, flush } from './outbox';
import { repo } from './repo';
import type { Chat, LiveMessage, Message, Outgoing, Profile, Quote, Seen } from './types';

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
/** The whole chat again is a big download. While live works the small list of chats is the check (see checkLast). */
export const messagesEvery = (chatId: string) => (!whole.has(chatId) ? 3_000 : good() ? 5 * 60_000 : 4_000);
/** Chats whose history came from the server since the app started. Until then a chat may hold only its newest message. */
const whole = new Set<string>();
export const isWhole = (chatId: string) => whole.has(chatId);
export const chatsEvery = () => (good() ? 12_000 : 8_000);
export const time = (iso: string) => Date.parse(iso);

/** An id for a message you are about to send. */
export const newId = (): string =>
  globalThis.crypto?.randomUUID?.() ??
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    return (c === 'x' ? r : (r & 3) | 8).toString(16);
  });

let client: QueryClient | null = null;
let meId = '';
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
  // Only a photo from this phone beats the server's link. An old server link may have run out.
  const url = new Map(old.map((m) => [m.id, m.media?.url?.startsWith('http') ? undefined : m.media?.url]));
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

export async function loadMessages(qc: QueryClient, chatId: string): Promise<Message[]> {
  const now = await repo.messages(chatId);
  whole.add(chatId);
  return merge(qc.getQueryData<Message[]>(['messages', chatId]), now);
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

/** The chat you are looking at right now. */
let looking = '';
export const lookAt = (chatId: string) => {
  looking = chatId;
};
export function readLocally(qc: QueryClient, chatId: string) {
  patchChat(qc, chatId, (c) => (c.unread || c.mentioned ? { ...c, unread: 0, mentioned: false } : c));
}

/** The list of chats: the newest text, on top, unread unless you are looking at it. False when the chat is not in the list yet. */
function bump(qc: QueryClient, m: Pick<LiveMessage, 'id' | 'chatId' | 'senderId' | 'body' | 'media' | 'createdAt'>, mine: boolean, title?: string): boolean {
  const old = qc.getQueryData<Chat[]>(['chats']);
  const c = old?.find((x) => x.id === m.chatId);
  if (!old || !c) return false;
  if (time(c.lastAt) > time(m.createdAt) || c.lastId === m.id) return true;
  const next: Chat = { ...c, lastId: m.id, lastText: m.body || (m.media ? mediaName[m.media.kind] : title ? `Sent ${title}` : c.lastText), lastSenderId: m.senderId, lastAt: m.createdAt, unread: mine || looking === m.chatId ? 0 : c.unread + 1 };
  const rest = old.filter((x) => x !== c);
  const at = next.pinned ? 0 : rest.filter((x) => x.pinned).length;
  qc.setQueryData<Chat[]>(['chats'], [...rest.slice(0, at), next, ...rest.slice(at)]);
  return true;
}
export function bumpSent(qc: QueryClient, chatId: string, out: Outgoing, createdAt: string) {
  if (!bump(qc, { id: out.id, chatId, senderId: meId, body: out.body, media: out.media, createdAt }, true, out.item?.title)) qc.invalidateQueries({ queryKey: ['chats'] });
}

/** A notification about a message holds its text and sender. Shows it in the chat, also when the network is not ready yet. */
export function showFromNotice(n: Record<string, unknown> | undefined, at: number) {
  const chatId = typeof n?.url === 'string' ? /^\/chats\/([0-9a-f-]+)$/.exec(n.url)?.[1] : undefined;
  if (!n || !chatId || typeof n.message !== 'string' || typeof n.actor !== 'string' || typeof n.body !== 'string') return;
  const name = String(n.title ?? '').split(/ mentioned you in | in | sent you /)[0] || 'Friend';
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
export type Tick = 'sending' | 'waiting' | 'failed' | 'sent' | 'delivered' | 'read';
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

const fetching = new Map<string, ReturnType<typeof setTimeout>>();
/** Several in a row become one request. */
function fetchSoon(qc: QueryClient, chatId: string) {
  if (fetching.has(chatId)) return;
  fetching.set(chatId, setTimeout(() => {
    fetching.delete(chatId);
    qc.invalidateQueries({ queryKey: ['messages', chatId], refetchType: 'all' });
  }, 60));
}

/** While a chat is open: did the live connection skip one in the middle? */
export async function checkTail(qc: QueryClient, chatId: string) {
  const ids = await repo.newestIds(chatId);
  const have = new Set(qc.getQueryData<Message[]>(['messages', chatId])?.map((m) => m.id));
  const missed = ids.filter((id) => !have.has(id));
  if (!missed.length) return;
  fetchSoon(qc, chatId);
  // It says it works, but it skipped one. Look more often until it proves itself again.
  setTimeout(() => {
    if (good() && missed.some((id) => !heard.has(id))) {
      doubt = true;
      qc.invalidateQueries({ queryKey: ['messages', chatId] });
    }
  }, 3000);
}

/** The list names the newest message of each chat. One that is not on this phone means the live connection missed it. */
export function checkLast(qc: QueryClient, now: Chat[]) {
  for (const c of now) {
    const have = qc.getQueryData<Message[]>(['messages', c.id]);
    if (!c.lastId || !have || (whole.has(c.id) && have.some((m) => m.id === c.lastId))) continue;
    fetchSoon(qc, c.id);
    if (good() && c.lastSenderId !== meId && !heard.has(c.lastId)) {
      const id = c.lastId;
      // The live copy sometimes lands a moment after the list.
      setTimeout(() => {
        if (heard.has(id)) return;
        doubt = true;
        qc.invalidateQueries({ queryKey: ['messages'] });
      }, 3000);
    }
  }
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
  meId = me.id;
  // Chats not on screen refresh too, and stay as long as the app runs.
  qc.setQueryDefaults(['messages'], { queryFn: ({ queryKey }) => loadMessages(qc, String(queryKey[1])), gcTime: Infinity });
  qc.setQueryDefaults(['chats'], { gcTime: Infinity });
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
        const full: Message = { id: m.id, chatId: m.chatId, sender, mine, body: m.body, createdAt: m.createdAt, media: m.media, replyTo: m.replyTo, quote: quoted && quoteOf(quoted), forwarded: m.forwarded, editedAt: m.editedAt, deleted: m.deleted, mentions: m.mentions };
        // An edit or a delete only touches a message that is on this phone.
        if (isNew || qc.getQueryData<Message[]>(['messages', m.chatId])?.some((x) => x.id === m.id)) put(qc, full);
      }
      // An edit or delete of the newest message also changes the list.
      if (!isNew) {
        if (qc.getQueryData<Chat[]>(['chats'])?.find((c) => c.id === m.chatId)?.lastId === m.id) patchChat(qc, m.chatId, (c) => ({ ...c, lastText: m.deleted ? GONE : m.body || c.lastText }));
        return;
      }
      heard.add(m.id);
      doubt = false;
      const listed = bump(qc, m, mine);
      if (!mine) {
        setTypist(m.chatId, m.senderId, false);
        // Reading it says it arrived, too.
        if (looking !== m.chatId) tellDelivered();
      }
      if (!mine && looking !== m.chatId) {
        const c = qc.getQueryData<Chat[]>(['chats'])?.find((x) => x.id === m.chatId);
        const tagged = !!m.mentions?.includes(me.id);
        if (tagged) patchChat(qc, m.chatId, (x) => ({ ...x, mentioned: true }));
        const first = sender?.displayName.split(' ')[0] ?? 'Someone';
        if (c && sender && (!c.muted || tagged))
          showBanner({ id: m.id, chatId: m.chatId, from: sender, photo: c.photo?.url, title: c.isGroup ? (tagged ? `${first} mentioned you in ${c.name ?? 'a group'}` : `${first} in ${c.name ?? 'a group'}`) : sender.displayName, text: m.body || (m.media ? mediaName[m.media.kind] : 'Sent you a pick') });
      }
      // It is all here already. Only what the live copy could not carry needs the server: a title, a file, a quote or a face we do not have.
      const known = !!qc.getQueryData(['messages', m.chatId]);
      if (known && (!whole.has(m.chatId) || !sender || m.hasItem || (m.media && !mine) || (m.replyTo && !quoted))) fetchSoon(qc, m.chatId);
      if (!listed || (m.hasItem && !m.body)) qc.invalidateQueries({ queryKey: ['chats'] });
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
    doing() {
      qc.invalidateQueries({ queryKey: ['doing'] });
    },
    verdict() {
      qc.invalidateQueries({ queryKey: ['chat-verdicts'] });
    },
    state(now) {
      if (now === up) return;
      up = now;
      // Back: fetch what came in meanwhile, and send what waited. Gone: start looking more often.
      refresh();
      if (now) flush(qc);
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
  // Still nothing after a while: try the waiting ones anyway.
  const again = setInterval(() => {
    if (here() && anyWaiting(qc)) flush(qc);
  }, 5_000);
  const unkeep = keepChats(qc, me.id, () => flush(qc));
  const state = AppState.addEventListener('change', (s) => {
    if (s === 'active') {
      beat();
      tellDelivered();
      flush(qc);
    } else if (s === 'background') repo.iAm(false).catch(() => {});
  });
  return () => {
    clearInterval(pulse);
    clearInterval(again);
    unkeep();
    state.remove();
    client = null;
    up = false;
    doubt = false;
    heard.clear();
    whole.clear();
    stop();
  };
}
