import type { QueryClient } from '@tanstack/react-query';
import { bumpSent, patchMessage, time } from './chatLive';
import { NoSignal } from './noSignal';
import { repo } from './repo';
import type { Message, Outgoing, Profile } from './types';

/** One line per chat, so messages land in the order you wrote them. */
const lines = new Map<string, Promise<unknown>>();
const busy = new Set<string>();
let onRefusal: ((chatId: string, why: string) => void) | null = null;
export const hearRefusals = (f: typeof onRefusal) => {
  onRefusal = f;
};

function queue(qc: QueryClient, chatId: string, out: Outgoing, quiet = false) {
  if (busy.has(out.id)) return;
  busy.add(out.id);
  const next = (lines.get(chatId) ?? Promise.resolve()).then(async () => {
    // Trying again by itself changes nothing on screen until it works.
    if (!quiet) patchMessage(qc, chatId, out.id, (m) => ({ ...m, status: 'sending' }));
    try {
      const createdAt = await repo.sendMessage(chatId, out);
      patchMessage(qc, chatId, out.id, (m) => ({ ...m, createdAt, status: undefined }));
      bumpSent(qc, chatId, out, createdAt);
    } catch (e) {
      const offline = e instanceof NoSignal;
      patchMessage(qc, chatId, out.id, (m) => ({ ...m, status: offline ? 'waiting' : 'failed' }));
      if (!offline) onRefusal?.(chatId, e instanceof Error ? e.message : '');
    } finally {
      busy.delete(out.id);
    }
  });
  lines.set(chatId, next);
}

/** Shows the message at once, with a clock, and sends it. */
export function post(qc: QueryClient, chatId: string, out: Outgoing, me: Profile) {
  const m: Message = { ...out, chatId, sender: me, mine: true, createdAt: new Date().toISOString(), status: 'sending', reactions: [] };
  // An answer already on its way does not know this message yet. Merging keeps it.
  qc.setQueryData<Message[]>(['messages', chatId], (old) => [...(old ?? []).filter((x) => x.id !== out.id), m]);
  queue(qc, chatId, out);
}

/** Sends what is still waiting: when the signal is back, when you return, and when the app starts again. */
export function flush(qc: QueryClient) {
  for (const [key, list] of qc.getQueriesData<Message[]>({ queryKey: ['messages'] })) {
    const chatId = String(key[1]);
    for (const m of (list ?? []).filter((x) => x.status === 'waiting' || (x.status === 'sending' && !busy.has(x.id))).sort((a, b) => time(a.createdAt) - time(b.createdAt)))
      queue(qc, chatId, { id: m.id, body: m.body, item: m.item, media: m.media, replyTo: m.replyTo, quote: m.quote, forwarded: m.forwarded, mentions: m.mentions }, m.status === 'waiting');
  }
}
export const anyWaiting = (qc: QueryClient) => qc.getQueriesData<Message[]>({ queryKey: ['messages'] }).some(([, l]) => l?.some((m) => m.status === 'waiting'));
