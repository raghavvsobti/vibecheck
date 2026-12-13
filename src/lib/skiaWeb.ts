// Phones have Skia built in. Only the website loads it (skiaWeb.web.ts), so the phone bundle never includes CanvasKit.
export function loadSkiaWeb() {}
export function useSkiaReady(): boolean {
  return true;
}
