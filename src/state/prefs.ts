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

export type ChartMode = 'bar' | 'pie';
const CHART_KEY = 'nextflix-chart-mode';

/** Bar or pie for profile stats. Saved on the phone. */
export function useChartMode(): [ChartMode, (m: ChartMode) => void] {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ['pref', CHART_KEY],
    queryFn: async () => ((await AsyncStorage.getItem(CHART_KEY)) === 'pie' ? 'pie' : 'bar') as ChartMode,
    staleTime: Infinity,
  });
  const set = (m: ChartMode) => {
    qc.setQueryData(['pref', CHART_KEY], m);
    AsyncStorage.setItem(CHART_KEY, m).catch(() => {});
  };
  return [data ?? 'bar', set];
}
