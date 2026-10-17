// Data route for the HRIS service worker (imported by the generated SW via
// importScripts): /ort/* and /models/* are served cache-first from the
// newest versioned hris-data-r* cache that is marked complete, then
// network. The app writes those caches only after SHA-256 verification
// (lib/data) and marks them last, so a half-downloaded update is never
// served (its ORT .mjs and .wasm must come from one version). Any hit is
// trusted and never re-downloaded. /data-manifest.json always comes from
// the network: it names the current rev.
const AWALAN_DATA = 'hris-data-r';
const PENANDA_LENGKAP = '/__lengkap';
const CACHE_MIGRASI = 'hris-data-migrasi';

function berkasData(pathname) {
  return pathname.startsWith('/ort/') || pathname.startsWith('/models/');
}

async function dariCacheData(req) {
  const semua = await caches.keys();
  const data = semua.filter((k) => k.startsWith(AWALAN_DATA)).reverse();
  for (const nama of data) {
    const cache = await caches.open(nama);
    if (!(await cache.match(PENANDA_LENGKAP))) continue;
    const hit = await cache.match(req);
    if (hit) return hit;
  }
  return fetch(req);
}

// Older builds precached /ort/* and /models/* in Workbox. Workbox deletes
// those entries when this worker activates (they left the manifest), which
// is before the new page can copy them, so rescue them now while the old
// worker still owns them. lib/data verifies the bytes before using them.
async function selamatkanPrecacheLama() {
  const lama = (await caches.keys()).filter((k) => k.startsWith('workbox-precache'));
  if (lama.length === 0) return;
  const tujuan = await caches.open(CACHE_MIGRASI);
  for (const nama of lama) {
    const asal = await caches.open(nama);
    for (const req of await asal.keys()) {
      const { pathname } = new URL(req.url);
      if (!berkasData(pathname) || (await tujuan.match(pathname))) continue;
      const res = await asal.match(req);
      if (res) await tujuan.put(pathname, res);
    }
  }
}

self.addEventListener('install', (event) => {
  // A failed rescue only costs a download later; never block the install.
  event.waitUntil(selamatkanPrecacheLama().catch(() => undefined));
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname === '/data-manifest.json') {
    event.respondWith(fetch(url.href, { cache: 'no-store' }));
    return;
  }
  if (berkasData(url.pathname)) {
    event.respondWith(dariCacheData(event.request));
  }
});
