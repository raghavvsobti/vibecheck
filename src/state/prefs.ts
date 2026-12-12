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

const PASSED_KEY = 'vibecheck-passed';

/** Things you swiped away on the home deck. Saved on the phone so they stay gone. */
export function usePassed(): [string[], (id: string) => void] {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ['pref', PASSED_KEY],
    queryFn: async () => {
      try {
        const v = JSON.parse((await AsyncStorage.getItem(PASSED_KEY)) ?? '[]');
        return Array.isArray(v) ? (v as string[]) : [];
      } catch {
        return [];
      }
    },
    staleTime: Infinity,
  });
  const add = (id: string) => {
    const next = [...(qc.getQueryData<string[]>(['pref', PASSED_KEY]) ?? []), id].slice(-300);
    qc.setQueryData(['pref', PASSED_KEY], next);
    AsyncStorage.setItem(PASSED_KEY, JSON.stringify(next)).catch(() => {});
  };
  return [data ?? [], add];
}

const RECENT_KEY = 'vibecheck-recent-searches';

/** Your last few searches, newest first. Saved on the phone only. */
export function useRecentSearches(): { recent: string[]; remember: (q: string) => void; clear: () => void } {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ['pref', RECENT_KEY],
    queryFn: async () => {
      try {
        const v = JSON.parse((await AsyncStorage.getItem(RECENT_KEY)) ?? '[]');
        return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 8) : [];
      } catch {
        return [];
      }
    },
    staleTime: Infinity,
  });
  const write = (next: string[]) => {
    qc.setQueryData(['pref', RECENT_KEY], next);
    AsyncStorage.setItem(RECENT_KEY, JSON.stringify(next)).catch(() => {});
  };
  return {
    recent: data ?? [],
    remember: (q) => {
      const t = q.trim().slice(0, 60);
      if (t.length < 2) return;
      write([t, ...(data ?? []).filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 8));
    },
    clear: () => write([]),
  };
}
