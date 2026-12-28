import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';

export type Shot = { uri: string; width: number; height: number };
/** Phone photos are 4 to 12 MB. This makes one fit on a screen. */
export async function shrinkPhoto(a: Shot, max = 1600): Promise<Shot & { mimeType: string }> {
  const ctx = ImageManipulator.manipulate(a.uri);
  if (Math.max(a.width, a.height) > max) ctx.resize(a.width >= a.height ? { width: max } : { height: max });
  const out = await (await ctx.renderAsync()).saveAsync({ compress: 0.75, format: SaveFormat.JPEG });
  return { uri: out.uri, width: out.width, height: out.height, mimeType: 'image/jpeg' };
}
