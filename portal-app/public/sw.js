/* Portal de Reclutadores - ByP Solutions - Service Worker */
const CACHE_NAME = 'portal-app-v1';
const APP_SHELL = [
  '/portal-app/',
  '/portal-app/index.html',
  '/portal-app/manifest.webmanifest',
  '/portal-app/icons/android/launchericon-192x192.png',
  '/portal-app/icons/android/launchericon-512x512.png',
  '/portal-app/icons/ios/180.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(APP_SHELL))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);

  // Only handle same-origin requests
  if (url.origin !== self.location.origin) return;

  // Navigation requests: network-first with cache fallback (offline support)
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) =>
            cache.put('/portal-app/index.html', copy)
          );
          return response;
        })
        .catch(() => caches.match('/portal-app/index.html'))
    );
    return;
  }

  // Static assets (JS/CSS/images): cache-first with network fallback
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      });
    })
  );
});