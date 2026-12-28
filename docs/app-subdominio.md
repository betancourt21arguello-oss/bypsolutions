# aiTrainer App en `app.bypsolutionsbpo.com`

Cómo mover la app de `https://bypsolutionsbpo.com/aitrainer/app/` a
`https://app.bypsolutionsbpo.com/` (raíz del subdominio, sin subruta).

## Idea central

Cloudflare Pages sirve **el mismo `dist/` en todos los dominios adjuntos a un
proyecto**. Por eso no basta con adjuntar el subdominio al proyecto actual
(`byp-solutions`): en `app.bypsolutionsbpo.com/` se vería la landing del sitio,
no la app.

La forma limpia es un **segundo proyecto de Pages** (`byp-aitrainer-app`) que
publica únicamente la app, compilada con base `/`, y con el custom domain
`app.bypsolutionsbpo.com` adjunto. La API de ese proyecto vive en `/api/*` y
es la misma Function que hoy corre en `/aitrainer/app/api/*` (misma fuente en
el repo, sin duplicar código a mano).

La URL vieja **sigue funcionando durante toda la transición**. El redirect
301 de la URL vieja a la nueva es el último paso, cuando el subdominio ya
está verificado.

## Qué ya cambió en el código (esta rama)

Todo el cableado de rutas dejó de estar fijo en `/aitrainer/app/` y ahora se
deriva de `BASE_URL`, que Vite inyecta según el montaje:

- `vite.app.config.ts`: fábrica `createAppConfig({ basePath, outDir })`. El
  montaje por defecto sigue siendo `/aitrainer/app/` → `dist/aitrainer/app`
  (sin cambios para el sitio principal). El plugin de PWA reescribe
  manifest y `sw.js` a la base efectiva al copiarlos.
- `vite.app-subdomain.config.ts` (nuevo): mismo config con base `/` y salida
  a `dist-app/`.
- `aitrainer/app/index.html`: favicon/manifest/iconos con `%BASE_URL%`.
- `aitrainer/app/src/api.ts`: `API_BASE = ${BASE_URL}api` (exportado;
  `PaymentSection.tsx` lo importa en vez de repetir la constante).
- `aitrainer/app/src/main.tsx`: el Service Worker se registra en
  `${BASE_URL}sw.js` con scope `BASE_URL`.
- `aitrainer/app/src/components/LoginView.tsx`: logo desde `BASE_URL`.
- `functions/aitrainer/app/api/[[path]].js`: acepta los dos montajes, porque
  la ruta se extrae con
  `/^\/(?:aitrainer\/app\/)?api/` (antes estaba fijo `/aitrainer/app/api`).
- `scripts/prepare-app-subdomain.mjs` (nuevo): arma
  `dist-app/functions/` desde las fuentes canónicas (la Function, cuentas
  vinculadas y el cierre de `podioPayout.js`), adaptando solo las rutas de
  import; escribe `_routes.json` (`/api/*`), `_redirects` y `_headers` del
  subdominio. Si un import cambia en la fuente y el parche no lo encuentra,
  aborta en vez de publicar algo roto.
- `scripts/deploy-app-subdomain.mjs` (nuevo): despliega `dist-app/` en el
  proyecto `byp-aitrainer-app`, con el mismo manejo de token que
  `deploy-apply.mjs`.
- `package.json`: `build:app:subdomain` y `deploy:app:subdomain`.
- `public/_redirects`: bloque comentado con el redirect de corte — **todavía
  no activo**.

Nada más en el repo apuntaba a la URL vieja desde otras pantallas (ningún
link interno, email o CRM usa `/aitrainer/app/`), así que no hay enlaces que
actualizar. Ambas URLs comparten el mismo backend (Supabase, Firebase Auth de
Minute): no hay migración de datos.

## Pasos manuales en Cloudflare (una sola vez)

El código no puede hacer estos tres pasos: requieren la cuenta de Cloudflare.

1. **Crear el proyecto Pages** `byp-aitrainer-app`
   (Workers & Pages → Create → Pages), sin conectar git: el deploy se hace
   por wrangler desde este repo, igual que el sitio principal.
2. **Copiar las variables de entorno** del proyecto `byp-solutions` a
   `byp-aitrainer-app` (Settings → Environment variables → Production):

   | Variable | Obligatoria | Nota |
   |---|---|---|
   | `SUPABASE_URL` | Sí | La misma del proyecto principal |
   | `SUPABASE_SERVICE_ROLE_KEY` | Sí | La misma del proyecto principal (o `SUPABASE_SECRET_KEY`) |
   | `MINUTE_API_KEY` | Solo si el principal la define | Si no existe, aplica la key de Firebase quemada en el código |
   | `APP_MAX_FLAG_ENRICH`, `APP_MAX_SUBREQUESTS` | No | Tienen defaults en el código |

3. **Primer deploy del subdominio** desde la raíz del repo:

   ```bash
   npm run build:app:subdomain
   npm run deploy:app:subdomain
   ```

   (Necesita `CLOUDFLARE_API_TOKEN` en el entorno o en el `.env` del repo,
   igual que los demás deploys.)

4. **Adjuntar el custom domain**: en `byp-aitrainer-app` →
   Settings → Custom domains → `app.bypsolutionsbpo.com`.
   Si la zona `bypsolutionsbpo.com` está en la misma cuenta de Cloudflare,
   el registro DNS se crea solo; si el DNS vive en otro lado, crear un
   CNAME `app` → `byp-aitrainer-app.pages.dev` (con proxy activado).

5. **Verificar** antes de anunciar:

   - `https://app.bypsolutionsbpo.com/` abre el login de la app.
   - `https://app.bypsolutionsbpo.com/api/health` responde
     `{"ok":true,"service":"aitrainer-app","supabase":true}`.
   - Login real con una cuenta de Minute y una consulta al panel.
   - Instalar la PWA desde esa URL y abrirla desde el ícono.

## Avisos importantes

- **Es otro origen: las PWA instaladas no migran solas.** Quien tenga la app
  instalada desde la URL vieja tiene que abrir la nueva, desinstalar la
  anterior e instalarla de nuevo. La sesión guardada tampoco se transfiere
  (el `localStorage` es por origen): cada quien vuelve a iniciar sesión una
  vez. Hay que anunciarlo a los agentes.
- Mientras no se haga el corte, **ambas URLs reciben el mismo código**: cada
  release se despliega dos veces (sitio principal + subdominio).
- No mezclar paquetes: `dist-app/` solo va al proyecto `byp-aitrainer-app`;
  el guard de `scripts/deploy-pages.mjs` sigue exigiendo el `dist/` completo
  para el proyecto principal.

## Corte final (cuando el subdominio ya esté verificado)

1. En `public/_redirects`, descomentar las dos reglas del bloque
   "AITRAINER APP: CORTE AL SUBDOMINIO" y borrar el bloque viejo
   "AITRAINER APP (Finanzas PWA)".
2. Desplegar el sitio principal como siempre (`npm run build` completo +
   `npm run deploy:pages`). Desde ahí,
   `bypsolutionsbpo.com/aitrainer/app/*` redirige (301) a
   `app.bypsolutionsbpo.com/`.
3. Semanas después, ya con todos migrados, se puede sacar `build:app` del
   build completo y limpiar las entradas correspondientes de
   `scripts/deploy-pages.mjs` (`dist/aitrainer/app/index.html`,
   `dist/functions/aitrainer/app/api/[[path]].js` y la ruta
   `/aitrainer/app/api/*` de `public/_routes.json`) para que el deploy
   principal deje de publicar la app vieja.

**Rollback**: antes del corte, no adjuntar (o quitar) el custom domain no
afecta nada: la URL vieja sigue viva. Después del corte, alcanza con revertir
el cambio en `public/_redirects` y redesplegar el sitio principal.

## Mantenimiento

- Release normal: `npm run build` + `npm run deploy:pages` (sitio principal,
  que incluye la URL vieja durante la transición).
- Release al subdominio: `npm run build:app:subdomain` +
  `npm run deploy:app:subdomain`.
- La Function es una sola fuente (`functions/aitrainer/app/api/[[path]].js`);
  la copia para el subdominio se genera en cada build. Si el script de
  preparación aborta porque no encontró un import, hay que actualizar sus
  parches — es intencional: mejor fallar en local que publicar roto.
