import { Platform, useWindowDimensions } from 'react-native';

/** On a wide browser window the app sits in a centred column this wide, like a phone. */
export const FRAME_MAX = 520;
/** Windows at least this wide get the centred column. Narrower ones (phones, small tablets) use the full width. */
export const FRAME_FROM = 700;

export const framed = (windowWidth: number) => Platform.OS === 'web' && windowWidth >= FRAME_FROM;

/** The width the app has to draw in: the window on phones, the column on a wide browser window. */
export function useAppWidth(): number {
  const { width } = useWindowDimensions();
  return framed(width) ? FRAME_MAX : width;
}
