import AsyncStorage from '@react-native-async-storage/async-storage';
import { shareText } from './share';

/** The landing page. A link there works in any chat app, shows a preview, and offers the download. */
const SITE = 'https://vibecheck-landing-nu.vercel.app';
const PENDING = 'vibecheck-invite';
const WELCOME = 'vibecheck-welcome';

export const inviteLink = (code: string, name?: string) => `${SITE}/i/${code}${name ? `?n=${encodeURIComponent(name.split(' ')[0].slice(0, 20))}` : ''}`;

export const shareInvite = (code: string, name?: string) => shareText(`Join me on VibeCheck. See what I loved and what to skip: ${inviteLink(code, name)}`);

/** Reads a code from a pasted link or the code on its own. */
export function readCode(text: string): string | null {
  const t = text.trim();
  const m = /(?:\/i\/|invite\/)([a-z0-9]{12})\b/i.exec(t) ?? /^([a-z0-9]{12})$/i.exec(t);
  return m ? m[1].toLowerCase() : null;
}

/** An invite opened before signing in waits here. */
export const keepInvite = (code: string) => AsyncStorage.setItem(PENDING, code).catch(() => {});
export const pendingInvite = async () => readCode((await AsyncStorage.getItem(PENDING).catch(() => null)) ?? '');
export const dropInvite = () => AsyncStorage.removeItem(PENDING).catch(() => {});

/** Set when a profile is created, so the quick start opens once. */
export const startWelcome = () => AsyncStorage.setItem(WELCOME, '1').catch(() => {});
export const needsWelcome = async () => (await AsyncStorage.getItem(WELCOME).catch(() => null)) === '1';
export const endWelcome = () => AsyncStorage.removeItem(WELCOME).catch(() => {});
