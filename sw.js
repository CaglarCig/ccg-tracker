// Makes the app work offline. Online it always loads the newest version first.
const CACHE = 'ccg-tracker-v1';
const FILES = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png',
  ...['app', 'util', 'store', 'library', 'stats', 'strava', 'sync', 'demo', 'charts', 'forms', 'views'].map(n => `js/${n}.js`)];

self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'no-cache' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('ccg-tracker-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE), key = e.request.mode === 'navigate' ? 'index.html' : e.request;
    const net = fetch(e.request, { cache: 'no-cache' }).then(r => { if (r.ok) cache.put(key, r.clone()); return r; });
    const saved = await cache.match(key, { ignoreSearch: true });
    if (!saved) return net;
    net.catch(() => {});
    return Promise.race([net.catch(() => saved), new Promise(ok => setTimeout(() => ok(saved), 2500))]);
  })());
});
