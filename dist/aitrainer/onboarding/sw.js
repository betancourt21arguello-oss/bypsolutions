// Service Worker seguro: no intercepta fetch ni cachea HTML/JS.
// Si una versión anterior quedó registrada, limpia sus cachés al activarse.
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((key) => key.startsWith('byp-onboarding') || key.startsWith('onboarding-awake')).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
      .catch(() => {})
  );
});
