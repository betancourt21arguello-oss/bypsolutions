# Minute Activity Sync

Sincroniza diario el catálogo de actividades de Minute Data a Supabase
`public.activity_list`, leyendo desde un teléfono Android conectado por USB.

## Estado: funcionando end-to-end

| Componente | Estado |
|---|---|
| Tabla `activity_list` + `activity_list_runs` | creada, 47 actividades |
| `sync-activities-adb.mjs` | verificado en 4 runs reales |
| Tarea `Minute Activity Sync` | registrada, 05:30 diario |
| Dispositivo | Samsung SM-A346M (`RFCW602B5VB`) |

**No requiere Mobile Next.** El scraper usa `adb` directo, así que no consume
minutos de ningún plan. El script anterior `sync-activities.mjs` (Mobile Next
Cloud) queda como alternativa y está inactivo por falta de créditos.

## Requisitos

- Teléfono con depuración USB activada y autorizado (`adb devices` → `device`)
- Minute instalada **y con sesión iniciada** — el scraper no hace login
- Desbloqueado y con la app en primer plano al inicio del run

```powershell
adb devices                  # debe decir "device", no "unauthorized"
adb shell monkey -p com.bakerdata.minute -c android.intent.category.LAUNCHER 1
```

Si aparece `unauthorized`, acepta el diálogo RSA en el teléfono. Para que la
tarea programada funcione sola, activa también *Desbloqueo con ADB* o deja el
teléfono sin bloqueo de pantalla para el usuario que ejecuta la tarea.

## Operación

```powershell
node scripts\sync-activities-adb.mjs --dry-run   # scrape, print, no escribe
node scripts\sync-activities-adb.mjs             # sync real
Get-ScheduledTaskInfo -TaskName 'Minute Activity Sync'
```

## Cómo funciona

1. Lanza Minute vía `monkey`, hace scroll al inicio de la lista
2. En cada scroll: `uiautomator dump` → parsea el árbol de accesibilidad
3. Ancla cada tarjeta por su **chip de categoría** (vocabulario fijo), tomando
   título y descripción de los dos nodos previos
4. Deduplica por `(título, categoría)`, detiene al detectar 3 scrolls sin novedades
5. Upsert a `activity_list`, marca `is_active=false` lo no visto hoy
6. Registra el run en `activity_list_runs`

Duración típica: ~5.5 minutos (47 actividades, ~16 scrolls).

## Por qué el anclaje por categoría

El parser original confiaba en adyacencia título→descripción→chip. Cuando una
tarjeta se renderizaba parcialmente o el scroll cortaba a mitad, todos los
campos siguientes se desplazaban una posición y un nombre de categoría
terminaba como título (76 filas, 20 corruptas). Anclar en el chip de categoría
—que es un vocabulario cerrado y estable— eliminó los falsos positivos: 47 filas,
todas con categoría correcta.

## Limitación conocida

El parser asume el layout actual: título → descripción → chip de categoría, con
el chip dentro del conjunto `CATEGORIES`. Si Minute reorganiza la tarjeta o
agrega una categoría nueva, esa categoría se ignora silenciosamente. Después de
cada sync conviene revisar:

```sql
select count(*) from activity_list where is_active and last_seen_at = current_date;
```

Si el número cae respecto al run anterior, el layout cambió.

## Credenciales

`scripts/.env` tiene la `service_role` de Supabase en texto plano y está en
`.gitignore`. El login de Minute **no** está en el `.env` porque el scraper no
lo usa: asume sesión ya iniciada en el teléfono.