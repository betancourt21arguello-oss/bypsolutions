/* Stub de limpieza — NO es un service worker de verdad.
 *
 * Que hace aqui
 * -------------
 * En despliegues viejos, el service worker del portal-app se publicaba en la
 * raiz del dominio (/sw.js) en vez de /portal-app/sw.js. Con esa URL, el
 * scope del SW era "/" y por eso interceptaba TODAS las rutas del dominio:
 * /qa/, /crm/, la landing... El navegador se quedaba con ese SW instalado y
 * las navegaciones se rompian con:
 *
 *   The FetchEvent for "https://bypsolutionsbpo.com/qa/" resulted in a
 *   network error response
 *
 * Este archivo ocupa ahora ese path. Un SW que se auto-desregistra en
 * "activate" no intercepta nada y, al activarse, libera el control de las
 * paginas que tenia capturado. Los navegadores que aun tengan el SW viejo
 * lo detectan en la siguiente navegacion, descargan este stub y quedan
 * limpios.
 *
 * El SW que si sirve el portal-app vive en /portal-app/sw.js, con scope
 * /portal-app/ y con su propia guarda de rutas.
 */
self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.registration.unregister());
});
