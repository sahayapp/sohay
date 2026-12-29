// Sohay service worker: push notifications + installability.
self.addEventListener('install', e => { self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(clients.claim()); });
self.addEventListener('fetch', e => { /* network-first passthrough; presence enables PWA install */ });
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
