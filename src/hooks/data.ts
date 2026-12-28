import { keepPreviousData, useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { cachedItem } from '@/lib/cachedItem';
import { recommend } from '@/lib/recommend';
import { usePassed } from '@/state/prefs';
import { getNear, onNearChange, type NearPlace } from '@/lib/near';
import { chatsEvery, checkHeard, merge, mergeChats, messagesEvery, patchMessage } from '@/lib/chatLive';
import { repo } from '@/lib/repo';
import { emptyInfo } from '../../supabase/functions/_shared/freeMedia';
import { useAuth } from '@/state/auth';
import { listKindFor, type Category, type Chat, type CheckIn, type CheckInInput, type ItemDetails, type ItemInfo, type ListEntry, type Message, type Outgoing, type Provider, Item, ListKind, PartyInput, type Reaction, type Taste, WatchEventInput } from '@/lib/types';

export function useDebounced<T>(value: T, ms = 300): T {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export const useFeed = () => useQuery({ queryKey: ['feed'], queryFn: () => repo.feed() });
export const useFriendBirthdays = () => useQuery({ queryKey: ['birthdays'], queryFn: () => repo.friendBirthdays(), staleTime: 60 * 60 * 1000 });
export const useMyBirthday = () => useQuery({ queryKey: ['my-birthday'], queryFn: () => repo.myBirthday() });
export const useFriendsPicks = (enabled = true) => useQuery({ queryKey: ['picks'], queryFn: () => repo.friendsPicks(), enabled });
export const useActivity = () => useQuery({ queryKey: ['activity'], queryFn: () => repo.activity() });
export const useWatchPrompts = () => useQuery({ queryKey: ['prompts'], queryFn: () => repo.watchPrompts() });
export const useFriends = () => useQuery({ queryKey: ['friends'], queryFn: () => repo.friends() });
export const useLists = (kind: ListKind) => useQuery({ queryKey: ['lists', kind], queryFn: () => repo.lists(kind) });
export const useMatches = () => useQuery({ queryKey: ['matches'], queryFn: () => repo.matches() });
export const useSavedIds = () => useQuery({ queryKey: ['saved'], queryFn: () => repo.savedIds() });

const NO_INFO: ItemInfo = emptyInfo();
const NO_PROVIDERS: Provider[] = [];
const NO_COUNTS = { loved: 0, liked: 0, timepass: 0, skip: 0 };
/** `partial` means only the title is known so far: your circle's verdicts are still on the way. */
export type ItemPage = ItemDetails & { providers: Provider[]; info: ItemInfo; partial: boolean };

/**
 * A title page in three steps, each shown as it lands: the title from the card you tapped,
 * your circle's verdicts from our database, then trailer, cast and photos from outside.
 */
export function useItemDetails(id: string) {
  const qc = useQueryClient();
  const base = useQuery({ queryKey: ['item', id], queryFn: () => repo.itemDetails(id), enabled: !!id });
  const more = useQuery({ queryKey: ['item-extra', id], queryFn: () => repo.itemExtras(id), enabled: !!id, staleTime: 6 * 60 * 60 * 1000 });
  const known = useMemo(() => cachedItem(qc, id), [qc, id]);
  const data = useMemo<ItemPage | undefined>(() => {
    const item = more.data?.item ?? base.data?.item ?? (base.isError ? null : known);
    if (!item) return undefined;
    return { counts: NO_COUNTS, notes: [], ...base.data, item, partial: !base.data, providers: more.data?.providers ?? NO_PROVIDERS, info: more.data?.info ?? NO_INFO };
  }, [base.data, base.isError, more.data, known]);
  return { data, isLoading: base.isLoading, loadingMore: more.isLoading };
}
export const useProfileView = (id: string) => useQuery({ queryKey: ['profile', id], queryFn: () => repo.profileView(id) });
export const useHistory = (id: string, c: Category, enabled = true) =>
  useQuery({ queryKey: ['history', id, c], queryFn: () => repo.history(id, c), enabled });
const NO_HISTORY: CheckIn[] = [];
/** Every check-in of one person, across all categories, in one request. */
export function useAllHistory(id: string, enabled = true) {
  const { data, isLoading } = useQuery({ queryKey: ['history', id, 'all'], queryFn: () => repo.allHistory(id), enabled: enabled && !!id, staleTime: 5 * 60 * 1000 });
  return { data: data ?? NO_HISTORY, isLoading };
}
export const useMyItems = () => useQuery({ queryKey: ['my-items'], queryFn: () => repo.myItems(), staleTime: 5 * 60 * 1000 });
export const useTopTen = (id: string, c: Category) => useQuery({ queryKey: ['top10', id, c], queryFn: () => repo.topTen(id, c) });
export const useTasteMatch = (id: string, c: Category, enabled: boolean) =>
  useQuery({ queryKey: ['taste', id, c], queryFn: () => repo.tasteMatch(id, c), enabled });

/** The area restaurants and activities are searched around. Re-renders when it changes. */
export function useNear() {
  const [near, setNear] = useState<NearPlace | null>(null);
  useEffect(() => {
    getNear().then(setNear);
    return onNearChange(() => getNear().then(setNear));
  }, []);
  return near;
}

const local = (categories?: Category[]) => !!categories?.some((c) => c === 'food' || c === 'experience' || c === 'place');

export function useTrending(categories: Category[]) {
  const near = useNear();
  return useQuery({ queryKey: ['trending', categories.join(','), local(categories) ? (near?.label ?? '') : ''], queryFn: () => repo.trending(categories), staleTime: 60 * 60 * 1000 });
}

export function usePeopleSearch(q: string) {
  const d = useDebounced(q.trim());
  return useQuery({ queryKey: ['people', d], queryFn: () => repo.searchPeople(d), enabled: d.length >= 2 });
}

export function useMediaSearch(q: string, categories?: Category[]) {
  const d = useDebounced(q.trim(), 300);
  const near = useNear();
  const enabled = d.length >= 2;
  const scope = categories?.join(',') ?? 'all';
  const { data, isFetching, isLoading } = useQuery({
    queryKey: ['media', d, scope, local(categories ?? ['food']) ? (near?.label ?? '') : ''],
    queryFn: () => repo.searchMedia(d, categories),
    enabled,
    staleTime: 10 * 60 * 1000,
    // While you keep typing, the last results stay up. Never across a change of category.
    placeholderData: (old, q0) => (q0?.queryKey[2] === scope ? old : undefined),
  });
  // The text has changed but the search has not started yet: count that as searching too.
  const waiting = q.trim().length >= 2 && q.trim() !== d;
  return { data: enabled ? data : undefined, isFetching: isFetching || waiting, isLoading };
}

function useInvalidate() {
  const qc = useQueryClient();
  return (...keys: string[]) => keys.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
}

/** Undo for an instant change: remembers these queries as they were, and puts them back if the save fails. */
async function snapshot(qc: QueryClient, ...keys: string[]) {
  await Promise.all(keys.map((k) => qc.cancelQueries({ queryKey: [k] })));
  const before = keys.flatMap((k) => qc.getQueriesData({ queryKey: [k] }));
  return () => before.forEach(([key, data]) => qc.setQueryData(key, data));
}

/** Save or unsave. The button and your list change at once. */
export function useToggleSave() {
  const inv = useInvalidate();
  const qc = useQueryClient();
  return useMutation({
    mutationKey: ['save'],
    onMutate: async ({ item, saved }: { item: Item; saved: boolean; recommendedBy?: string }) => {
      const undo = await snapshot(qc, 'saved', 'lists');
      const kind = listKindFor[item.category];
      qc.setQueryData<Record<string, ListKind>>(['saved'], (old) => {
        if (!old) return old;
        const next = { ...old };
        if (saved) delete next[item.id];
        else next[item.id] = kind;
        return next;
      });
      qc.setQueryData<ListEntry[]>(['lists', kind], (old) => {
        if (!old) return old;
        const rest = old.filter((e) => e.item.id !== item.id);
        return saved ? rest : [{ item, kind }, ...rest];
      });
      return { undo };
    },
    onError: (_e, _v, ctx) => ctx?.undo(),
    mutationFn: async (a: { item: Item; saved: boolean; recommendedBy?: string }) =>
      a.saved ? repo.unsaveItem(a.item.id) : repo.saveItem(a.item, a.recommendedBy),
    // Several quick taps: refresh once, after the last one.
    onSettled: () => {
      if (qc.isMutating({ mutationKey: ['save'] }) === 1) inv('saved', 'lists', 'matches');
    },
  });
}

export function useSetDone() {
  const inv = useInvalidate();
  const qc = useQueryClient();
  return useMutation({
    mutationKey: ['done'],
    mutationFn: (a: { id: string; done: boolean }) => repo.setDone(a.id, a.done),
    onMutate: async ({ id, done }) => {
      const undo = await snapshot(qc, 'lists');
      qc.setQueriesData<ListEntry[]>({ queryKey: ['lists'] }, (old) => old?.map((e) => (e.item.id === id ? { ...e, doneAt: done ? new Date().toISOString() : undefined } : e)));
      return { undo };
    },
    onError: (_e, _v, ctx) => ctx?.undo(),
    onSettled: () => {
      if (qc.isMutating({ mutationKey: ['done'] }) === 1) inv('lists');
    },
  });
}

export function usePostCheckIn() {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (i: CheckInInput) => repo.postCheckIn(i),
    onSuccess: (_d, i) => inv('feed', 'activity', ...(i.promptId ? [] : ['prompts']), 'item', 'profile', 'history', 'my-items', 'chat-verdicts'),
  });
}

export function useUpdateCheckIn() {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (a: { id: string; input: CheckInInput }) => repo.updateCheckIn(a.id, a.input),
    onSuccess: () => inv('feed', 'activity', 'item', 'profile', 'history', 'picks', 'chat-verdicts'),
  });
}

export function useDeleteCheckIn() {
  const inv = useInvalidate();
  return useMutation({ mutationFn: (id: string) => repo.deleteCheckIn(id), onSuccess: () => inv('feed', 'activity', 'item', 'profile', 'history', 'picks', 'chat-verdicts') });
}

export const useHighlights = (id: string) => useQuery({ queryKey: ['profile', 'highlights', id], queryFn: () => repo.highlights(id) });
export const useFriendsOf = (id: string) => useQuery({ queryKey: ['friends-of', id], queryFn: () => repo.friendsOf(id) });
export const useHot = (categories?: Category[]) =>
  useQuery({ queryKey: ['hot', categories?.join(',') ?? 'all'], queryFn: () => repo.hot(categories), staleTime: 10 * 60 * 1000 });

export const useTaste = () => useQuery({ queryKey: ['my-taste'], queryFn: () => repo.myTaste(), staleTime: 60 * 60 * 1000 });
export function useSaveTaste() {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (t: Taste) => repo.saveTaste(t), onSuccess: (_d, t) => qc.setQueryData(['my-taste'], t) });
}

const SUGGESTS = new Set<Category>(['movie', 'tv', 'food']);
/**
 * What to try next in these categories, ranked for you: friends you agree with, your taste, titles like ones you
 * loved, what is popular, and for restaurants how close they are.
 */
export function useRecommendations(categories: Category[], { limit = 20, without }: { limit?: number; without?: string[] } = {}) {
  const key = categories.join(',');
  const near = useNear();
  const picks = useFriendsPicks();
  const mine = useMyItems();
  const taste = useTaste();
  const saved = useSavedIds();
  const [passed] = usePassed();
  const popular = useTrending(categories);

  const t = taste.data ?? null;
  // The last few things you loved here lead to similar ones.
  const seeds = useMemo(() => (mine.data ?? []).filter((m) => m.verdict === 'loved' && m.category && key.split(',').includes(m.category)).slice(0, 3).map((m) => m.itemId), [mine.data, key]);
  const useful = categories.some((c) => SUGGESTS.has(c)) && (seeds.length > 0 || !!(t && (t.genres.length || t.cuisines.length || t.langs.length)));
  const more = useQuery({
    queryKey: ['suggest', key, seeds.join(','), t ? [...t.genres, ...t.cuisines, ...t.langs].join(',') : '', local(categories) ? (near?.label ?? '') : ''],
    queryFn: () => repo.suggest({ categories: key.split(',') as Category[], genres: t?.genres ?? [], cuisines: t?.cuisines ?? [], langs: t?.langs ?? [], seeds }),
    enabled: useful && !mine.isLoading && !taste.isLoading,
    staleTime: 6 * 60 * 60 * 1000,
    placeholderData: (old, q0) => (q0?.queryKey[1] === key ? old : undefined),
  });

  const data = useMemo(() => {
    const cats = new Set(key.split(','));
    const mineIn = mine.data ?? [];
    const seen = new Map<string, Item>();
    for (const i of [...(picks.data ?? []).map((p) => p.item), ...(popular.data ?? []), ...(more.data ?? []).map((x) => x.item)]) seen.set(i.id, i);
    const known = (ids: string[]) => ids.map((id) => seen.get(id)).filter((i): i is Item => !!i);
    const savedIds = Object.keys(saved.data ?? {});
    return recommend(
      {
        friends: (picks.data ?? []).filter((p) => cats.has(p.item.category)),
        mine: mineIn,
        taste: t,
        saved: known(savedIds),
        passed: known(passed),
        suggestions: more.data,
        popular: popular.data,
        hide: new Set([...savedIds, ...passed, ...(without ?? [])]),
        near,
      },
      limit,
    );
  }, [key, picks.data, mine.data, t, saved.data, passed, more.data, popular.data, without, near, limit]);
  return { data, isLoading: picks.isLoading || mine.isLoading || (data.length === 0 && (more.isLoading || popular.isLoading)) };
}

export const useInvite = () => useQuery({ queryKey: ['invite'], queryFn: () => repo.myInvite(), staleTime: 60 * 60 * 1000 });
export const useInviteFrom = (code: string, enabled: boolean) => useQuery({ queryKey: ['invite-from', code], queryFn: () => repo.inviteFrom(code), enabled: enabled && !!code });
export function useAcceptInvite() {
  const inv = useInvalidate();
  return useMutation({ mutationFn: (code: string) => repo.acceptInvite(code), onSuccess: () => inv('people', 'friends', 'profile', 'activity', 'feed', 'picks', 'invite-from') });
}

export const useParties = () => useQuery({ queryKey: ['parties'], queryFn: () => repo.parties() });

export function usePartyActions() {
  const inv = useInvalidate();
  const done = { onSuccess: () => inv('parties') };
  return {
    create: useMutation({ mutationFn: (i: PartyInput) => repo.createParty(i), ...done }),
    answer: useMutation({ mutationFn: (a: { id: string; status: 'going' | 'declined' }) => repo.answerParty(a.id, a.status), ...done }),
    cancel: useMutation({ mutationFn: (id: string) => repo.cancelParty(id), ...done }),
  };
}

export function useDismissPrompt() {
  const inv = useInvalidate();
  return useMutation({ mutationFn: (id: string) => repo.dismissPrompt(id), onSuccess: () => inv('prompts') });
}

export function useImportHistory() {
  const inv = useInvalidate();
  return useMutation({ mutationFn: (e: WatchEventInput[]) => repo.importWatchHistory(e), onSuccess: () => inv('prompts') });
}

export function useFriendActions() {
  const inv = useInvalidate();
  const done = () => inv('people', 'friends', 'profile', 'activity', 'feed');
  return {
    request: useMutation({ mutationFn: (id: string) => repo.sendRequest(id), onSuccess: done }),
    accept: useMutation({ mutationFn: (id: string) => repo.acceptRequest(id), onSuccess: done }),
    remove: useMutation({ mutationFn: (id: string) => repo.removeFriend(id), onSuccess: done }),
  };
}

export function useRecommend() {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (a: { item: Item; to: string[]; message?: string }) => repo.recommend(a.item, a.to, a.message),
    // The pick also lands in the chat with each friend.
    onSuccess: () => inv('activity', 'chats', 'messages'),
  });
}

export const useBlocked = () => useQuery({ queryKey: ['blocked'], queryFn: () => repo.blockedPeople() });

export function useBlockActions() {
  const inv = useInvalidate();
  const done = () => inv('people', 'friends', 'profile', 'activity', 'feed', 'blocked', 'top10', 'item');
  return {
    block: useMutation({ mutationFn: (id: string) => repo.block(id), onSuccess: done }),
    unblock: useMutation({ mutationFn: (id: string) => repo.unblock(id), onSuccess: done }),
  };
}

export function useSetTopTen() {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (a: { category: Category; items: Item[] }) => repo.setTopTen(a.category, a.items),
    onSuccess: () => inv('top10', 'taste'),
  });
}

/** Set or clear your reaction. The feed updates at once and rolls back when the save fails. */
export function useReact() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, kind }: { id: string; kind: Reaction | null }) => repo.react(id, kind),
    onMutate: async ({ id, kind }) => {
      await qc.cancelQueries({ queryKey: ['feed'] });
      const before = qc.getQueryData<CheckIn[]>(['feed']);
      qc.setQueryData<CheckIn[]>(['feed'], (old) =>
        old?.map((c) => {
          if (c.id !== id) return c;
          const r = { same: 0, noway: 0, ...c.reactions };
          if (r.mine) r[r.mine] = Math.max(0, r[r.mine] - 1);
          if (kind) r[kind] += 1;
          return { ...c, reactions: { ...r, mine: kind ?? undefined } };
        }),
      );
      return { before };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.before) qc.setQueryData(['feed'], ctx.before);
    },
  });
}

/** Pass true from the screen that lists them: it looks again on opening and keeps checking. Every other reader shares its answer. */
export function useChats(poll = false) {
  const qc = useQueryClient();
  return useQuery({ queryKey: ['chats'], queryFn: async () => { const now = await repo.chats(); return mergeChats(qc.getQueryData<Chat[]>(['chats']), now); }, refetchInterval: poll ? chatsEvery : false, refetchOnMount: poll ? 'always' : true });
}
/** Unread messages across all chats, for the header badge. */
export const useUnreadChats = () => (useChats().data ?? []).reduce((n, c) => n + c.unread, 0);

/** Messages of one chat. New ones arrive live (see chatLive). Opening the chat always asks the server too. */
export function useMessages(chatId: string) {
  const qc = useQueryClient();
  const key = ['messages', chatId];
  return useQuery({
    queryKey: key,
    queryFn: async () => {
      const now = await repo.messages(chatId);
      checkHeard(qc.getQueryData<Message[]>(key), now, () => qc.invalidateQueries({ queryKey: key }));
      return merge(qc.getQueryData<Message[]>(key), now);
    },
    enabled: !!chatId,
    staleTime: 0,
    refetchOnMount: 'always',
    refetchInterval: messagesEvery,
  });
}

/** Send a message. The bubble shows at once with a clock, and stays with a retry when it does not go through. */
export function useSendMessage(chatId: string) {
  const qc = useQueryClient();
  const { profile } = useAuth();
  const key = ['messages', chatId];
  return useMutation({
    mutationKey: ['send', chatId],
    // One at a time, so messages land in the order you wrote them.
    scope: { id: `send-${chatId}` },
    // With no signal, say so at once instead of waiting quietly.
    networkMode: 'always',
    mutationFn: (out: Outgoing) => repo.sendMessage(chatId, out),
    onMutate: async (out) => {
      await qc.cancelQueries({ queryKey: key });
      if (!profile) return;
      const m: Message = { ...out, chatId, sender: profile, mine: true, createdAt: new Date().toISOString(), status: 'sending', reactions: [] };
      qc.setQueryData<Message[]>(key, (old) => [...(old ?? []).filter((x) => x.id !== out.id), m]);
    },
    onSuccess: (createdAt, out) => patchMessage(qc, chatId, out.id, (m) => ({ ...m, createdAt, status: undefined })),
    onError: (_e, out) => patchMessage(qc, chatId, out.id, (m) => ({ ...m, status: 'failed' })),
    onSettled: () => {
      if (qc.isMutating({ mutationKey: ['send', chatId] }) !== 1) return;
      qc.invalidateQueries({ queryKey: key });
      qc.invalidateQueries({ queryKey: ['chats'] });
    },
  });
}

/** Who in this chat has seen the titles shared in it, and what they thought. */
export function useChatVerdicts(chat: Chat | undefined, messages: Message[] | undefined) {
  const items = [...new Set((messages ?? []).flatMap((m) => (m.item && !m.deleted ? [m.item.id] : [])))].slice(-60).sort();
  const people = (chat?.members ?? []).map((p) => p.id);
  return useQuery({ queryKey: ['chat-verdicts', chat?.id, items], queryFn: () => repo.chatVerdicts(people, items), enabled: !!chat && items.length > 0, staleTime: 20_000, refetchInterval: 60_000, placeholderData: keepPreviousData });
}

/** Who is online and when friends were last here. Updates arrive live; the slow check notices who left without a word. */
export const useFriendsSeen = () => useQuery({ queryKey: ['seen'], queryFn: () => repo.friendsSeen(), refetchInterval: 60_000, staleTime: 20_000 });
export const useChatPrivacy = () => useQuery({ queryKey: ['chat-privacy'], queryFn: () => repo.chatPrivacy() });

export const useMapPins = () => useQuery({ queryKey: ['map-pins'], queryFn: () => repo.mapPins(), staleTime: 60_000 });
export const useLiveFriends = () => useQuery({ queryKey: ['live-friends'], queryFn: () => repo.liveFriends(), refetchInterval: 60_000 });
