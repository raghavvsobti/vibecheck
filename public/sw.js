// Shows VibeCheck notifications in the browser. It caches nothing.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('push', (e) => {
  let n;
  try {
    n = e.data.json();
  } catch {
    return;
  }
  e.waitUntil(
    (async () => {
      // You are looking at that very chat or title right now.
      const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      open.forEach((c) => c.postMessage({ type: 'news', notice: n }));
      if (open.some((c) => c.focused && new URL(c.url).pathname === n.url)) return;
      await self.registration.showNotification(n.title, { body: n.body, tag: n.tag, renotify: true, icon: '/icon-192.png', data: { url: n.url } });
    })(),
  );
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  // Only pages of this site.
  const url = new URL(e.notification.data?.url || '/', self.location.origin);
  if (url.origin !== self.location.origin) return;
  e.waitUntil(
    (async () => {
      const [open] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      if (!open) return self.clients.openWindow(url.href);
      await open.focus();
      open.postMessage({ type: 'open', url: url.pathname });
    })(),
  );
});
