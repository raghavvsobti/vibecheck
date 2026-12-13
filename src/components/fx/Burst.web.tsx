import { lazy, Suspense } from 'react';
import { useSkiaReady } from '@/lib/skiaWeb';
import { Burst as Plain } from './BurstPlain';

const Real = lazy(() => import('./BurstSkia').then((m) => ({ default: m.Burst })));

/** Same Skia burst as the phone app once Skia has loaded in the browser. */
export function Burst(props: Parameters<typeof Plain>[0]) {
  const plain = <Plain {...props} />;
  return useSkiaReady() ? <Suspense fallback={plain}><Real {...props} /></Suspense> : plain;
}
