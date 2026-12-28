import type { QueryClient } from '@tanstack/react-query';
import { repo } from './repo';
import type { Message } from './types';

/**
 * New chat messages, live, for every chat you are in. While the live connection works the screens only double-check
 * now and then. While it does not, they look every few seconds, so a message never waits for you to refresh.
 */
let up = false;
/** The live connection says it works, but a message came in without it. */
let doubt = false;
const heard = new Set<string>();

const good = () => up && !doubt;
export const messagesEvery = () => (good() ? 10_000 : 4_000);
export const chatsEvery = () => (good() ? 30_000 : 8_000);

export function startChat(qc: QueryClient): () => void {
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['messages'] });
    qc.invalidateQueries({ queryKey: ['chats'] });
  };
  const stop = repo.onChat(
    (chatId, messageId) => {
      heard.add(messageId);
      doubt = false;
      // While you are sending, your own bubbles are still on their way. The send refreshes the chat when it is done.
      if (!qc.isMutating({ mutationKey: ['send', chatId] })) qc.invalidateQueries({ queryKey: ['messages', chatId], refetchType: 'all' });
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
  const fresh = now.slice(-20).filter((m) => !m.mine && !known.has(m.id));
  if (!fresh.length) return;
  // The live copy sometimes lands a moment after the list.
  setTimeout(() => {
    if (!good() || fresh.every((m) => heard.has(m.id))) return;
    doubt = true;
    lookAgain();
  }, 3000);
}
