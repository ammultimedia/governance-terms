/* يحفظ نسخة من الملفات ليعمل التطبيق بدون إنترنت. الشبكة أولاً، حتى تصل التحديثات فوراً. */
const CACHE = 'hawkama-3';
const FILES = ['./', 'index.html', 'style.css', 'terms.js', 'import.js', 'reward.js', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'template.xlsx',
  ...['plex-ar-400', 'plex-ar-600', 'plex-lat-400', 'plex-lat-600', 'serif-lat-400', 'serif-lat-600', 'naskh-ar-700'].map(f => `fonts/${f}.woff2`)];
self.addEventListener('install', e => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); });
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('hawkama-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); e.waitUntil(caches.open(CACHE).then(c => c.put(e.request, copy))); }
    return r;
  }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
