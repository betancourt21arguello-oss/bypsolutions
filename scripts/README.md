# Minute Activity Sync

Sincroniza el catálogo de actividades de Minute Data a Supabase
`public.activity_list`.

## Tres rutas disponibles

| Script | Transport | Costo | Estado |
|---|---|---|---|
| `sync-activities-adb.mjs` | `adb` por USB | gratis | **funcionando** — 47 actividades |
| `sync-cloud.mjs` | Mobile Next Cloud MCP | ~2 min/día | bloqueado — aprovisionamiento, ver abajo |

## 1. ADB local — la que funciona

```powershell
node scripts\sync-activities-adb.mjs --dry-run   # scrape, no escribe
node scripts\sync-activities-adb.mjs             # sync real
```

Tarea Windows `Minute Activity Sync`, 05:30 diario. Requiere el Samsung
conectado, desbloqueado y con Minute en sesión iniciada.

## 2. Cloud + GitHub Actions — configurado, bloqueado en aprovisionamiento

Workflow en `.github/workflows/minute-activity-sync.yml`, cron `0 9 * * *`
(09:00 UTC = 05:00 America/Caracas, UTC-4 sin horario de verano). YAML validado.

### El APK ya no es un problema

`mobilenext_install_app` acepta **`fileId`** de una app almacenada, y también
`mobilenext_allocate_device` acepta `fileId` para preinstalar. El APK de Minute
ya está en tu cuenta (`1.28.0 / build 1004033`):

```
app   id: 15699c9d-5ce8-4191-bdb6-759272dabbf1
file  id: 191dd68a-d431-47e5-b9bc-a3d26f60f168   ← este es el fileId
```

El workflow lo pasa como `MINUTE_FILE_ID` y `sync-cloud.mjs` lo instala tras el
boott. Por defecto **no** se usa `PREINSTALL`: en las pruebas, la única
asignación que llegó a listarse fue una con `fileId`, y tampoco terminó de
aprovisionar. Instalar después del boot es el flujo documentado y evita depender
de ese comportamiento incierto.

Si el archivo expira (`expiresAt: 2026-11-02`), hay que volver a subirlo y
actualizar el id.

### Bloqueo real: el pool de Pixel 10 no aprovisiona

Medido el 5 de octubre con ~4 sesiones distintas:

| sessionId | fileId | resultado |
|---|---|---|
| `094da6cf-...` | no | **funcionó** (serial `57261FDCR00984`) |
| `30853476-...` | no | atascado >40 min |
| `ea8ba89d-...` | sí | atascado >40 min |
| `5924088e-...` | sí | atascado >11 min de polling activo |

La primera asignación del día funcionó; **todas las posteriores fallaron**. El
polling más reciente (`scripts/cloud-try.ps1`) muestreó 25 veces en 11 minutos y
nunca pasó de `allocating`.

Esto **no es un bug del código ni un problema de cuota**. Parece capacidad o
disponibilidad del pool de dispositivos de tu plan HOBBY, que en Android 16 solo
ofrece Google Pixel 10. No es reproducible desde la API.

Cuando sí funciona, la secuencia es:

1. Liberar la asignación anterior desde https://app.mobilenext.ai/dashboard/sessions/
2. Reservar el dispositivo
3. Esperar a que pase a `online`
4. `mobilenext_install_app` con `fileId`
5. `mobilenext_launch_app`
6. Scrape + Supabase
7. Liberar el dispositivo en `finally`

#### Deadlock conocido

Si una asignación se queda en `allocating`, **no se puede liberar por API**:
`mobilenext_release_device` exige `device` (serial), pero sin serial solo
tienes el `allocationId`. Con **1 asignación concurrente** eso bloquea todo lo
demás. La única salida es el dashboard. `sync-cloud.mjs` incluye el link exacto
en el mensaje de error para ese caso.

### Secretos y variables requeridos

| Nombre | Tipo | Dónde |
|---|---|---|
| `MOBILENEXT_TOKEN` | secret | Settings → Secrets |
| `SUPABASE_SERVICE_ROLE_KEY` | secret | Settings → Secrets |
| `MINUTE_EMAIL` | secret | Settings → Secrets |
| `MINUTE_PASSWORD` | secret | Settings → Secrets |
| `MOBILENEXT_MCP_URL` | variable | Settings → Variables |
| `SUPABASE_URL` | variable | Settings → Variables |

### Por qué GitHub Actions y no un Cloudflare Worker

Un Worker **no sirve aquí**. El scraper hace ~60-80 subrequests por corrida
(1 dump + 1 swipe por scroll, ~16 scrolls, más reintentos). El plan Free de
Workers permite 50 subrequests por invocación; el plan Paid sube a 1000 pero
añade facturación por uso. Además los Cron Triggers de Workers tienen granularidad
de 1 minuto pero la invocación tiene límites de duración que chocan con una
espera de dispositivo de 15-20 minutos. GitHub Actions da 45 minutos de
timeout y sin límite relevante de subrequests.

## Bloqueo actual del cloud

El dispositivo quedó atascado en estado `allocating` y **no se puede liberar
por API**:

```
60fef472-895b-401d-8cec-71ff65754ea0, Google Pixel 10, ..., allocating,
sessionId 30853476-6795-4d68-a7b1-e19845ad7288
```

`mobilenext_release_device` rechaza el argumento: *"This is an allocationId or
sessionId, not a device serial"* — porque aún no tiene serial. Como tu plan es
**1 asignación concurrente**, esto bloquea cualquier otro allocate.

**Liberarlo desde el dashboard:**
https://app.mobilenext.ai/dashboard/sessions/30853476-6795-4d68-a7b1-e19845ad7288

### Nota

Los scrapers cloud están escritos y validados sintácticamente, pero **ninguno ha
corrido end-to-end**. En ADB sí: 47 actividades reales el 3 de octubre. En cloud
solo se logró provisionar un dispositivo (antes de que Minute estuviera en el
catálogo); nunca se completó una corrida con la app instalada.

## Limitación del parser

Ambas rutas comparten el mismo parser, anclado en el **chip de categoría**
(vocabulario cerrado). Si Minute reorganiza la tarjeta o agrega una categoría,
esa categoría se ignora en silencio. Verificación diaria:

```sql
select count(*) from activity_list
where is_active and last_seen_at = current_date;
```

Si cae respecto al run anterior, el layout cambió.

## Credenciales

`scripts/.env` tiene la `service_role` de Supabase en texto plano y está en
`.gitignore`. Las credenciales de Minute **no** están ahí: el scraper ADB no
hace login (asume sesión ya iniciada). El scraper cloud sí las usa, pero solo
si se las pasas por variables de entorno.