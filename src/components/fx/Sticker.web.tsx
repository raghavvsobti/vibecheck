import { lazy, memo, Suspense } from 'react';
import { useSkiaReady } from '@/lib/skiaWeb';
import { Sticker as Plain } from './StickerPlain';

const Real = lazy(() => import('./StickerSkia').then((m) => ({ default: m.Sticker })));

type Props = Parameters<typeof Plain>[0];

/** The sticker art is the same image everywhere. Skia only adds the foil shine, so only shiny stickers wait for it. */
export const Sticker = memo(function Sticker(props: Props) {
  const ready = useSkiaReady();
  const plain = <Plain {...props} />;
  if (!props.shine || !ready) return plain;
  return (
    <Suspense fallback={plain}>
      <Real {...props} />
    </Suspense>
  );
});
