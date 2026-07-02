// BabySteps service worker — push notifications + PWA installability.
// ponytail: no offline caching — the app is useless without the server anyway.

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

// A fetch handler (even pass-through) keeps the app installable everywhere.
self.addEventListener('fetch', () => {});

self.addEventListener('push', e => {
  let data = {};
  try { data = e.data ? e.data.json() : {}; } catch {}
  e.waitUntil(
    self.registration.showNotification(data.title || 'BabySteps', {
      body: data.body || '',
      icon: '/icon.svg',
      badge: '/icon.svg',
    })
  );
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.openWindow('/'));
});
