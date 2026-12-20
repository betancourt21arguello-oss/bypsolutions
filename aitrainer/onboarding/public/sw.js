// Service Worker para mantener dominio activo y cache básico
const CACHE_NAME = 'byp-onboarding-v2';
const STATIC_ASSETS = [
  '/aitrainer/onboarding/',
  '/aitrainer/onboarding/index_enhanced.html',
  '/aitrainer/podio/logo.webp'
];

// Instalar service worker
self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting())
  );
});

// Activar service worker
self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys().then(cacheNames => {
      return Promise.all(
        cacheNames.map(cacheName => {
          if (cacheName !== CACHE_NAME) {
            return caches.delete(cacheName);
          }
        })
      );
    }).then(() => self.clients.claim())
  );
});

// Interceptar fetch requests
self.addEventListener('fetch', event => {
  // Mantener dominio activo con heartbeats periódicos
  if (event.request.url.includes('/aitrainer/onboarding/')) {
    event.respondWith(
      fetch(event.request)
        .then(response => {
          // Cachear respuesta si es exitosa
          if (response.ok) {
            const clonedResponse = response.clone();
            caches.open(CACHE_NAME).then(cache => {
              cache.put(event.request, clonedResponse);
            });
          }
          return response;
        })
        .catch(() => {
          // Fallback al cache si hay error de red
          return caches.match(event.request);
        })
    );
  }
  
  // Heartbeat para mantener conexión activa
  if (event.request.url.includes('/aitrainer/onboarding/heartbeat')) {
    event.respondWith(
      new Response(JSON.stringify({ status: 'active', timestamp: Date.now() }), {
        headers: { 'Content-Type': 'application/json' }
      })
    );
  }
});

// Manejar mensajes del cliente
self.addEventListener('message', event => {
  if (event.data === 'keepAlive') {
    // Mantener el service worker activo
    setInterval(() => {
      self.clients.matchAll().then(clients => {
        clients.forEach(client => {
          client.postMessage({ type: 'ping', timestamp: Date.now() });
        });
      });
    }, 25000);
  }
});