import { useMutation, useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { forYou } from '@/lib/forYou';
import { getNear, onNearChange, type NearPlace } from '@/lib/near';
import { repo } from '@/lib/repo';
import { topCategories, type Category, type CheckIn, type CheckInInput, Item, ListKind, PartyInput, WatchEventInput } from '@/lib/types';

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
export const useItemDetails = (id: string) => useQuery({ queryKey: ['item', id], queryFn: () => repo.itemDetails(id), enabled: !!id });
export const useProfileView = (id: string) => useQuery({ queryKey: ['profile', id], queryFn: () => repo.profileView(id) });
export const useHistory = (id: string, c: Category, enabled = true) =>
  useQuery({ queryKey: ['history', id, c], queryFn: () => repo.history(id, c), enabled });
/** Every check-in of one person, across all categories. Shares the cache with useHistory. */
export function useAllHistory(id: string, enabled = true) {
  const results = useQueries({ queries: topCategories.map((c) => ({ queryKey: ['history', id, c.category], queryFn: () => repo.history(id, c.category), enabled: enabled && !!id })) });
  const loading = results.some((r) => r.isLoading);
  const stamp = results.map((r) => r.dataUpdatedAt).join(',');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const data = useMemo<CheckIn[]>(() => results.flatMap((r) => r.data ?? []), [stamp]);
  return { data, isLoading: loading };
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

const local = (categories?: Category[]) => !!categories?.some((c) => c === 'food' || c === 'experience');

export function useTrending(categories: Category[]) {
  const near = useNear();
  return useQuery({ queryKey: ['trending', categories.join(','), local(categories) ? (near?.label ?? '') : ''], queryFn: () => repo.trending(categories), staleTime: 60 * 60 * 1000 });
}

export function usePeopleSearch(q: string) {
  const d = useDebounced(q.trim());
  return useQuery({ queryKey: ['people', d], queryFn: () => repo.searchPeople(d), enabled: d.length >= 2 });
}

export function useMediaSearch(q: string, categories?: Category[]) {
  const d = useDebounced(q.trim(), 400);
  const near = useNear();
  return useQuery({ queryKey: ['media', d, categories ?? 'all', local(categories ?? ['food']) ? (near?.label ?? '') : ''], queryFn: () => repo.searchMedia(d, categories), enabled: d.length >= 2 });
}

function useInvalidate() {
  const qc = useQueryClient();
  return (...keys: string[]) => keys.forEach((k) => qc.invalidateQueries({ queryKey: [k] }));
}

export function useToggleSave() {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: async (a: { item: Item; saved: boolean; recommendedBy?: string }) =>
      a.saved ? repo.unsaveItem(a.item.id) : repo.saveItem(a.item, a.recommendedBy),
    onSuccess: () => inv('saved', 'lists', 'matches'),
  });
}

export function useSetDone() {
  const inv = useInvalidate();
  return useMutation({ mutationFn: (a: { id: string; done: boolean }) => repo.setDone(a.id, a.done), onSuccess: () => inv('lists') });
}

export function usePostCheckIn() {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (i: CheckInInput) => repo.postCheckIn(i),
    onSuccess: (_d, i) => inv('feed', 'activity', ...(i.promptId ? [] : ['prompts']), 'item', 'profile', 'history', 'my-items'),
  });
}

export function useUpdateCheckIn() {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (a: { id: string; input: CheckInInput }) => repo.updateCheckIn(a.id, a.input),
    onSuccess: () => inv('feed', 'activity', 'item', 'profile', 'history', 'picks'),
  });
}

export function useDeleteCheckIn() {
  const inv = useInvalidate();
  return useMutation({ mutationFn: (id: string) => repo.deleteCheckIn(id), onSuccess: () => inv('feed', 'activity', 'item', 'profile', 'history', 'picks') });
}

export const useHighlights = (id: string) => useQuery({ queryKey: ['profile', 'highlights', id], queryFn: () => repo.highlights(id) });
export const useFriendsOf = (id: string) => useQuery({ queryKey: ['friends-of', id], queryFn: () => repo.friendsOf(id) });
export const useHot = (categories?: Category[]) =>
  useQuery({ queryKey: ['hot', categories?.join(',') ?? 'all'], queryFn: () => repo.hot(categories), staleTime: 10 * 60 * 1000 });

/** Titles friends liked that you have not tried, ranked by your taste. */
export function useForYou(categories?: Category[]) {
  const picks = useFriendsPicks();
  const mine = useQuery({ queryKey: ['my-items'], queryFn: () => repo.myItems(), staleTime: 5 * 60 * 1000 });
  const data = useMemo(
    () => (picks.data && mine.data ? forYou(picks.data.filter((p) => !categories?.length || categories.includes(p.item.category)), mine.data) : undefined),
    [picks.data, mine.data, categories],
  );
  return { data, isLoading: picks.isLoading || mine.isLoading };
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
    onSuccess: () => inv('activity'),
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
