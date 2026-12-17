/* aiTrainer App - ByP Solutions - Service Worker (scope estricto /aitrainer/app/) */
const CACHE_NAME = 'aitrainer-app-v1';
const SCOPE_PATH = '/aitrainer/app/';
const SHELL_ASSETS = [
  '/aitrainer/app/logo.png',
  '/aitrainer/app/icons/android/launchericon-192x192.png',
  '/aitrainer/app/icons/android/launchericon-512x512.png',
  '/aitrainer/app/icons/ios/180.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(SHELL_ASSETS).catch(() => undefined)),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('aitrainer-app-') && k !== CACHE_NAME)
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(SCOPE_PATH)) return;

  // Nunca cachear API, SW ni manifest.
  if (
    url.pathname.startsWith('/aitrainer/app/api/') ||
    url.pathname === '/aitrainer/app/sw.js' ||
    url.pathname === '/aitrainer/app/manifest.webmanifest'
  ) {
    return;
  }

  // Navegacion: network-first con fallback al shell.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put('/aitrainer/app/index.html', copy));
          }
          return res;
        })
        .catch(() => caches.match('/aitrainer/app/index.html').then((c) => c || new Response(null, { status: 503 }))),
    );
    return;
  }

  // Assets con hash: network-first.
  if (/\/assets\/.+-[A-Za-z0-9_-]+\.(js|css)$/.test(url.pathname)) {
    event.respondWith(
      fetch(request)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((c) => c.put(request, copy));
          }
          return res;
        })
        .catch(() => caches.match(request).then((c) => c || new Response(null, { status: 503 }))),
    );
    return;
  }

  // Iconos y estaticos: cache-first.
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(request, copy));
        }
        return res;
      });
    }),
  );
});
