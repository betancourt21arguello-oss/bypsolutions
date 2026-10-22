# Análisis del APK de Minute (`com.bakerdata.minute` 1.29.0)

Documento de referencia del análisis estático del APK oficial, hecho el **2026-10-21**,
combinado con la spec OpenAPI que ya vive en el repo (`openapi.json`, 121 endpoints) y con
sondeos en vivo de la API.

> El APK está en `scripts/firebaseai/apk/minute-1.29.0.apk` (77.1 MB, gitignored).
> SHA-256: `C03ABC84C8A8038768DEF11FEDCBE3FB634779ABF9680FB361D453052D659D57`

## 1. Cómo se obtuvo y seabrió

| Paso | Cómo |
| --- | --- |
| Descarga | `https://d.apkpure.com/b/APK/com.bakerdata.minute?version=latest` (CDN de APKPure, HTTP 200, 77.107.319 bytes) |
| Versión declarada | 1.29.0, `versionCode` 1004038, `og:updated_time` = 2026-10-05 (página de APKPure) |
| Extracción | El APK es un ZIP: `Python zipfile` (no requiere 7-Zip ni apktool) |
| Lectura del código | React Native con **Hermes bytecode**: el bundle `assets/index.android.bundle` (7.865.320 bytes) empieza con el magic `c6 1f bc 03 c1 03 19 1f` |
| Lectura de strings | La tabla de strings de Hermes concatena los literales, así que se extrajeron con regex sobre el binario y contexto de ±110 caracteres |
| Contrato de API | `openapi.json` del repo + sondeos reales (`GET /users/me`, `/sessions`, `/sessions/{id}`, `/uploads/{id}`, `/quota`) |

## 2. Identidad de la app

- **Package**: `com.bakerdata.minute` · **versión** 1.29.0 · **Expo SDK 54** · **runtime** Expo Updates (`https://u.expo.dev/2797f249-d5d5-4c9c-8a47-57762db63a5d`)
- **Nueva arquitectura** de React Native activada (`newArchEnabled: true`), Hermes + Nitro Modules.
- Permisos: `CAMERA`, `RECORD_AUDIO`, `ACCESS_COARSE_LOCATION`, `ACCESS_FINE_LOCATION`, `ACCESS_NETWORK_STATE`.
- Deep link de Uber: `https://black-bay-0e74ede0f.7.azurestaticapps.net/uber-callback`.
- Analítica de terceros: PostHog (`us.i.posthog.com` / `eu.i.posthog.com`) y Sentry (`o447951.ingest.sentry.io`).
- Assets de onboarding en español/inglés/portugués (los videos de "buenos minutos").

## 3. Hosts y endpoints hallados en el binario

| Host | Uso |
| --- | --- |
| `https://minute-api-production.nicebush-c949d8c8.eastus2.azurecontainerapps.io` | **Backend de Minute** (Postgres + API REST). Es el que usa la app y el que ya consume `scripts/firebaseai/`. |
| `https://identitytoolkit.googleapis.com/v2/passwordPolicy?key=…` | Firebase Auth (política de contraseñas). El login real es `v1/accounts:signInWithPassword`. |
| `https://black-bay-0e74ede0f.7.azurestaticapps.net` | Deep links / callback de Uber. |
| `https://useminute.app/privacy`, `/terms` | Legal. |
| `https://u.expo.dev/2797f249-…` | Distribución de actualizaciones OTA. |

La app **no** embebe la API key de Firebase en el bundle: la clave web
`AIzaSyD1wdhw0mNPRIWA7ZALPnbZu4Lg7Lax5uE` (proyecto `d8amobile`) viaja en `resources.arsc`
y es la misma que ya usa el colector del repo.

### Rutas que la app usa

La app **no** escribe las rutas completas como literales: las compone con fragmentos. Se
reconstruyeron desde la spec y se **verificaron en vivo**:

```
/api/v1/users/me                                     -> orgs, resourceKey, rol
/api/v1/orgs/{org}/tasks                             -> catalogo de tareas
/api/v1/orgs/{org}/quota                             -> autorizacion de grabacion
/api/v1/organizations/{org}/sessions                 -> sesiones (+ flag de revision)
/api/v1/organizations/{org}/sessions/{sessionId}     -> archivos, calidad, motivos
/api/v1/uploads/{uploadId}                           -> estado y metadata del upload
/api/v1/organizations/{org}/users                    -> usuarios (solo org admin)
/api/v1/organizations/{org}/uploads/report           -> reporte de revision (solo org admin)
/api/v1/internal/video-flag-reasons                  -> catalogo de motivos (internal)
```

## 4. Modelo de revisión (lo que pediste: ¿revisado? ¿aprobado o rechazado?)

Del OpenAPI (`SessionFlagInfo`, `OwnerSessionFlagInfo`, `UploadFlagInfo`) y del bundle
(`recordingVerdictSchema`, `getRecordingVerdict`, `refreshRecordingVerdict`,
`flagReasonSchema`, `flaggedVideoCount`, `flagKey`):

### Dos vistas del mismo flag

| Vista | Campos | Quién la recibe |
| --- | --- | --- |
| **Admin** (`SessionFlagInfo`) | `verdict` (`feedback` \| `fraud`), `flaggedVideoCount` | Endpoint admin `uploads/report` |
| **Dueño** (`OwnerSessionFlagInfo`) | `flaggedVideoCount`, `reasons[]` (`key`, `title`, `description`) | El propio usuario, en `/sessions` y `/sessions/{id}` |

El backend esconde el veredicto al dueño **a propósito**: *"a fraud outcome disables the
account, so its flags never need explaining in the app, and the case verdict itself is
never served"*. Por eso, con una cuenta `member` nunca se ve `fraud`; hace falta una
cuenta con rol **org admin**.

### Semántica que usa el portal QA

| Estado en la UI | Condición real en la API |
| --- | --- |
| **Aprobado** | la sesión/video **no** trae flag |
| **Rechazado / marcado** | trae flag: `flaggedVideoCount > 0` y/o `reasons[]` |
| **Veredicto** | `feedback` (rechazo por revision de calidad) o `fraud` (caso de fraude) — solo admin |

> **Importante y honesto:** la API **no expone un "revisado el día X"** para los videos
> limpios. No hay `reviewed_at`. Por eso el portal dice *"aprobado (sin flag)"* y no
> *"revisado y aprobado"*: no se inventa un dato que el backend no da.

### Catálogo de motivos

`PUT /api/v1/internal/video-flag-reasons` (internal) sincroniza el catálogo
`video_flag_reasons` desde "catbear". Reglas del contrato:

- `key`: `^[a-z0-9_]{1,64}$`
- `title`: máx 200, `description`: máx 2000
- traducciones `es` / `pt` (si falta un campo, cae al inglés)
- el catálogo tiene **6 filas** hoy
- el archivo interno es una **copia de texto**: el archiving no se sincroniza, así que
  los flags históricos siguen apuntando a su `key` aunque el motivo se archive

### Calidad (segundo eje del QA)

`SessionQualityInfo.value` ∈ `needs_work | good | great`, y por chunk
(`ChunkQualityScores`) tres factores: **clarity**, **variety**, **task** — cada uno con su
propio `value`/`label`. Ejemplo real devuelto por la API:

```json
{"overall":{"value":"great","label":"Great"},
 "scores":[{"value":"great","label":"Great","category":"clarity"},
           {"value":"great","label":"Great","category":"variety"},
           {"value":"needs_work","label":"Needs work","category":"task"}]}
```

## 5. Lo que la API **no** expone (y por qué importa)

| No existe | Consecuencia para el QA |
| --- | --- |
| `reviewed_at` / timestamp de revisión | No se puede afirmar *cuándo* se revisó un video limpio. |
| Flag por video en la vista del dueño | El `flag` es **de sesión**; `flaggedVideoCount` dice cuántos videos de esa sesión hay marcados, pero no qué video concreto. |
| `verdict` para cuentas `member` | Sin rol admin no se distingue `feedback` de `fraud`. |
| Motivos por video | Los `reasons` son los distintos de la sesión, no uno por video. |
| `GET /uploads/{id}` con `flag` | El detalle del upload trae `status`, `durationMs`, `meta`, `taskWasBonusRate`; el flag vive en la sesión. |

## 6. Payloads reales verificados (2026-10-21)

`GET /api/v1/users/me`

```json
{"email":"…@empowerlinkbpo.net","resourceKey":"i9pIMd3O8xdmrvGY-CvHsQ","disabled":false,
 "organizations":[{"name":"Datoric Commercial - LATAM","resourceKey":"LatYdRGNFouRpUXatXZ6OA",
   "role":"member","orgType":"commercial","collectionTypes":["pt-2"],
   "cameraSources":["built-in","external"]}]}
```

`GET /api/v1/organizations/{org}/sessions` (elemento)

```json
{"sessionId":"9e6215f9-…","fileCount":1,"totalDurationMs":1361469,
 "recordedAt":"2026-10-10T16:09:38.738000Z","uploadedAt":"…","lastModified":"…",
 "taskId":"1b717430-…","taskName":"Machine Tending","bonusRate":false,"flag":null}
```

`GET /api/v1/organizations/{org}/sessions/{id}`

```json
{"sessionId":"…","files":[{"uploadId":"63e81e6f-…","filename":"…_0_preview.mp4",
   "url":"https://minutepreview.blob.core.windows.net/data/{org}/{user}/{session}/{session}_0/…?st=…&se=…&sig=…",
   "contentType":"video/mp4","size":104161354,"expiresAt":"…",
   "recordedAt":"…","quality":{"overall":{"value":"great","label":"Great"},"scores":[…]}}],
 "taskId":"…","taskName":"Machine Tending","unprocessedFiles":[],"flag":null}
```

`GET /api/v1/uploads/{id}`

```json
{"uploadId":"63e81e6f-…","sessionId":"…","logId":"…_0","status":"uploaded",
 "durationMs":1361469,"recordedAt":"…","createdAt":"…","userEmail":"…","userResourceKey":"…",
 "orgName":"…","orgResourceKey":"…","storageAccount":null,"taskId":"…","taskName":"…",
 "rateMultiplier":null,"rateSource":null,"meta":{}}
```

`GET /api/v1/orgs/{org}/quota` (cuenta `member`)

```json
{"recordingAuthorization":"APPROVED","blockedReason":null,"canUpload":true}
```

## 7. Hallazgos que cambiaron el diseño del scraper

1. **Un `idToken` por sesión, no un login por request.** El token dura 1 h; el cliente lo
   refresca con `securetoken.googleapis.com/v1/token`. Login repetido por cada llamada es lo
   que dispara los alertas de abuso de Firebase.
2. **`X-App-Version: 1.29.0`.** La app lo manda; el cliente del portal lo replica.
3. **El flag es de sesión, no de video.** El esquema de QA se modela así: `flagged`,
   `flagged_video_count`, `flag_reasons[]` a nivel sesión y video, sin inventar un
   "video X rechazado por motivo Y" que el backend no entrega.
4. **Los videos viven en Azure Blob**, no en Firebase: `minutepreview.blob.core.windows.net/data/{orgId}/{userId}/{sessionId}/{sessionId}_{index}/{sessionId}_{index}_preview.mp4`.
   La URL firmada caduca ~1 h; en Supabase se guarda la ruta permanente
   (`blob_path`) y la firma solo como información de la corrida.
5. **Firebase solo aporta Authentication.** Realtime Database, Firestore y Cloud Storage
   **no existen** en el proyecto (404 en todas las regiones): la metadata vive en Postgres
   detrás de Azure Container Apps. El portal lo dice explícitamente en vez de suponer.

## 8. Archivos que salieron de este análisis

| Ruta | Qué es |
| --- | --- |
| `scripts/firebaseai/apk/minute-1.29.0.apk` | El APK (gitignored por `*.apk`) |
| `scripts/firebaseai/qa/lib/minute-client.cjs` | Cliente Firebase Auth + API de Minute, con ritmo, reintentos y refresco de token |
| `scripts/firebaseai/qa/lib/collector.cjs` | Recorre la API y arma las filas de QA (sesiones, videos, revisión, calidad) |
| `scripts/firebaseai/qa/lib/runner.cjs` | Orquestador multi-cuenta (paralelo con ritmo global) |
| `scripts/firebaseai/qa/lib/store.cjs` | Upsert idempotente en Supabase |
| `scripts/firebaseai/qa/run.cjs` | CLI |
| `scripts/firebaseai/qa/server.cjs` | Portal web local |
| `public/qa/` | Interfaz del portal (estática, misma en local y en el dominio) |
| `functions/qa/api/[[path]].js` | Pages Function: la API del portal en `bypsolutionsbpo.com/qa/api/*` |
| `supabase/migrations/20260101000077_minute_qa.sql` | Tablas `minute_qa_*` |
