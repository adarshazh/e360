// Exxplainer 360 service worker: offline reading & asset caching.
// Network-first for HTML & lessons.js so Cloudflare updates show promptly.
// Cache-first for immutable chapters, glossary/search JSON, icons, and audio.
// Never caches /api/* or Supabase traffic.

const CACHE = 'e360-v1';
const SHELL = [
  './',
  './index.html',
  './lessons.js',
  './refs.json',
  './search.json',
  './logo-mark.png',
  './icon-192.png',
  './icon-512.png',
  './manifest.webmanifest',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.allSettled(SHELL.map((url) => cache.add(url)))
    )
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;
  // Let Range requests for media pass straight through when online
  if (req.headers.has('range')) return;

  const isDoc =
    req.mode === 'navigate' ||
    url.pathname === '/' ||
    url.pathname.endsWith('/index.html') ||
    url.pathname.endsWith('/lessons.js');

  if (isDoc) {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match('./index.html')))
    );
    return;
  }

  const isCacheable =
    url.pathname.startsWith('/lessons/') ||
    url.pathname.startsWith('/audio/') ||
    /\.(?:json|png|jpg|jpeg|svg|webp|woff2|webmanifest)$/.test(url.pathname);

  if (!isCacheable) return;

  event.respondWith(
    caches.match(req).then((hit) => {
      if (hit) return hit;
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      });
    })
  );
});
