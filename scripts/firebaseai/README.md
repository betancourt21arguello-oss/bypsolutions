# FirebaseAI — portal de datos de Minute (`/firebaseai`)

Portal estático que muestra, con datos reales del backend de Minute, la lista de
actividades de la organización, sus duraciones, los videos subidos (aprobados y no
aprobados con motivo), usuarios, calidad, cuotas y el estado real de los productos
Firebase.

## Archivos

| Ruta | Qué es |
| --- | --- |
| `public/firebaseai/index.html` | Página del portal (se sirve en `/firebaseai`) |
| `public/firebaseai/app.js` | Lógica del portal (11 pestañas, filtros, descargas) |
| `public/firebaseai/data/*` | Snapshot JSON + CSV generado por el colector (**no versionado**) |
| `scripts/firebaseai/collect.cjs` | Colector: login Firebase + llamadas a la API |
| `scripts/firebaseai/credentials.json` | Cuentas y API key (**no versionado**) |
| `scripts/firebaseai/update-daily.ps1` | Ejecuta el colector y escribe `update.log` |
| `scripts/firebaseai/install-daily-task.ps1` | Registra la tarea programada diaria |
| `scripts/firebaseai/smoke-test.cjs` | Valida el portal en un DOM simulado |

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

`public/firebaseai/data/` y `scripts/firebaseai/credentials.json` están en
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
