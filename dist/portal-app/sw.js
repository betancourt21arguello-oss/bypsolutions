/* Portal de Reclutadores - ByP Solutions - Service Worker
 *
 * Estrategia de cache (v7):
 *   - index.html / navegación: network-first. Si offline, fallback al cache.
 *   - assets/* (JS/CSS hasheados): network-first. Como tienen hash en el
 *     nombre, las versiones viejas se vuelven inalcanzables.
 *   - sw.js / manifest: no se cachean (Cache-Control: no-store en _headers).
 *   - iconos / materials: cache-first (son inmutables).
 *
 * Alcance
 * -------
 * Este SW solo puede tocar lo que esta bajo /portal-app/. El scope por
 * defecto ya es ese, pero si alguna vez se registro con scope "/" (asi fue en
 * despliegues viejos, con el script en la raiz) se comia el dominio entero:
 * interceptaba /qa/, /crm/ y la landing, y las navegaciones devolvian el
 * portal-app cacheado en vez de la pagina pedida. Por eso el primer filtro
 * del fetch es la ruta, no solo el origen.
 *
 * El SW anterior a esta versión se auto-elimina al activarse para forzar
 * una actualización limpia (fix del bug "stale SW keeps serving old JS").
 */
const CACHE_NAME = 'portal-app-v10';
const SCOPE_PATH = '/portal-app/';
const APP_SHELL = [
  '/portal-app/manifest.webmanifest',
  '/portal-app/icons/android/launchericon-192x192.png',
  '/portal-app/icons/android/launchericon-512x512.png',
  '/portal-app/icons/ios/180.png',
];

const cacheOrUnavailable = (request) =>
  caches.match(request).then(
    (cached) => cached || new Response(null, { status: 503 }),
    () => new Response(null, { status: 503 }),
  );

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
    ).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Guarda de rutas: este SW solo atiende lo que esta bajo su scope. Sin
  // esto, un SW con scope "/" (como el que se publicaba en la raiz en los
  // despliegues viejos) se comia el dominio entero y rompia paginas que no
  // tenian nada que ver, como el portal QA de /qa/.
  if (!url.pathname.startsWith(SCOPE_PATH)) return;

  // El SW y el manifest NUNCA deben pasar por el cache: si se cachea el
  // sw.js a sí mismo, las actualizaciones nunca llegan al cliente. El
  // servidor ya envía Cache-Control: no-store para estos paths vía
  // _headers, pero lo reforzamos acá por si acaso.
  if (url.pathname === '/portal-app/sw.js' || url.pathname === '/portal-app/manifest.webmanifest') {
    return; // deja que la petición vaya directo a la red
  }

  // Hashed build assets (assets/index-*.js, index-*.css): network-first.
  // El nombre cambia en cada build, así que las entradas viejas quedan
  // huérfanas y se purgan solas cuando se llene la cuota.
  if (/\/assets\/.+-[A-Za-z0-9_-]+\.(js|css)$/.test(url.pathname)) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cacheOrUnavailable(request))
    );
    return;
  }

  // Navegación / index.html: network-first, fallback al cache offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) =>
              cache.put('/portal-app/index.html', copy)
            );
          }
          return response;
        })
        .catch(() => cacheOrUnavailable('/portal-app/index.html'))
    );
    return;
  }

  // Otros assets (iconos, materials): cache-first.
  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cacheOrUnavailable(request));
    })
  );
});
