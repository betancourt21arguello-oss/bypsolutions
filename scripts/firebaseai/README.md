# FirebaseAI — portal de datos de Minute (`/firebaseai`)

Portal estático que muestra, con datos reales del backend de Minute, la lista de
actividades de la organización, sus duraciones, los videos subidos (aprobados y no
aprobados con motivo), usuarios, calidad, cuotas y el estado real de los productos
Firebase.

> **Nuevo: portal QA de Minute (`scripts/firebaseai/qa/`).** Es la version operativa del
> scraper: acepta una lista de 100-200 cuentas con clave propia, guarda todo en Supabase
> y expone un portal web donde se consultan los videos, la tarea y el estado de revision.
> Ver la seccion [Portal QA multi-cuenta](#portal-qa-multi-cuenta) mas abajo y el analisis
> del APK en [`APK-ANALYSIS.md`](./APK-ANALYSIS.md).

## Archivos

| Ruta | Qué es |
| --- | --- |
| `public/firebaseai/index.html` | Página del portal (se sirve en `/firebaseai`) |
| `public/firebaseai/app.js` | Lógica del portal (11 pestañas, filtros, descargas) |
| `scripts/firebaseai/private-data/*` | Snapshot JSON + CSV generado por el colector (**privado, ignorado por git, nunca se publica**) |
| `scripts/firebaseai/collect.cjs` | Colector: login Firebase + llamadas a la API |
| `scripts/firebaseai/credentials.json` | Cuentas y API key (**no versionado**) |
| `scripts/firebaseai/update-daily.ps1` | Ejecuta el colector y escribe `update.log` |
| `scripts/firebaseai/install-daily-task.ps1` | Registra la tarea programada diaria |
| `scripts/firebaseai/smoke-test.cjs` | Valida el portal en un DOM simulado |

## Scraper horario -> tabla Supabase `minute_scrapper`

Guarda la actividad de los agentes de Minute en Supabase.

| Ruta | Qué es |
| --- | --- |
| `supabase/migrations/20240101000061_create_minute_scrapper.sql` | Tabla `minute_scrapper` (50 columnas, RLS solo service_role) |
| `scripts/firebaseai/minute-scraper.cjs` | El scraper (login Firebase + API de Minute + upsert) |
| `scripts/firebaseai/scraper-credentials.json` | Cuentas a scrapear (**no versionado**) |
| `scripts/firebaseai/.scraper-pass.txt` | Password (**no versionado**) |
| `scripts/firebaseai/run-scraper.ps1` | Una pasada del scraper (la usa la tarea programada) |
| `scripts/firebaseai/install-hourly-task.ps1` | Registra la tarea de Windows 06:00-21:00 Caracas |

### Comandos

```powershell
npm run scrape:minute:dry     # genera las filas sin escribir en Supabase
npm run scrape:minute         # ejecuta y escribe en Supabase
npm run scrape:minute:run     # igual, via run-scraper.ps1 (lee .scraper-pass.txt)
npm run scrape:minute:task    # registra/actualiza la tarea programada

Unregister-ScheduledTask -TaskName MinuteScrapper-Hourly -Confirm:$false   # quitar
```

### Estructura de la tabla

La tabla tiene dos tipos de fila, distinguidos por `row_type`:

- **`row_type = 'video'`** — una fila por video subido (`dedupe_key = 'video:<uploadId>'`):
  `user_email`, `session_id`, `upload_id`, `log_id`, `task_id`, `task_name`,
  `task_category`, `duration_ms`, `duration_minutes`, `quality_overall` +
  `quality_clarity/variety/task`, `quality_json`, `size_bytes`, `blob_path`,
  `upload_status`, `approval`, `rejection_reason`, `recorded_at`, `uploaded_at`,
  `video_date` y los metadatos en `session_meta` / `upload_meta`.
- **`row_type = 'daily_summary'`** — una fila por usuario y día
  (`dedupe_key = 'daily:<email>:<fecha>'`):
  `day_total_minutes`, `day_session_count`, `day_video_count`,
  `logged_in_today` y `last_activity_at`.

El upsert es idempotente por `dedupe_key`, así que correr el scraper cada hora
actualiza el mismo registro en lugar de duplicarlo.

### Nota sobre `logged_in_today`

No se usa el `lastLoginAt` de Firebase porque **el propio scraper hace login cada
hora** y eso siempre devolvería `true`. El campo significa: el usuario tuvo una
sesión o un video con actividad hoy (fecha `America/Caracas`).

### Zona horaria

La franja es **06:00-21:00 hora de Venezuela (UTC-4)**. `install-hourly-task.ps1`
convierte cada hora de Caracas a la hora local del equipo antes de crear los
disparadores (en un equipo UTC-6 quedan 04:00-19:00 locales), porque Task
Scheduler no permite acotar una repetición horaria a un rango.

Las fechas del scraper (`video_date`) siempre se calculan con
`Intl.DateTimeFormat` en `America/Caracas`, sin importar la zona del equipo.
## Portal QA multi-cuenta

Scraper + portal web para QA de revision: entra con las credenciales de Minute de una
cuenta (o de una lista de 100-200), recorre la API y te devuelve **videos subidos, tarea,
minutos, si fue revisado, si fue aprobado o rechazado (con el motivo) y el resto de
metadatos de QA**. Todo se persiste en Supabase.

| Ruta | Qué es |
| --- | --- |
| `scripts/firebaseai/qa/server.cjs` | Portal web local (interfaz + API) |
| `scripts/firebaseai/qa/run.cjs` | CLI multi-cuenta |
| `scripts/firebaseai/qa/lib/` | Cliente Minute, colector, orquestador, store de Supabase |
| `scripts/firebaseai/qa/accounts.example.csv` | Formato de la lista de cuentas |
| `scripts/firebaseai/qa/function-test.mjs` | Prueba del backend edge sin desplegar |
| `scripts/firebaseai/qa/set-secrets.cjs` | Pone los secretos en Pages y genera el `QA_TOKEN` |
| `public/qa/` | Interfaz del portal (estatica, la misma en local y en el dominio) |
| `functions/qa/api/[[path]].js` | Pages Function: la API del portal en el dominio |
| `supabase/migrations/20260101000077_minute_qa.sql` | Tablas `minute_qa_*` (ya aplicada) |
| `scripts/firebaseai/APK-ANALYSIS.md` | Analisis del APK 1.29.0 y del modelo de revision |

### Comandos

```powershell
npm run qa:portal                    # portal en http://127.0.0.1:5178/qa/
npm run qa:scrape -- --file=accounts.csv --workers=2
npm run qa:scrape:dry -- --file=accounts.csv --mode=quick   # no escribe en Supabase

node scripts/firebaseai/qa/run.cjs --from=supabase --mode=quick --workers=3
node scripts/firebaseai/qa/run.cjs --file=accounts.csv --max-sessions=20 --start-date=2026-10-01
node scripts/firebaseai/qa/function-test.mjs --live <correo> <clave>   # prueba del backend edge
```

Opciones del CLI: `--file=`, `--from=supabase`, `--mode=full|quick`, `--workers=N`,
`--limit=N`, `--max-sessions=N`, `--start-date=`, `--end-date=`, `--dry-run`,
`--no-admin`, `--no-save-passwords`, `--report=`.

### Publicarlo en el dominio (`https://bypsolutionsbpo.com/qa/`)

El portal ya esta partido en dos piezas que funcionan en local y en la nube:

- **La interfaz** (`public/qa/`) es estatica: la sirve Cloudflare Pages desde `dist/qa/`.
  Calcula la ruta de la API como relativa (`api/`), asi que la misma copia sirve
  en `http://127.0.0.1:5178/qa/` y en `https://bypsolutionsbpo.com/qa/`.
- **La API** es la Pages Function `functions/qa/api/[[path]].js`, que se invoca en
  `/qa/api/*`. Es la unica que puede llevar la `service_role` de Supabase y salir a la
  API de Minute con credenciales.

#### 1. Secretos del proyecto Pages (`byp-solutions`)

```powershell
node scripts/firebaseai/qa/set-secrets.cjs
```

Ese script pone los cuatro secretos de una vez y te imprime el token:

| Secreto | De donde sale |
| --- | --- |
| `QA_TOKEN` | **Lo inventamos nosotros**: es un texto aleatorio de 32 caracteres que genera el script (`crypto.randomBytes(24)`) y que funciona como llave compartida entre el navegador y el Worker. No viene de ningun servicio. Se guarda en `scripts/firebaseai/qa/.qa-token` (ignorado por git) para poder recuperarlo. |
| `SUPABASE_URL` | Del `.env` del proyecto (`SUPABASE_URL` o `VITE_SUPABASE_URL`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Del `.env` (`SUPABASE_SERVICE_ROLE_KEY` o `SUPABASE_SECRET_KEY`) |
| `MINUTE_QA_MAX_SESSIONS` | Cuantas sesiones trae la consulta de una cuenta desde la nube (40 por defecto) |

Que hace el token, en corto: **es el candado de la API**. Sin el, `/qa/api/*` responde
401; con el, responde los datos. El navegador lo pide la primera vez (dialogo) y lo guarda
en `sessionStorage`, asi que solo se escribe una vez por sesion del navegador.

Si lo pierdes o quieres rotarlo:

```powershell
node scripts/firebaseai/qa/set-secrets.cjs --token=otro-token-de-32-caracteres-minimo
```

Opcional: `QA_ALLOWED_EMAILS` (lista separada por comas) deja usar el portal solo a
ciertos correos; se leen de `cf-access-authenticated-user-email`, o sea, funciona con
Cloudflare Access delante.

#### 2. Deploy

```powershell
npm run build          # Vite copia public/qa/ a dist/qa/
npm run deploy:pages   # wrangler pages deploy dist  (sube dist/ + functions/)
```

> Importante: `wrangler pages secret put` **no sube las functions**. Crea un
> despliegue nuevo sin ellas, asi que si pones secretos hay que volver a hacer
> deploy despues (o el portal queda sin API: 404). `set-secrets.cjs` pone los
> secretos; el deploy va aparte.

> `_routes.json` es lo que decide que rutas invocan la Function. Sin la linea
> `/qa/api/*` el portal devolveria el HTML del sitio en vez de la API, y no da error:
> parece un portal vacio. Ya esta actualizado.

#### 3. Lo que cambia al estar en la nube

| | Local | Nube |
| --- | --- | --- |
| Consultar una cuenta suelta | si, completa | si, hasta `MINUTE_QA_MAX_SESSIONS` (40) sesiones |
| Cargar 100-200 cuentas | si, con progreso en vivo | **no desde el navegador**: se guarda la lista y se corre desde el PC |

La carga masiva se hace desde el PC porque una invocacion de Worker tiene limite de
tiempo. El flujo es: guardas la lista -> en tu equipo
`npm run qa:scrape -- --from=supabase` -> los datos quedan en Supabase y el portal
los muestra al consultar cada cuenta.

### La interfaz del portal

Una sola pestana: **Consultar cuenta**. Se escribe el correo y la clave, se consulta, y
sale la tabla de videos con la tarea, el estado de revision y el motivo. Abajo hay un
bloque desplegable con de donde sale cada dato y como se lee el estado de revision.

Al consultar, **el correo y la clave quedan guardados en Supabase** (tabla
`minute_qa_accounts`, con RLS activa: solo se lee con la service_role), junto con los
videos, las sesiones y el estado de la ultima corrida. Sirve para no volver a escribir
la clave y para correr la carga de varias cuentas de un tiron.

> Lo que quedo de las otras pestanas (carga masiva, dashboard, lista) no se borro del
> codigo del backend: se sigue usando por CLI (`run.cjs`) y por el portal local.

### La lista de cuentas

Formato CSV/JSON con `email,password,label` (tambien acepta `correo;clave;etiqueta`):

```csv
email,password,label
agente01@organizacion.com,ClaveDeEjemplo,Agente 01
```

Se puede cargar de tres formas:

1. **Guardandola desde el portal**: cada consulta guarda el correo y la clave, asi que
   la lista se arma sola a medida que consultas.
2. **Archivo local**: `--file=accounts.csv`.
3. **Supabase**: tabla `minute_qa_accounts` (lo que usa `--from=supabase` y las corridas
   programadas).

> `minute_qa_accounts.password` es **sensible**. La tabla tiene RLS activa sin policies
> para `anon`/`authenticated`: solo se lee con la `service_role` key. Si prefieres no
> guardar claves en la base, usa `--no-save-passwords` y pasa siempre la lista por archivo.

### Tablas

| Tabla | Contenido |
| --- | --- |
| `minute_qa_runs` | Una fila por corrida (cuentas, videos, marcados, requests, duracion) |
| `minute_qa_accounts` | Cuentas, su clave, y el estado del ultimo scrape |
| `minute_qa_sessions` | Una fila por sesion: tarea, duracion, calidad, estado de revision, motivos |
| `minute_qa_videos` | Una fila por video: archivo, ruta en Azure Blob, calidad por factor, estado de revision |

Idempotencia por `dedupe_key` (`video:<uploadId>` | `session:<sessionId>`): repetir la
corrida actualiza, no duplica.

### Como se lee el estado de revision

La API **no** expone un "revisado el dia X" para los videos limpios. Lo que expone es el
**flag**:

- **aprobado** = la sesion no trae flag
- **rechazado / marcado** = trae flag, con `flaggedVideoCount` y los motivos
- **veredicto** (`feedback` / `fraud`) = solo lo devuelve el endpoint de admin
  (`GET /api/v1/organizations/{org}/uploads/report?include_flags=true`); el backend se lo
  esconde al dueño a proposito

El portal lo dice en pantalla en vez de inventar datos. Detalle en `APK-ANALYSIS.md`.

### Ritmo y por que

El trazo se pacea con un unico limitador global (separacion minima + dispersion
aleatoria, concurrencia limitada) aunque haya varias cuentas en paralelo, y se refresca
el `idToken` en vez de volver a hacer login en cada llamada: el patron se parece al de
una app normal y no dispara alertas de abuso. Ante un 429 se respeta `Retry-After`; ante
un 5xx hay backoff exponencial.

Lo que SI dispara alertas (y esta controlado):

| Riesgo | Control |
| --- | --- |
| Muchos logins fallidos desde la misma IP (Firebase lo detecta como fuerza bruta) | Maximo 2 alias de dominio por cuenta, pausa de 1.5-4 s entre intentos, y si Firebase responde `TOO_MANY_ATTEMPTS` / `BLOCKING_FUNCTION` la corrida hace una pausa de 90 s en vez de insistir |
| Rafaga de peticiones | Separacion minima de 220 ms + dispersion de hasta 260 ms, y un limitador global compartido entre cuentas |
| Un login por peticion | Un solo `idToken` por cuenta y corrida (dura 1 h); se refresca, no se re-loguea |
| Trazo que no parece una app | `X-App-Version: 1.29.0` y `User-Agent` iguales a los de la app movil |

Ajustables por variable de entorno: `MINUTE_QA_MIN_INTERVAL_MS`, `MINUTE_QA_JITTER_MS`,
`MINUTE_QA_MAX_CONCURRENT`, `MINUTE_QA_ACCOUNT_DELAY_MS`, `MINUTE_QA_TIMEOUT_MS`,
`MINUTE_QA_MAX_LOGIN_VARIANTS`, `MINUTE_QA_RATE_LIMIT_PAUSE_MS`,
`MINUTE_QA_DOMAIN_VARIANTS=0` (desactiva los alias de dominio).

Lo que el scraper **no** hace (y queda fuera a proposito): no suplanta huellas TLS, no
rota IP ni proxies, no resuelve CAPTCHAs y no prueba credenciales que no sean de la lista.
Eso ya no es QA: es evasion, y es justo lo que el veredicto `fraud` de Minute castiga.

Estimacion: una cuenta con ~90 videos consume ~190 peticiones. Con 200 cuentas en modo
`quick` (la mitad de peticiones) y 2-3 en paralelo, la corrida completa es de un par de
horas.

### Exponer el portal fuera del equipo

Por defecto escucha solo en `127.0.0.1` y la API va abierta. Para exponerlo:

```powershell
$env:MINUTE_QA_PORTAL_TOKEN = "una-clave-larga"
$env:MINUTE_QA_PORTAL_HOST = "0.0.0.0"
npm run qa:portal
```

Con token definido, todas las rutas `/api/*` exigen `x-qa-token` (o `?token=`). Para
acceso desde fuera, ponlo detras de Cloudflare Access o un tunel con TLS.

---

## Comandos


```powershell
npm run data:firebaseai            # regenerar el snapshot
npm run data:firebaseai:update     # igual, con log en update.log
npm run data:firebaseai:task       # registrar la tarea programada diaria (07:30)
node scripts/firebaseai/collect.cjs --files=50                      # adjuntar 50 videos
node scripts/firebaseai/collect.cjs --accounts=residencial@...      # solo una cuenta
node scripts/firebaseai/smoke-test.cjs                              # validar el portal
```

Quitar la tarea: `Unregister-ScheduledTask -TaskName FirebaseAI-Minute-data -Confirm:$false`

## Credenciales

Copia `credentials.example.json` a `credentials.json` y añade cada cuenta con su
contraseña. El colector inicia sesión contra
`identitytoolkit.googleapis.com/v1/accounts:signInWithPassword` con la API key web
del proyecto y usa el `idToken` como `Authorization: Bearer` en la API de Minute.

**Para ver la sección "Usuarios de la organización" y el reporte completo de uploads
hace falta una cuenta con rol `org admin`.** Con rol `member` los endpoints
`/organizations/{org}/users`, `/uploads/report`, `/stats` y `/activity/sessions`
responden 403 y el portal lo explica en pantalla en vez de inventar datos.

## Qué es real y qué no

| Dato | Origen verificado |
| --- | --- |
| Tareas y duraciones | `GET /api/v1/orgs/{org}/tasks` + `/tasks/progress` |
| Videos / sesiones | `GET /api/v1/organizations/{org}/sessions` |
| Archivos `.mp4` y rutas | `GET /api/v1/organizations/{org}/sessions/{id}` |
| Calidad | `GET /organizations/{org}/quality-summary` y `/quality-screen` |
| Cuotas | `GET /api/v1/orgs/{org}/quota` |
| Cámara compatible | `GET /api/v1/devices/native-camera-policy` |
| Realtime Database | **No existe** en el proyecto (404 en todas las regiones) |
| Cloud Firestore | **No existe** ("database (default) does not exist") |
| Cloud Storage | **No existe** ("bucket does not exist") |

Firebase solo se usa para **Authentication**. La metadata vive en el backend de Minute
(Postgres) y los videos en **Azure Blob Storage**
(`minutepreview.blob.core.windows.net/data/{orgId}/{userId}/{sessionId}/…_preview.mp4`).
El portal sondea esos tres productos Firebase en cada ejecución y muestra el resultado
literal, en vez de suponer que están activos.

## Aviso antes de publicar en internet

`scripts/firebaseai/private-data/` y `scripts/firebaseai/credentials.json` están en
`.gitignore` a propósito: el snapshot contiene **correos de usuarios**, cuotas y
**URLs firmadas de video** (caducan ~1 h), y las credenciales son secretos.

Consecuencia práctica: como la carpeta no se versiona, un despliegue vía CI
(p. ej. Cloudflare Pages) publicará el portal **sin datos** y mostrará el aviso de
"ejecuta el colector". Para tenerlo publicado y actualizado hay dos caminos:

1. **Recomendado:** ejecutar el colector dentro del build de CI con las credenciales
   como variables secretas y publicar la ruta detrás de **Cloudflare Access**.
2. Versionar el snapshot (quitarlo de `.gitignore`), asumiendo que los correos y los
   enlaces de video quedarán accesibles públicamente.

Las URLs firmadas caducan, así que para ver videos en un portal publicado hay que
regenerar el snapshot (la tarea diaria lo hace) o consultar la API en vivo.
