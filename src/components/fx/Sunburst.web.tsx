import { lazy, Suspense } from 'react';
import { useSkiaReady } from '@/lib/skiaWeb';
import { Sunburst as Plain } from './SunburstPlain';

const Real = lazy(() => import('./SunburstSkia').then((m) => ({ default: m.Sunburst })));

/** Same Skia Sunburst as the phone app once Skia has loaded in the browser. */
export function Sunburst(props: Parameters<typeof Plain>[0]) {
  const plain = <Plain {...props} />;
  return useSkiaReady() ? <Suspense fallback={plain}><Real {...props} /></Suspense> : plain;
}
