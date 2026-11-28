# Proceso Integral de Captura, Ingesta, Evaluación y Curación de Datos en Minute App (`com.bakerdata.minute` / Figure AI `Index`)

**Fecha del documento:** 18 de noviembre de 2026  
**Alcance:** Documentación técnica, operativa, contractual y de control de calidad de punta a punta sobre cómo funciona la recolección de datos egocéntricos en **Minute Data**, integrando: (1) Términos de Servicio (`useminute.app/terms`, vigentes desde el 2 de octubre de 2026), Política de Privacidad (`useminute.app/privacy`, vigente desde el 4 de octubre de 2026) y FAQs oficiales (`useminutefaqs.app`); (2) arquitectura pública del motor **`Index`** y del modelo **`Helix 2.5`** de **Figure AI Inc.**; (3) especificación OpenAPI oficial `Android Video Collect API` v0.1.0 (`openapi.json`, 121 endpoints) e ingeniería inversa del cliente móvil APK v1.29–1.31; (4) Manual y protocolos PMI / ISO 45001 de **BYP Solutions BPO** (`bypsolutionsbpo.com/aitrainer/manual`); (5) ecosistema global de partners/proveedores; y (6) evidencia empírica de 1.296 grabaciones y 16 videos auditados.

---

## 1. Identidad Corporativa y Ecosistema Global

### 1.1 Relación entre Minute Data, Baker Data LLC y Figure AI Inc.
- **Aplicación de captura de partners:** **Minute Data** — Google Play `com.bakerdata.minute` / Apple App Store `id6760918280`, publicada bajo **Baker Data LLC** (`3960 N 1st St, San Jose, CA 95134, EE. UU.`, contactos oficiales `contact@useminute.app`, `it@useminute.app` y `sam@useminute.app`).
- **Entidad matriz, contraparte legal y responsable del tratamiento de datos:** **Figure AI Inc.** (misma sede física en `3960 N 1st St, San Jose, CA 95134`). En los Términos y en la Política de Privacidad de `useminute.app`, Figure AI Inc. figura expresamente como la parte contratante y controladora de todos los datos recolectados.
- **Motor de datos y destino final de entrenamiento:** Los videos y sensores capturados en Minute alimentan **`Index`** (también distribuido de forma directa como `Figure INDEX`, `ai.figure.index` / `id6800436796`), la plataforma global de datos físicos de Figure AI creada para entrenar **`Helix` / `Helix 2.5`**, el modelo visión-lenguaje-acción (VLA) que controla los robots humanoides Figure 03.
- **Escala reportada (agosto – noviembre 2026):** Evolución desde 16M de videos y 264.000 descargas en su salida de *stealth* (25 de agosto de 2026) hasta ~37,5 millones de videos, ~1,26 millones de descargas en 108–112 países, ~210.000 colaboradores semanales activos y un ritmo de ingesta de hasta ~81 minutos de video por segundo (~816.000 horas/semana), elevando la tasa de éxito *zero-shot* de `Helix 2.5` en 30 hogares no vistos del 9% al 56%, con una densidad reportada de 373 tareas únicas, 1.146 objetos y 116 entornos por cada 1.000 horas curadas.

### 1.2 Modelo de distribución por Organizaciones y Partners (B2B2C / B2B)
Minute opera mediante un esquema multi-organización donde proveedores autorizados (*vendors / partners*) reclutan, capacitan, entregan o validan soportes de cabeza y liquidan pagos locales a colaboradores que ingresan a la app mediante **códigos de organización de 8 caracteres** (separando estrictamente organizaciones **Residenciales** y **Comerciales**):
- **Partners presentes en la operación BYP / EmpowerLink:** `Datoric - Residential - Western`, `Datoric Commercial - LATAM`, `Awign - Residential - LATAM`, `Perle - Residential LATAM` (*Project Pretzel*) y `Humyn Labs - Residential - Western` (vinculado también al ecosistema KGeN).
- **Otros operadores documentados del mismo ecosistema global:** Hub Data / Flambra y MIMIX AI (Brasil), Claru AI, SoftAge (*Project ROBO 2*), Amelia e IPA, además de suboperadores BPO como **EmpowerLink** y **BYP Solutions BPO** (operación en Venezuela y Colombia en modalidades Hogares y Empresas: construcción, cambio de aceite/automotriz, agrícola/fincas, supermercados/bodegas, restaurantes, salones de belleza, entre otros).

---

## 2. Flujo End-to-End de Captura y Procesamiento (Visión General)

```text
[1. Reclutamiento y Alta]
   Partner / Org (Residencial o Comercial) -> Credenciales + Verificación de Email + Código de Org (8 chars)
          │
          ▼
[2. Compuertas Técnicas Previas a Grabar (API v1)]
   Firebase Auth + AppCheck -> version-check -> native-camera-policy (Allowlist iPhone/Pixel/Galaxy S)
   -> recording-config (1-30 min, backlog 4h) -> recording-authorization + quota-status + X-Device-Location
          │
          ▼
[3. Selección de Tarea y Preparación Física]
   Catálogo dinámico UserVisibleTask (prioridad 0-99, bonusRate, limitMs, isUserRestricted, traducciones)
   + Head mount en frente a ~45° en horizontal + Permisos (Cámara, Micrófono, IMU, GPS) + Conteo de 7 s
          │
          ▼
[4. Captura Multimodal Sincronizada en Dispositivo]
   Session (sessionId) -> Chunks (logId):
     • {logId}.mp4       : Video POV 1080p@30fps H.264/HEVC horizontal + Audio AAC 48 kHz estéreo
     • {logId}.data.zip  : {logId}.metadata.json (intrínsecos/extrínsecos, IMU sincronizado, timebase,
                           diagnósticos de códec, upsideDownDetected / upsideDownAtMs)
          │
          ▼
[5. Subida Segura a Azure Blob Storage y Finalización]
   POST /storage/sas/blobs -> URLs SAS por blob ({org_key}/{user_key}/{session_id}/{log_id}/...)
   -> POST /uploads (UploadMeta) -> PUT directo a Azure -> PATCH /uploads/{id}/complete
   -> POST /organizations/{org_key}/sessions/{session_id}/finalize (expected_chunk_count)
   -> Transcodificación de preview 234x176 @ 10fps H.264 en minutepreview.blob.core.windows.net
          │
          ▼
[6. Pipeline de Calidad y Curación — Motor `catbear` + Figure `Index` (5 Etapas)]
   (a) Filtrado Automático : Puntajes QDT por chunk (Clarity, Variety, Task -> needs_work/good/great)
                             + Workers Qwen VLM de adherencia a tarea (/internal/videos/{id}/minute-task)
   (b) Revisión Humana/Fraude (`catbear` portal) : case-outcome (feedback | fraud | not_fraud),
                             video_flag_reasons (en/es/pt), Strikes 1..5 (expiran 90d), on_hold, disable
   (c) Deduplicación       : Embeddings por segmento -> descarte sobre umbral de similitud
   (d) Rebalanceo          : Score de coincidencia con tarea + cuotas dinámicas + clusters semánticos
   (e) Anotación Jerárquica: Subtítulos/fases de acción -> Entrenamiento VLA `Helix 2.5`
          │
          ▼
[7. Retroalimentación, Monitoreo BPO y Liquidación]
   App móvil (reloj / check azul / bandera naranja + Quality Screen) + Endpoints Vendor/Admin
   -> Scrapers QA BYP/EmpowerLink (Supabase) -> Liquidación de minutos aprobados / Bonos / Chargebacks
```

---

## 3. Fases 1 y 2: Onboarding, Autenticación y Compuertas de Autorización

### 3.1 Autenticación e integridad del cliente
- El cliente móvil se autentica mediante **Firebase Authentication** (`Authorization: Bearer <JWT>`) y adjunta en cada petición crítica las cabeceras **`X-Firebase-AppCheck`** (verificación criptográfica de que la llamada proviene de la app legítima en un dispositivo no adulterado), **`X-App-Version`** y, cuando aplica, **`X-Device-Location`**.
- Al abrir la app se invocan `GET /api/v1/version-check` (bloqueo de versiones obsoletas) y `POST /api/v1/app-opened` (telemetría de apertura, modelo y versión).
- El usuario se asocia a una o más organizaciones mediante código de invitación (`POST /api/v1/organizations/join`) y alterna entre ellas en **Menú → Organización** (manteniendo estrictamente separadas las sesiones Residenciales de las Comerciales).

### 3.2 Filtro de compatibilidad de dispositivo (`NativeCameraPolicy`)
Minute exige teléfonos de gama alta con calibración óptica estable, estabilización electrónica y sensores inerciales (IMU) precisos sincronizados con el *timestamp* de cámara:
- **Endpoint:** `GET /api/v1/devices/native-camera-policy`, que entrega cuatro listas gobernadas desde servidor: `iosAllowModels`, `iosDeniedModels`, `androidAllowModels` y `androidAllowModelPatterns`.
- **Lista blanca operativa vigente:**
  - **Apple iPhone:** iPhone 12 a iPhone 18 con iOS 17.4+ (excluidos iPhone 16e, 17e y 18e).
  - **Google Pixel:** Pixel 6 a Pixel 10.
  - **Samsung Galaxy:** Galaxy S21 a S26 (estándar, Plus y Ultra; variantes FE excluidas en la mayoría de partners; series Galaxy A/M/F bloqueadas).
- **Auditoría y disputa:** La app registra la verificación en `POST /api/v1/devices/compatibility-checks` y permite disputar un falso negativo vía `PATCH /api/v1/devices/compatibility-checks/{check_id}/dispute`. *(En el formulario de reclutamiento de BYP, `aitrainer/apply/device-check.ts` aplica previamente esta misma normalización de modelos para filtrar postulantes antes del alta).*

### 3.3 Configuración remota de grabación y compuertas de bloqueo
- **`GET /api/v1/devices/recording-config`:** Define parámetros dinámicos controlados por backend:
  - `minDurationMs = 60.000` (**1 minuto** mínimo técnico por sesión; varios partners recomiendan ≥2 min).
  - `maxDurationMs = 1.800.000` (**30 minutos** máximo por sesión, con auto-detención y alerta sonora).
  - `backlogCapMs = 14.400.000` (**4 horas** máximas de video acumulado sin subir en el teléfono; al alcanzarlo, la app impide grabar hasta sincronizar).
- **`GET /api/v1/recording-authorization` y `GET /api/v1/quota-status`:** Antes de habilitar el botón de grabar, el servidor verifica que el usuario pueda capturar y, en caso contrario, devuelve una de siete razones exactas de bloqueo:
  1. `manual` — Cuenta deshabilitada o puesta en pausa (`on_hold` / `disabled`) por administración o por `catbear`.
  2. `email_unverified` — Correo electrónico pendiente de verificación.
  3. `no_organization` — Usuario sin organización activa asignada.
  4. `quota_exceeded` — Se agotó la cuota horaria/presupuestaria del usuario, la tarea o la organización.
  5. `location_required` — Falta permiso o cabecera `X-Device-Location`.
  6. `geo_unknown` — No fue posible resolver la ubicación geográfica del dispositivo/IP.
  7. `geo_restricted` — País/región restringida para esa organización o detección de discrepancia geográfica/VPN.

---

## 4. Fases 3 y 4: Selección de Tarea y Captura Multimodal en el Dispositivo

### 4.1 Estructura técnica del catálogo de tareas (`UserVisibleTask`)
Cada organización expone un catálogo dinámico de tareas residenciales (~51–53 tareas agrupadas en `Kitchen, Cooking & Dishes`, `Tidying & Cleaning`, `Laundry & Clothing`, `Organization & Storage`, `Outdoor & Yard`, `Home Maintenance & Projects`, `Personal Vehicle Care`, `Pets & Animals`, `Errands`, `Social Tasks`, `Teamwork Tasks` y `Repeat after me`) o comerciales (construcción, automotriz, logística/bodega, supermercado, restaurante, peluquería, agricultura, limpieza industrial, manufactura). Cada tarea (`UserVisibleTask`) incluye:
- `id`, `name`, `description`, `categories[]`, `titleImage`, `instructions` (objeto estructurado) y `translations` (`en`, `es`, `pt`).
- `priority` (entero observado de `27` a `99`): ordena y prioriza las tareas que el modelo `Helix` necesita con mayor urgencia (ej. `99` en `Teamwork Tasks` y `Repeat after me`; `95` en `Wall Mounting`, `Grilling`, `Garden Care`, `Connect a Hose`, `Pack and Ship a Box`, `Litter Box`, `Gutter Cleaning`, `Gym Equipment`; `80` en `Shopping`; `68` en `Beverage Prep`; `65` en `Setting the Table`; `50` en tareas base; `38` en `Cooking`; `27` en `Bathroom Clean & Tidy`).
- `isBonusRate` (booleano): indica si la tarea paga tarifa bonificada (y por ende tiene escrutinio reforzado contra simulación).
- `limitMs` e `isUserRestricted`: controlan el tope máximo de milisegundos grabables por usuario en esa tarea y su restricción dinámica cuando el colaborador ya la repitió demasiado o se llenó la cuota (`disabledAt`).

### 4.2 Qué captura exactamente el teléfono al pulsar Grabar
1. **Montaje físico obligatorio:** Teléfono en soporte de cabeza (*head mount*) sobre la frente, en orientación horizontal (*landscape*), inclinado ~45° hacia abajo hacia el plano de manipulación bimanual, usando el lente gran angular / ultra gran angular (`0.5x` en configuraciones compatibles, `CameraSources`) para maximizar el campo visual de ambas manos y el entorno inmediato.
2. **Inicio de sesión:** Tras seleccionar la tarea y tocar el botón rojo, corre una cuenta regresiva de **7 segundos** y se crea localmente una sesión (`sessionId` UUID) compuesta por uno o más fragmentos (*chunks*) identificados por `logId`.
3. **Flujos de datos grabados en paralelo (Datos Sensoriales):**
   - **Archivo de video (`{logId}.mp4`):** Video en primera persona de alta definición (1080p a 30 fps) + pista de audio ambiental AAC a `48.000 Hz` estéreo (sonidos físicos de contacto mano-objeto y ambiente).
   - **Archivo *sidecar* de sensores y calibración (`{logId}.data.zip` → `{logId}.metadata.json`):** Contiene la **calibración intrínseca y extrínseca de la cámara** (distancia focal, centro óptico, distorsión del lente), el flujo sincronizado de la **unidad de medición inercial (IMU: acelerómetro y giroscopio)** alineado con la base de tiempo (*timebase*) de los fotogramas, diagnósticos del codificador de video, modelo/SO del equipo y banderas de orientación como **`upsideDownDetected`** y **`upsideDownAtMs`** (momento exacto si el teléfono se colocó invertido).
   - *Por qué importa el `.data.zip`:* Permite a Figure AI reconstruir en 3D la trayectoria exacta de la cabeza (6-DoF VIO/SLAM), distinguir un *head mount* real de un trípode o soporte de pecho, detectar sacudidas excesivas y proyectar los movimientos de las manos humanas al espacio cinemático del robot humanoide.

---

## 5. Fase 5: Almacenamiento en Azure Blob Storage, Registro de Subida y Previews

Al detener la grabación (manualmente o por auto-corte a los 30 minutos), el cliente ejecuta una secuencia transaccional de cuatro pasos:

1. **Solicitud de URLs firmadas por archivo (`POST /api/v1/storage/sas/blobs`):** Envía `BlobUploadRequest` con la lista de archivos de la sesión (`{logId}.mp4` y `{logId}.data.zip`). El servidor genera URLs SAS de Azure Blob Storage con seguridad estricta a nivel de ruta exacta, reescribiendo los nombres planos al esquema jerárquico permanente:
   `{org_resource_key}/{user.resource_key}/{session_id}/{log_id}/{log_id}.mp4` (y `{log_id}.data.zip`).
2. **Creación y carga del *upload* (`POST /api/v1/uploads` → `PUT` a Azure → `PATCH /api/v1/uploads/{upload_id}/complete`):** El cliente registra `UploadMeta` (duración en ms, tamaño en bytes, `taskId`, `sessionId`, `logId`, dispositivo, entorno, `recordedAt`, banderas de orientación) y sube los binarios directamente a Azure Blob Storage. Si la subida falla de forma irrecuperable, reporta `PATCH /api/v1/uploads/{upload_id}/fail`.
3. **Finalización de la sesión (`POST /api/v1/organizations/{org_key}/sessions/{session_id}/finalize`):** Una vez completados todos los *chunks* esperados (`expected_chunk_count`), marca la sesión como completa y **elegible para ingresar a `catbear`**.
4. **Generación de vistas previas (*previews*):** El backend transcodifica con FFmpeg (`Lavf62.12.103` / `libx264`) una copia ligera de inspección de **`234 × 176` píxeles a `10,0 fps`**, `yuv420p`, ~505–600 kbps con audio AAC 48 kHz estéreo, alojada en **`minutepreview.blob.core.windows.net`** y servida mediante URLs firmadas de corta duración (~1 hora) tanto a la app móvil del usuario (`SessionFilesResponse`) como al panel web de administración (`AdminSessionFilesResponse`).

---

## 6. Fases 6 a 8: Motor de Calidad `catbear`, Qwen VLM y las 5 Etapas de `Index`

Una vez finalizada la sesión, Minute enlaza cada *upload* con su sistema interno de revisión y curación **`catbear`** (`POST /api/v1/internal/uploads/catbear-video-link` → `catbearVideoId`) y ejecuta el pipeline de cinco etapas de Figure `Index`:

### Etapa 1 — Filtrado Automatizado (Técnico, Visual y Semántico)
- **Checklist de evaluación y puntajes QDT:** `POST /api/v1/uploads/{upload_id}/evaluate` y el cálculo de calidad por *chunk* (`ChunkQuality`) evalúan iluminación/exposición, nitidez/desenfoque, oclusión de lente, estabilidad, visibilidad de manos en cuadro, variedad y correspondencia semántica. Los puntajes crudos por *chunk* se ponderan por duración (`SessionQuality`) y se clasifican en tres bandas (`needs_work`, `good`, `great`) sobre tres ejes visibles para el usuario en `GET /api/v1/organizations/{org_key}/quality-screen` y `quality-summary`:
  - **`clarity`:** *"film well-lit video with hands-in-frame"* (video bien iluminado con manos en cuadro).
  - **`variety`:** diversidad de tareas, espacios y objetos entre grabaciones.
  - **`task`:** *"do the selected task"* (realizar la tarea seleccionada).
- **Workers de adherencia a tarea con Qwen VLM:** El endpoint interno `GET /api/v1/internal/videos/{video_id}/minute-task` entrega el `minuteTaskId`, `name`, `description` e `instructions` de la tarea declarada a **workers automatizados basados en el modelo visión-lenguaje Qwen**, que inspeccionan los segmentos del video y verifican si la actividad real, las herramientas y el entorno coinciden con la tarea seleccionada.

### Etapa 2 — Revisión Humana y Antifraude (`catbear` External-Review Portal)
- Los videos marcados por los filtros automáticos, las tareas de alta prioridad/bono y los muestreos aleatorios a nivel de usuario pasan a analistas humanos en el portal de revisión de `catbear`, que consulta en lote las tareas declaradas mediante `POST /api/v1/internal/videos/minute-tasks/batch`.
- Minute **no decide baneos por sí mismo**: delega toda la autoridad en `catbear`, que sincroniza el catálogo maestro de causales y sus traducciones (`en`/`es`/`pt`) vía `PUT /api/v1/internal/video-flag-reasons` (causales observadas en producción: *No sigue la tarea elegida / seleccionada*, *Tarea hecha de forma no genuina*, *Cámara mal puesta*, *Imagen oscura, quemada o tapada*, *Zombie hands*, más infracciones de privacidad/consentimiento).
- Al resolver un caso, `catbear` escribe el resultado atómico en Minute mediante `POST /api/v1/internal/users/case-outcome` (o los endpoints idempotentes `review-feedback`, `fraud-review`, `hold` y `disable`), con tres veredictos posibles:
  1. **`verdict: "feedback"`:** Marca los videos infractores (`flaggedVideos: [{videoId, reasonKey}]` → bandera naranja, no pagados) y registra un **strike** (`strike` sobre `strikeLimit = 5`) con vencimiento automático a los **90 días** (`strikeExpiresAt`). Si el usuario alcanza el límite de strikes, `disabled = true` con `OrgUserDisabledReason.source = "feedback"`.
  2. **`verdict: "fraud"`:** Fraude confirmado (grabar pantallas, fingir entorno comercial en casa, multicuentas en un mismo dispositivo, VPN/manipulación o simulación deliberada grave); deshabilita globalmente la cuenta de inmediato (`source = "fraud"`), sin esperar 5 strikes.
  3. **`verdict: "not_fraud"`:** Absuelve el caso, elimina marcas previas y reactiva la cuenta (salvo que exista otra causa reportada en `stillDisabledBecause`).
- Durante investigaciones abiertas, `POST /api/v1/internal/users/hold` coloca la cuenta en `userState: "on_hold"`. Si un revisor experto re-audita un caso ya cerrado, `POST /api/v1/internal/users/case-flags` actualiza la lista de videos marcados sin alterar la fecha `decidedAt` que gobierna el orden y expiración de los strikes.

### Etapas 3, 4 y 5 — Deduplicación, Rebalanceo y Anotación para `Helix`
- **Etapa 3 (Deduplicación):** Cada segmento aprobado se transforma en un vector (*embedding*) multimodal y se descarta si supera el umbral de similitud con segmentos ya aceptados (evitando sobre-entrenar el robot con la misma cocina o gesto repetido miles de veces).
- **Etapa 4 (Rebalanceo):** El sistema ajusta dinámicamente `priority`, `isBonusRate`, `limitMs`, `isUserRestricted` y `disabledAt` en el catálogo de Minute según las cuotas faltantes por tarea y *clusters* semánticos de objetos/entornos.
- **Etapa 5 (Anotación jerárquica):** Se generan descripciones jerárquicas por episodio, fase y acción mano-objeto (incluyendo cambios de estado antes → después), listas para el entrenamiento de políticas VLA en `Helix 2.5`.

---

## 7. Fase 9: Monitoreo de Organizaciones y Arquitectura QA de BYP Solutions

1. **Superficies de consulta en Minute API:**
   - *Colaborador (app móvil):* `SessionFilesResponse` (archivos, vistas previas, `OwnerSessionFlagInfo` con título/descripción traducidos del rechazo) y `QualityScreen` (`clarity`, `variety`, `task`, `overall`).
   - *Administrador de organización / Vendor:* `AdminSessionFilesResponse`, `OrgUserFeedbackInfo` (historial de strikes, `strikeLimit`, `strikeExpiresAt`, `decidedAt`), `OrgUserDisabledReason`, `GET /api/v1/organizations/{org_key}/users/{user_key}/quality-scores` y los endpoints `VendorUserStatsRow` / `VendorSessionSummary` (duración acumulada, conteo de subidas y sesiones por `user_resource_key` e `invite_code`).
2. **Pipeline de observabilidad interna de BYP Solutions / EmpowerLink (en este repositorio):**
   - `scripts/firebaseai/minute-scraper.cjs` y `scripts/firebaseai/qa/lib/collector.cjs` consultan periódicamente sesiones, estados de aprobación/flags, puntajes de calidad y URLs firmadas de vista previa, persistiendo el historial normalizado en Supabase (`minute_qa_runs`, `minute_qa_accounts`, `minute_qa_sessions`, `minute_qa_videos`).
   - `scripts/empowerlink/` sincroniza el panel de calidad de EmpowerLink hacia `empowerlink_calidad` y `empowerlink_calidad_cuentas`, capturando el número de strikes (`avisos_numero / avisos_limite`), fecha de expiración (`aviso_expira`), tendencia (`Empeorando / Va mejorando`), avisos operativos y el arreglo `feedback_detalles` con las causales exactas emitidas por `catbear`.
   - `aitrainer/manual/` provee el manual web interactivo para entrenadores de **Hogares** (rutinas por bloques diurnos, agrupación por escenario, escalera de reemplazos de tareas y checklists) y **Empresas** (protocolos por sector bajo marcos **PMI** —Inicio, Planificación, Ejecución, Monitoreo, Cierre— e **ISO 45001** —control de fatiga cervical con pausas de 5 min cada 30 min, control térmico del teléfono, EPP obligatorio, veto de seguridad del trabajador y meta `Pending = 0` / `Synced ✓` al cierre del turno).

---

## 8. Fase 10: Marco Legal, Monetización, Antifraude y Privacidad

### 8.1 Términos contractuales y esquema económico (`useminute.app/terms` — 2 oct 2026)
- **Figuras contractuales:** *Individual Contributors* (personas mayores de 18 años que graban por cuenta propia) y *Business Contributors* (empresas/partners que operan con *Authorized Third Parties* bajo su responsabilidad de consentimiento y cumplimiento).
- **Cesión de derechos (IP):** El colaborador cede de forma total, perpetua, irrevocable y mundial a Figure AI Inc. todos los derechos de propiedad intelectual y explotación comercial para entrenar, evaluar y comercializar modelos de IA y sistemas robóticos sobre las grabaciones enviadas.
- **Componentes de compensación:** Pago calculado sobre **minutos de video aceptados** (nunca sobre minutos meramente subidos), estructurado en *Base Rate* (tarifa base por minuto/hora según país, partner y modalidad Residencial vs. Comercial), *Task Tiers / Bonus Rate* (tarifas diferenciadas para tareas prioritarias o especializadas) y eventuales *Acceptance Bonuses*. En partners B2C/B2B, los pagos se liquidan tras superar la ventana de revisión (24–72 h) a través de la billetera o nómina del partner (ej. Pix en Brasil, pagos locales/split B2B-colaborador en LATAM).
- **Rechazos, *Chargebacks* y retención de registros:** Las sesiones que incumplen la *Submission Spec* reciben un aviso automatizado o manual de rechazo (cuyos registros Figure conserva por al menos **4 años**), no generan pago y, si se descubre fraude posterior sobre sesiones ya liquidadas, aplican retenciones de saldo y contracargos (*chargebacks*).
- **Sistema antifraude Tier 1 / Tier 2 y apelaciones:** Los Términos tipifican *Fraud Signals* (contenido sintético o de pantalla, suplantación de identidad/dispositivo, manipulación de sensores o ubicación, colusión, repetición/simulación deliberada e incumplimientos graves de privacidad) con disparadores **Tier 1** (suspensión/baneo inmediato y pérdida de saldos fraudulentos) y **Tier 2** (retención preventiva `on_hold` y auditoría de cuenta), otorgando un plazo de **30 días** para presentar una apelación de fraude (*Fraud Appeal*) desde la app.

### 8.2 Política de Recolección de Datos (Sección 19) y Privacidad (`useminute.app/privacy` — 4 oct 2026)
- **Datos recolectados:** Datos de cuenta e identidad, identificadores y diagnósticos de dispositivo, ubicación aproximada/IP (control geográfico y antifraude), datos de pago/partner y **Datos Sensoriales** (video POV, audio ambiental, telemetría IMU, metadatos ópticos e imágenes del entorno físico).
- **Reglas obligatorias de la Sección 19 (*Data Collection Policy*):** (1) Prohibición absoluta de grabaciones encubiertas; (2) consentimiento informado previo de cualquier adulto presente y respeto inmediato al derecho de exclusión (*opt-out*: detener la grabación si alguien no desea aparecer); (3) prohibición estricta de capturar menores de edad, baños privados/vestidores (salvo limpieza residencial autorizada en solitario sin exposición personal), situaciones íntimas o de semidesnudez, llamadas telefónicas, conversaciones confidenciales, pantallas de dispositivos, tarjetas financieras, documentos de identidad, historias clínicas, placas vehiculares, direcciones postales y secretos comerciales; (4) cumplimiento de normas de seguridad vial y laboral.
- **Derechos de protección de datos:** Incluye anexos específicos para **GDPR** (EEE/Reino Unido), **LGPD** (Brasil) y leyes estatales de EE. UU. (CCPA/CPRA), con canales formales de acceso, eliminación de datos de cuenta y ejercicio de derechos ante Figure AI Inc.

---

## 9. Hallazgos Empíricos Clave y Recomendaciones para la Operación BYP

1. **La brecha de calidad hoy es semántica, no de conectividad ni de cámara:** En los 1.296 videos auditados en Supabase, la tasa de rechazo varía del `0,0%–0,2%` (Humyn Labs / Awign) al `4,4%` (Datoric Comercial), `8,1%` (Datoric Residencial) y **`19,3%` en `Perle - Residential LATAM`**, y el **63,9%** de las marcas oficiales de `catbear` corresponden a `No sigue la tarea elegida`, seguido por `Tarea hecha de forma no genuina` (`19,4%`) y `Cámara mal puesta` (`11,1%`).
2. **Alinear la capacitación con los workers Qwen VLM:** Todo entrenador debe internalizar que una IA analiza **cada tramo** del video contra la descripción exacta de la tarea. Mezclar 1 minuto de estufa o fregadero en un clip de `Beverage Prep`, doblar ropa bajo `Picking Up & Putting Away Items`, limpiar muebles bajo `Setting the Table` o fingir un montaje sin herramientas en `Wall Mounting` genera rechazo directo y strikes acumulativos (`1/5`, 90 días).
3. **Instaurar pre-auditoría interna en las 6 tareas de mayor riesgo:** Exigir revisión supervisada del primer video de cada colaborador en `Hair Salon Work` (34,5% rechazo), `Wall Mounting & Window Treatments` (33,3%), `Teach me first, then repeat (2+)` (28,6%), `Dishwasher Loading & Unloading` (25,0%), `Plant Care` (24,0%) y `Setting the Table and Serve food` (22,7%), así como en toda primera sesión nocturna (prohibir grabaciones residenciales después de las 18:00 sin iluminación artificial verificada en todas las áreas).
4. **Blindaje de cuentas contra baneos automáticos:** Mantener disciplina estricta de **1 dispositivo compatible = 1 cuenta única**, cero VPN, separación rigurosa de organizaciones Residencial y Comercial, sincronización diaria antes de alcanzar las 4 horas de *backlog* offline y monitoreo diario de `minute_qa_videos` y `empowerlink_calidad` para intervenir cualquier cuenta al **primer o segundo strike** (nunca esperar al 4.º de 5).
