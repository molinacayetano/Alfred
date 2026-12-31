// Primero la red (para recibir novedades); sin conexión, la copia guardada de ESTA versión.
const CACHE = 'alfred-113';
const EXTRA = ['manifest.webmanifest', 'icono-192.png', 'fuentes/outfit.woff2'];
// Al instalar se guarda la aplicación entera. Si falta un archivo, sigue la versión anterior.
async function guardaTodo() {
  const c = await caches.open(CACHE), nueva = u => fetch(new Request(u, { cache: 'reload' })).then(r => { if (!r.ok) throw new Error(u); return r; });
  const pag = await nueva('./index.html'), html = await pag.clone().text();
  const deps = [...html.matchAll(/(?:src|href)="([^":#?]+\.(?:js|css))/g)].map(x => x[1]);
  await Promise.all(deps.concat(EXTRA).map(async u => c.put(new Request(u), await nueva(u))));
  await c.put(new Request('./index.html'), pag.clone()); await c.put(new Request('./'), pag);
}
self.addEventListener('install', e => e.waitUntil(guardaTodo().then(() => self.skipWaiting())));
// Al activarse, se borran las copias de versiones viejas: así no se mezclan sin internet.
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('alfred-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || e.request.headers.has('range')) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy)).catch(() => {})); }
    return r;
  }).catch(async err => {
    const c = await caches.open(CACHE), r = await c.match(e.request, { ignoreSearch: true }) || (e.request.mode === 'navigate' ? await c.match('./') : null);
    if (r) return r;
    throw err;
  }));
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
