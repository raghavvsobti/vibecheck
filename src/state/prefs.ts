import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery, useQueryClient } from '@tanstack/react-query';

export type FeedLayout = 'expanded' | 'compact';
const KEY = 'nextflix-feed-layout';

/** Big hero cards or a compact list. Saved on the phone, shared by every screen that reads it. */
export function useFeedLayout(): [FeedLayout, (l: FeedLayout) => void] {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ['pref', KEY],
    queryFn: async () => ((await AsyncStorage.getItem(KEY)) === 'compact' ? 'compact' : 'expanded') as FeedLayout,
    staleTime: Infinity,
  });
  const set = (l: FeedLayout) => {
    qc.setQueryData(['pref', KEY], l);
    AsyncStorage.setItem(KEY, l).catch(() => {});
  };
  return [data ?? 'expanded', set];
}
