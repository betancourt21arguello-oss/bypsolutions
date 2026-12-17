# ByP Solutions — Onboarding de Contributors (proxy propio)

Formulario propio (ej. `https://bypsolutionsbpo.com/aitrainer/onboarding`) que registra
contribuyentes y los agrega al **roster de Contributors** del workspace, **sin que el
navegador del usuario vea ni cargue nada de FieldMotion**.

El usuario solo habla con nuestro dominio. El backend crea la cuenta en FieldMotion
con el flujo oficial (correo → código de 6 dígitos → consentimiento → unirse al equipo)
y guarda el correo en nuestro panel de administración.

```
Navegador del usuario                Nuestro servidor                 FieldMotion
------------------------             ------------------                -----------
GET  /aitrainer/onboarding           (solo archivos propios)
POST /aitrainer/onboarding/api/start  ──►  Chromium (Xvfb, aislado)  ──►  /login (envía código al correo)
POST /aitrainer/onboarding/api/verify ──►  verifica código, país,   ──►  /verify-email, location, join-link
                                           consentimiento y se une
                                           al roster (WORKSPACE_TOKEN)
GET  /aitrainer/onboarding/admin      (Basic Auth: correos registrados)
```

## Cómo funciona internamente

Por cada registro el backend abre un contexto de Chromium aislado (cookies propias,
nunca compartidas con el usuario) y reproduce el flujo real de `record.fieldmotion.ai`:

1. `POST /login` con `email` + token de Turnstile → envía el código de 6 dígitos al correo
   y crea la cookie de registro.
2. `POST /verify-email` con `code` + Turnstile.
   - **Cuenta nueva**: el backend responde `next: "location"` y el formulario pide la
     ubicación del usuario (botón **Permitir ubicación y vincular**, con opción de respaldo
     `GEO_LAT/GEO_LON` de Venezuela). Luego `POST /api/identity/email/location`,
     `POST /verify-email` con el `agreement` aceptado y sesión iniciada.
   - **Cuenta ya existente**: FieldMotion inicia sesión directamente.
3. `POST /api/contributor/team/join-link` con `{"token": WORKSPACE_TOKEN}` → agrega el
   correo al roster (devuelve `vendorId`). **El flujo termina aquí**: el contexto de
   Chromium se cierra y no se muestran welcome/wallet/headset.
4. Guarda `email`, `nombre`, `vendorId`, equipo y fecha (sin IP) en `DATA_FILE` para el
   panel admin. En la pantalla de éxito se notifica al `window.opener`/padre con
   `postMessage({type:'byp-onboarding-complete'})` y se intenta cerrar el popup.

`/api/location` recibe `{sessionId, latitude, longitude, accuracy}`; si no se envían
coordenadas usa las de `GEO_LAT/GEO_LON/GEO_ACCURACY` como respaldo.

La sesión de registro vive en memoria 12 minutos (`SESSION_TTL_MS`); si expira, el usuario
vuelve a empezar.

## Requisitos

- Node.js 20+ (probado con Node 24).
- `playwright` + Chromium y `Xvfb` (el widget de Cloudflare Turnstile necesita Chromium con
  ventana; no funciona en headless).
- **La salida a internet del servidor debe estar en Venezuela** para que la verificación de
  país coincida con las coordenadas de Caracas. Si el servidor no está en Venezuela,
  configura `FM_PROXY` con un proxy HTTP venezolano (solo se usa para
  `/api/identity/email/location`).

## Instalación (sin Docker)

```bash
cd aitrainer/onboarding
npm install
npx playwright install chromium --with-deps   # instala Chromium y dependencias del sistema
sudo apt-get install -y xvfb                  # si no lo tienes
cp .env.example .env                          # edita WORKSPACE_TOKEN, ADMIN_USER, ADMIN_PASS
set -a; . ./.env; set +a
xvfb-run -a -s "-screen 0 1280x900x24" node server.js
```

La app escucha en `http://127.0.0.1:3000` y sirve:

- Formulario: `http://127.0.0.1:3000/aitrainer/onboarding`
- Admin (Basic Auth): `http://127.0.0.1:3000/aitrainer/onboarding/admin`
- CSV: `http://127.0.0.1:3000/aitrainer/onboarding/admin/export.csv`
- Healthcheck: `http://127.0.0.1:3000/aitrainer/onboarding/healthz`

## Instalación con Docker (recomendado)

```bash
docker build -t fm-onboarding .
docker run -d --name fm-onboarding --restart unless-stopped \
  --env-file .env -p 127.0.0.1:3000:3000 fm-onboarding
```

La imagen oficial de Playwright ya trae Chromium y Xvfb; el `CMD` arranca con `xvfb-run`.

## Producción en Cloudflare Pages (`bypsolutionsbpo.com/aitrainer/onboarding`)

La URL de producción es **`https://bypsolutionsbpo.com/aitrainer/onboarding`**
(Cloudflare redirige `http://` a `https://`).

> **Importante:** Cloudflare Pages/Workers no puede ejecutar Playwright/Chromium
> (no hay procesos ni Xvfb en el runtime de Functions). Por eso el backend Node
> de esta carpeta debe correr en un servidor aparte (VPS/Docker, con salida a
> internet desde Venezuela o `FM_PROXY`), y Cloudflare lo expone por detrás del
> mismo dominio con una Pages Function de proxy.

Piezas en el monorepo:

- `aitrainer/onboarding/` — código del backend Node (este proyecto).
- `scripts/build-onboarding-pages.mjs` — genera el formulario estático en
  `dist/aitrainer/onboarding/` (`index.html` + `assets/onboarding.{css,js}` +
  `assets/admin.css`). Se ejecuta con `npm run build:onboarding` y forma parte
  de `npm run build`.
- `functions/aitrainer/onboarding/[[path]].js` — Pages Function que reenvía
  `/aitrainer/onboarding/api/*`, `/aitrainer/onboarding/admin`,
  `/aitrainer/onboarding/admin/*` y `/aitrainer/onboarding/healthz` al backend
  Node definido en la variable de entorno del proyecto Pages
  `ONBOARDING_BACKEND_URL` (ej. `https://onboarding-api.bypsolutionsbpo.com`).
  El navegador sigue hablando solo con `bypsolutionsbpo.com`; nunca ve FieldMotion.
- `public/_routes.json`, `public/_redirects`, `public/_headers` — enrutan la
  Function y aplican CSP/no-store al formulario.

Pasos de despliegue:

```bash
# 1) Backend Node en un servidor con Docker (ver Dockerfile de esta carpeta):
#    - BASE_PATH=/aitrainer/onboarding
#    - WORKSPACE_TOKEN=<token de tu enlace #workspace=...>
#    - ADMIN_USER / ADMIN_PASS
#    - GEO_LAT/GEO_LON (Caracas) y, si el servidor no está en Venezuela, FM_PROXY
#    - TRUST_PROXY=1
#    Expónlo por HTTPS en un subdominio propio (ej. onboarding-api.bypsolutionsbpo.com)

# 2) Configurar el destino del proxy en el proyecto Pages "byp-solutions":
npx wrangler pages secret put ONBOARDING_BACKEND_URL --project-name byp-solutions
#    valor: https://onboarding-api.bypsolutionsbpo.com

# 3) Compilar el estatico (si no corriste el build completo) y desplegar:
npm run build:onboarding      # o: npm run build
npm run deploy:pages          # requiere CLOUDFLARE_API_TOKEN en el entorno/.env

# 4) Verificar:
curl -I https://bypsolutionsbpo.com/aitrainer/onboarding
curl https://bypsolutionsbpo.com/aitrainer/onboarding/healthz
```

El panel admin queda en
`https://bypsolutionsbpo.com/aitrainer/onboarding/admin` (la Function lo
proxea al backend, que exige Basic Auth con `ADMIN_USER`/`ADMIN_PASS`).

### Alternativa: todo en tu propio servidor (nginx)

## Publicarlo en tu dominio (nginx)

El ejemplo asume que **ByP Solutions** ya tiene nginx en `bypsolutionsbpo.com`:

```nginx
location /aitrainer/onboarding {
    proxy_pass http://127.0.0.1:3000;
    proxy_http_version 1.1;
    proxy_set_header Host $host;
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;
    proxy_read_timeout 120s;
}
```

Con eso quedan activos:

- `http://bypsolutionsbpo.com/aitrainer/onboarding`
- `http://bypsolutionsbpo.com/aitrainer/onboarding/admin`

Ajusta `BASE_PATH` si lo montas en otra ruta. `proxy_read_timeout` alto es importante:
`/api/start` y `/api/verify` ejecutan el flujo de navegador del lado del servidor.

## Variables de entorno

| Variable | Descripción | Default |
|---|---|---|
| `PORT` | Puerto HTTP local | `3000` |
| `BASE_PATH` | Ruta pública (sin barra final) | `/aitrainer/onboarding` |
| `WORKSPACE_TOKEN` | Token del enlace de invitación (`#workspace=...`) | — (obligatorio) |
| `ADMIN_USER` / `ADMIN_PASS` | Credenciales del panel admin (Basic Auth) | — |
| `GEO_LAT` / `GEO_LON` / `GEO_ACCURACY` | Coordenadas de respaldo para verificación de país (si el navegador no envía ubicación) | Caracas `10.4806, -66.9036, 30` |
| `FM_PROXY` | Proxy(s) HTTP de salida para la verificación de país, separados por coma | vacío |
| `FM_ORIGIN` | Origen de FieldMotion | `https://record.fieldmotion.ai` |
| `DATA_FILE` | Archivo JSON de registros | `./data/registrations.json` |
| `SESSION_TTL_MS` | Vida de una sesión de registro en memoria | `720000` (12 min) |
| `MAX_PENDING` | Máximo de registros simultáneos en curso | `10` |
| `TRUST_PROXY` | `1` detrás de nginx (para `req.ip` en rate limit) | `0` |
| `RATE_MAX_START` / `RATE_MAX_VERIFY` | Límite de intentos por IP cada 10 min | `6` / `20` |
| `FM_IGNORE_HTTPS_ERRORS` | `1` solo para entornos de prueba con TLS interceptado | `0` |

## Privacidad / sin rastreo

- El frontend carga **solo recursos propios** (CSS/JS locales, tipografía del sistema).
- No hay píxeles, analytics, fuentes externas ni cookies de terceros.
- La app **no establece cookies**; la sesión del formulario vive en memoria del navegador
  (`credentials: 'omit'`).
- CSP estricta: `default-src 'self'; script-src 'self'; ...; frame-ancestors 'none'`.
- `Referrer-Policy: no-referrer` y `X-Content-Type-Options: nosniff`.
- Todas las llamadas a FieldMotion ocurren en el servidor, en contextos de navegador
  aislados por registro.

## Panel de administración

`/aitrainer/onboarding/admin` (Basic Auth con `ADMIN_USER` / `ADMIN_PASS`) muestra los
correos registrados correctamente en el roster: nombre, correo, estado (`joined`), equipo /
`vendorId` y fecha. Incluye descarga CSV.

Cada fila corresponde a un `POST /api/contributor/team/join-link` exitoso con
`WORKSPACE_TOKEN`, es decir, el contribuyente quedó agregado al equipo del workspace.

## Verificación de Minute (placeholder)

Pendiente. El endpoint `POST /api/verify-minute` existe y responde `501 not_implemented`.
Cuando se quiera implementar, el flujo ya conocido es el handoff del equipamiento:
`POST /api/contributor/equipment-handoff/create` → abrir `/continue-on-phone#<code>` con
la sesión del contribuyente → `preview` y `redeem` → el perfil queda con
`equipment_ready: 1`.

## Notas de operación

- Si el correo ya tiene cuenta en FieldMotion, el registro inicia sesión y también se une
  al roster (no falla por correo repetido).
- Un código de 6 dígitos incorrecto devuelve error al usuario sin cerrar la sesión;
  puede reintentar (máx. 6 intentos).
- Si la verificación de país falla con `country_verification_failed`, revisa que la IP de
  salida del servidor (o `FM_PROXY`) sea de Venezuela.
- No exponer el puerto 3000 directamente a internet; usar el reverse proxy con TLS.
