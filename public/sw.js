// Network first so updates arrive; cache fallback so it works courtside with no signal.
const CACHE = 'picklematcher-v2';
const FILES = ['./', 'styles.css', 'app.js', 'engine.js', 'i18n.js', 'manifest.webmanifest', 'manifest-fr.webmanifest', 'icon.svg', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', (e) => {
  self.skipWaiting();
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))));
});
// Other apps share this web address: only ever remove this app's own old caches.
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('picklematcher-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(e.request, { ignoreSearch: true });
    const network = fetch(e.request).then((res) => {
      if (res.ok) cache.put(e.request, res.clone());
      return res;
    });
    if (!cached) return network;
    // One bar of signal is worse than none: stop waiting after 2 seconds.
    network.catch(() => {});
    const slow = new Promise((resolve) => setTimeout(resolve, 2000, cached));
    return Promise.race([network.catch(() => cached), slow]);
  })());
});
