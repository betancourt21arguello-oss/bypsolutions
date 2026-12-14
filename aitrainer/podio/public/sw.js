const VERSION = '__BUILD_VERSION__';
const CACHE_NAME = `podio-v${VERSION}`;

const SCOPE_PATH = new URL(self.registration.scope).pathname;

// Sin skipWaiting en install: la version nueva queda en espera y la pagina
// decide cuando activarla. Auto-skipear + reload automatico congelaba el hilo.
self.addEventListener('install', () => {});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key.startsWith('podio-v') && key !== CACHE_NAME)
          .map((key) => caches.delete(key))
      )
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (!url.pathname.startsWith(SCOPE_PATH)) return;

  // Navegaciones: red primero, para no servir un index.html de otra version.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const clone = response.clone();
            event.waitUntil(
              caches.open(CACHE_NAME).then((cache) => cache.put(request, clone))
            );
          }
          return response;
        })
        .catch(async () => {
          const cached = await caches.match(request);
          if (cached) return cached;
          const fallback = await caches.match(SCOPE_PATH);
          if (fallback) return fallback;
          return new Response('Offline', {
            status: 503,
            headers: { 'Content-Type': 'text/plain' },
          });
        })
    );
    return;
  }

  // Assets con hash en el nombre: cache primero, dentro del cache de esta version.
  // Solo se cachean respuestas JS/CSS reales. Si Cloudflare Pages devuelve el
  // index.html de fallback SPA (text/html) para una URL de activo que ya no
  // existe (build anterior con hash distinto), no se cachea ese HTML como si
  // fuera un recurso JS, evitando que el error de MIME persista entre recargas.
  event.respondWith(
    caches.open(CACHE_NAME).then((cache) =>
      cache.match(request).then((cached) => {
        if (cached) return cached;
        return fetch(request).then((response) => {
          if (response && response.ok) {
            const contentType = response.headers.get('content-type') || '';
            if (
              contentType.includes('javascript') ||
              contentType.includes('css')
            ) {
              const clone = response.clone();
              event.waitUntil(cache.put(request, clone));
            }
          }
          return response;
        });
      })
    )
  );
});

self.addEventListener('message', (event) => {
  if (event.data === 'SKIP_WAITING') self.skipWaiting();
});
