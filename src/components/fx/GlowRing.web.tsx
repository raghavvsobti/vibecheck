import { lazy, Suspense } from 'react';
import { useSkiaReady } from '@/lib/skiaWeb';
import { GlowRing as Plain } from './GlowRingPlain';

const Real = lazy(() => import('./GlowRingSkia').then((m) => ({ default: m.GlowRing })));

/** Same Skia GlowRing as the phone app once Skia has loaded in the browser. */
export function GlowRing(props: Parameters<typeof Plain>[0]) {
  const plain = <Plain {...props} />;
  return useSkiaReady() ? <Suspense fallback={plain}><Real {...props} /></Suspense> : plain;
}
