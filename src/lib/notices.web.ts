import { useEffect } from 'react';
import { router } from 'expo-router';
import { showFromNotice } from './chatLive';
import { safePath } from './noticePath';
import { repo } from './repo';
import type { Notice, NoticeStatus } from './types';

/** Notifications in the browser, through web push. The browser shows them even when the site is closed. */
const ON = 'vibecheck-web-push';
const supported = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const flag = {
  get: () => {
    try {
      return localStorage.getItem(ON) === '1';
    } catch {
      return false;
    }
  },
  set: (on: boolean) => {
    try {
      if (on) localStorage.setItem(ON, '1');
      else localStorage.removeItem(ON);
    } catch {}
  },
};

/** The service worker decides what to show and asks which screen is open, so nothing to do here. */
export const setHere = (_path: string) => {};
export const checkNow = async (_quiet = false) => {};

export async function noticeStatus(): Promise<NoticeStatus> {
  if (!supported()) return /iphone|ipad/i.test(typeof navigator === 'undefined' ? '' : navigator.userAgent) ? 'addToHome' : 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  return Notification.permission === 'granted' && flag.get() ? 'instant' : 'off';
}

const bytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

async function connect() {
  const key = await repo.pushKey();
  if (!key) throw new Error('Notifications are not ready yet. Try again later.');
  await navigator.serviceWorker.register('/sw.js');
  const reg = await navigator.serviceWorker.ready;
  let sub = await reg.pushManager.getSubscription();
  // Signed up with an older key: start over.
  const old = sub?.options.applicationServerKey;
  if (sub && old && String(new Uint8Array(old)) !== String(bytes(key))) {
    await sub.unsubscribe();
    sub = null;
  }
  sub ??= await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key) });
  const j = sub.toJSON();
  await repo.registerDevice({ token: sub.endpoint, platform: 'web', p256dh: j.keys?.p256dh, auth: j.keys?.auth });
  flag.set(true);
}

/** Browsers only ask after a tap, so call this from a button. */
export async function turnOnNotices(): Promise<NoticeStatus> {
  if (supported() && (await Notification.requestPermission()) === 'granted') await connect();
  return noticeStatus();
}

export function startNotices(onNews: (n?: Pick<Notice, 'url' | 'tag'>) => void): () => void {
  if (supported() && Notification.permission === 'granted' && flag.get()) connect().catch(() => {});
  // A push also reaches open pages through the service worker.
  const news = (e: MessageEvent) => {
    if (e.data?.type !== 'news') return;
    showFromNotice(e.data.notice, Date.now());
    onNews(e.data.notice);
  };
  if (supported()) navigator.serviceWorker.addEventListener('message', news);
  const stop = repo.onNotice(onNews);
  return () => {
    stop();
    if (supported()) navigator.serviceWorker.removeEventListener('message', news);
  };
}

/** Tapping a notification while the site is open: the service worker says which screen. */
export function useNoticeTaps() {
  useEffect(() => {
    if (!supported()) return;
    const go = (e: MessageEvent) => {
      const url = e.data?.type === 'open' ? safePath(e.data.url) : null;
      if (url && url !== window.location.pathname) router.push(url as '/activity');
    };
    navigator.serviceWorker.addEventListener('message', go);
    return () => navigator.serviceWorker.removeEventListener('message', go);
  }, []);
}

export async function stopNotices() {
  if (!supported() || !flag.get()) return;
  flag.set(false);
  const sub = await (await navigator.serviceWorker.getRegistration())?.pushManager.getSubscription();
  if (!sub) return;
  await repo.forgetDevice(sub.endpoint).catch(() => {});
  await sub.unsubscribe().catch(() => {});
}
