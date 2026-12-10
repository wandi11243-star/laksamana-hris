// Push notifications for the HRIS PWA (loaded by the generated service worker
// through workbox importScripts). Payload from laksamana-push:
// { title, body, url, tag }; `url` is a path on this site.
self.addEventListener('push', (event) => {
  let d = {};
  try {
    d = event.data ? event.data.json() : {};
  } catch {
    d = { body: event.data ? event.data.text() : '' };
  }
  event.waitUntil(
    self.registration.showNotification(d.title || 'Laksamana HRIS', {
      body: d.body || '',
      icon: '/ikon-192.png',
      badge: '/ikon-192.png',
      tag: d.tag || undefined,
      renotify: !!d.tag,
      data: { url: d.url || '/' },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const tujuan = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;
  event.waitUntil(
    (async () => {
      const semua = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const c of semua) {
        if (new URL(c.url).origin === self.location.origin) {
          await c.focus();
          if ('navigate' in c) await c.navigate(tujuan).catch(() => undefined);
          return;
        }
      }
      await self.clients.openWindow(tujuan);
    })(),
  );
});
