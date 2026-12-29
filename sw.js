// Sohay service worker v3: push + installability + always-fresh app shell.
const CACHE = 'sohay-v3';
self.addEventListener('install', e => { self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)));
    await clients.claim();
  })());
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  const isNav = req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('/index.html');
  if (isNav) {
    // Network-first: installed PWA always gets the newest design; cache only as offline fallback.
    e.respondWith((async () => {
      try {
        const fresh = await fetch(req, { cache: 'no-store' });
        const cache = await caches.open(CACHE);
        cache.put('./index.html', fresh.clone());
        return fresh;
      } catch (_) {
        const cache = await caches.open(CACHE);
        return (await cache.match('./index.html')) || Response.error();
      }
    })());
    return;
  }
  // Other GETs (API, images): network passthrough, never stale-cache app data.
});
self.addEventListener('push', e => {
  let d = { title: 'Sohay | সহায়', body: '', url: './#/notifications' };
  try { d = Object.assign(d, e.data ? e.data.json() : {}); } catch (_) { if (e.data) d.body = e.data.text(); }
  e.waitUntil(self.registration.showNotification(d.title, {
    body: d.body, icon: 'logo-icon.png', badge: 'logo-icon.png',
    data: { url: d.url || './#/notifications' }, vibrate: [120, 60, 120]
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || './#/notifications';
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    for (const c of list) { if ('focus' in c) { c.navigate(new URL(url, self.registration.scope).href); return c.focus(); } }
    return clients.openWindow(new URL(url, self.registration.scope).href);
  }));
});
