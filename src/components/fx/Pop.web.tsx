import { lazy, Suspense } from 'react';
import { useSkiaReady } from '@/lib/skiaWeb';
import { Pop as Plain } from './PopPlain';

const Real = lazy(() => import('./PopSkia').then((m) => ({ default: m.Pop })));

/** Same Skia Pop as the phone app once Skia has loaded in the browser. */
export function Pop(props: Parameters<typeof Plain>[0]) {
  const plain = <Plain {...props} />;
  return useSkiaReady() ? <Suspense fallback={plain}><Real {...props} /></Suspense> : plain;
}
