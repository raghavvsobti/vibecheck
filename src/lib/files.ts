import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

const folder = () => {
  const d = new Directory(Paths.document, 'books');
  if (!d.exists) d.create({ intermediates: true });
  return d;
};

const safeName = (name: string) => name.replace(/[^A-Za-z0-9._-]+/g, '_').slice(-80) || 'book.pdf';

/** Copies a picked file into the app's own folder so it survives cache clean-ups. Returns its uri. */
export async function keepLocalFile(uri: string, name: string): Promise<string> {
  const dest = new File(folder(), `${Date.now()}-${safeName(name)}`);
  new File(uri).copy(dest);
  return dest.uri;
}

/** Opens the share sheet for a file on this phone: open in a reader, save to Files, or send. */
export async function shareLocalFile(uri: string, name: string) {
  if (!(await Sharing.isAvailableAsync())) throw new Error('Sharing is not available on this device');
  await Sharing.shareAsync(uri, { dialogTitle: name, mimeType: name.toLowerCase().endsWith('.epub') ? 'application/epub+zip' : 'application/pdf' });
}

/** Downloads a file (from a short-lived private link) to the cache, then opens the share sheet. */
export async function shareRemoteFile(url: string, name: string) {
  const dest = new File(Paths.cache, safeName(name));
  if (dest.exists) dest.delete();
  const file = await File.downloadFileAsync(url, dest);
  await shareLocalFile(file.uri, name);
}
