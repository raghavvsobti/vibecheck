import { Platform, Share } from 'react-native';
import { tell } from './dialog';

/**
 * Shares a line of text. Phones open the share sheet. Browsers use their share sheet when they have one,
 * else copy the text and say so (Share does nothing in most desktop browsers).
 */
export async function shareText(message: string) {
  if (Platform.OS !== 'web') {
    await Share.share({ message }).catch(() => {});
    return;
  }
  const nav = typeof navigator === 'undefined' ? undefined : navigator;
  if (nav?.share) {
    try {
      await nav.share({ text: message });
      return;
    } catch (e) {
      // Closing the share sheet is not an error.
      if (e instanceof Error && e.name === 'AbortError') return;
    }
  }
  try {
    await nav?.clipboard.writeText(message);
    tell('Copied', 'Paste it anywhere to share.');
  } catch {
    tell('Share this', message);
  }
}
