import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useState } from 'react';
import { retryImages } from '@/lib/images';
import { repo } from '@/lib/repo';

/**
 * Pull to refresh for one screen. Name the data it shows, and spread the result on `Screen` or `Refresher`.
 * The spinner only follows your own pull. Quiet updates in the background never show it.
 */
export function useRefresh(...keys: string[]) {
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const list = keys.join(',');
  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    repo.forgetShortCache();
    retryImages();
    const want = new Set(list.split(','));
    // Long enough to see that it did something, and never stuck when the network hangs.
    const done = qc.refetchQueries({ type: 'active', predicate: (q) => want.has(String(q.queryKey[0])) }).catch(() => {});
    await Promise.all([new Promise((r) => setTimeout(r, 500)), Promise.race([done, new Promise((r) => setTimeout(r, 12_000))])]);
    setRefreshing(false);
  }, [qc, list]);
  return { refreshing, onRefresh };
}
