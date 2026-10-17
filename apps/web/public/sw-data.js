// Data route for the HRIS service worker (imported by the generated SW via
// importScripts): /ort/* and /models/* are served cache-first from the
// newest versioned hris-data-r* cache holding the file, then network. The
// app writes those caches only after SHA-256 verification (lib/data), so
// any hit is trusted and never re-downloaded. /data-manifest.json always
// comes from the network: it names the current rev.
const AWALAN_DATA = 'hris-data-r';

async function dariCacheData(req) {
  const semua = await caches.keys();
  const data = semua.filter((k) => k.startsWith(AWALAN_DATA)).reverse();
  for (const nama of data) {
    const hit = await caches.open(nama).then((c) => c.match(req));
    if (hit) return hit;
  }
  return fetch(req);
}

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/data-manifest.json') {
    event.respondWith(fetch(url.href, { cache: 'no-store' }));
    return;
  }
  if (url.pathname.startsWith('/ort/') || url.pathname.startsWith('/models/')) {
    event.respondWith(dariCacheData(event.request));
  }
});
