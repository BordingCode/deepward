// Deepward service worker. Network-first for freshness, cache fallback for offline.
const CACHE = 'deepward-v27';
const ASSETS = [
  './', 'index.html', 'manifest.json', 'css/main.css?v=27',
  'js/main.js?v=27', 'js/data.js?v=27', 'js/rng.js?v=27', 'js/gen.js?v=27', 'js/world.js?v=27', 'js/meta.js?v=27',
  'js/art.js?v=27', 'js/icons.js?v=27', 'js/render.js?v=27', 'js/audio.js?v=27',
  'js/sea-data.js?v=27', 'js/sea.js?v=27', 'js/sea-render.js?v=27', 'js/sea-main.js?v=27',
  'js/valley-data.js?v=27', 'js/valley.js?v=27', 'js/valley-render.js?v=27', 'js/valley-main.js?v=27',
  'icons/icon-192.png', 'icons/icon-512.png',
];
self.addEventListener('install', (e) => {
  // cache:'reload' so a new SW never snapshots stale files from the HTTP cache
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  const fonts = url.host.includes('fonts.g');
  if (url.origin !== location.origin && !fonts) return;
  e.respondWith(
    fetch(e.request, { cache: 'no-cache' })
      .then((res) => { if (res.ok || res.type === 'opaque') { const cl = res.clone(); caches.open(CACHE).then((c) => c.put(e.request, cl)); } return res; })
      .catch(() => caches.match(e.request).then((r) => r || (e.request.mode === 'navigate' ? caches.match('index.html') : undefined)))
  );
});
