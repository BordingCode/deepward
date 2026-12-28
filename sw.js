// Deepward service worker. Network-first for freshness, cache fallback for offline.
const CACHE = 'deepward-v25';
const ASSETS = [
  './', 'index.html', 'manifest.json', 'css/main.css?v=25',
  'js/main.js?v=25', 'js/data.js?v=25', 'js/rng.js?v=25', 'js/gen.js?v=25', 'js/world.js?v=25', 'js/meta.js?v=25',
  'js/art.js?v=25', 'js/icons.js?v=25', 'js/render.js?v=25', 'js/audio.js?v=25',
  'js/sea-data.js?v=25', 'js/sea.js?v=25', 'js/sea-render.js?v=25', 'js/sea-main.js?v=25',
  'js/valley-data.js?v=25', 'js/valley.js?v=25', 'js/valley-render.js?v=25', 'js/valley-main.js?v=25',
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
