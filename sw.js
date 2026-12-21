// Primero la red (para recibir novedades); sin conexión, la copia guardada.
const CACHE = 'alfred-38';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || e.request.headers.has('range')) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});

// Avisos
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data.json(); } catch (err) { /* aviso sin texto */ }
  e.waitUntil(self.registration.showNotification(d.title || 'Alfred', { body: d.body || '', icon: 'icono-192.png', data: { url: d.url || '' } }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL('./' + (e.notification.data.url || ''), self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => {
    const w = l.find(c => c.url.startsWith(self.registration.scope));
    return w ? w.focus().then(f => f.navigate(url).catch(() => {})) : self.clients.openWindow(url);
  }));
});
