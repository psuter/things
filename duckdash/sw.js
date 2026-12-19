// Duck Dash service worker: keeps the whole game cached so it works offline.
// Built by vite.config.ts, which fills in the version and the list of files to precache.
const VERSION = '20261219221256718';
const PRECACHE = [
  "assets/index-Cjk6vzCg.js",
  "assets/index-Ck4fXWHF.css",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/maskable-512.png",
  "index.html",
  "manifest.webmanifest"
];
const PREFIX = 'duckdash-';
const CACHE = PREFIX + VERSION;
const BASE = new URL('./', self.location).pathname; // e.g. /duckdash/

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(PRECACHE.map((f) => new Request(BASE + f, { cache: 'reload' })));
      // the page itself, under its folder URL too
      await cache.put(BASE, (await cache.match(BASE + 'index.html')).clone());
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // only clean up our own old caches: other apps share this origin
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || !new URL(req.url).pathname.startsWith(BASE)) return;

  if (req.mode === 'navigate') {
    // the page: try the network (to get updates), fall back to the cached copy when offline
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(req);
          if (res.ok) (await caches.open(CACHE)).put(BASE, res.clone());
          return res;
        } catch {
          return (await caches.match(BASE)) || (await caches.match(BASE + 'index.html')) || Response.error();
        }
      })(),
    );
    return;
  }

  // everything else (hashed JS/CSS, icons): cache first, then network
  event.respondWith(
    (async () => {
      const hit = await caches.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) (await caches.open(CACHE)).put(req, res.clone());
      return res;
    })(),
  );
});
