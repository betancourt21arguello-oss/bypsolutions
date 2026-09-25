# Instrucciones de despliegue — EmpowerLink: disparo desde Supabase hacia GitHub Actions

Guía paso a paso para dejar funcionando el **disparo inmediato** de creación de cuentas.

> **Estado actual:** el código ya está escrito y validado en el repositorio. **Nada de esto se ha aplicado todavía** a tu proyecto de Supabase ni a GitHub. Esta lista es exactamente lo que falta.

---

## 1. Resumen: qué hace el sistema

Hoy el worker solo corre por cron. GitHub **no garantiza** que un cron de 5 minutos se dispare: puede retrasarse 5–15 minutos o coalescer ejecuciones si la cola está saturada. Con este cambio, la cuenta se crea en **10–30 segundos** desde que entra la solicitud.

```
1. Una persona envía el formulario
        ↓
2. submit_application() inserta en public.recruits con status='pending'
        ↓
3. TRIGGER trg_dispatch_empowerlink_ins (AFTER INSERT)
        ↓
4. pg_net.http_post() llama a la Edge Function
        ↓
5. Edge Function empowerlink-dispatch
      lee el token de GitHub desde Supabase Vault
        ↓
6. POST api.github.com/repos/.../dispatches
        ↓
7. GitHub Actions corre "EmpowerLink account creation"
      con EMPOWERLINK_BATCH_SIZE=1  ← procesa solo esa fila
        ↓
8. El worker crea la cuenta y la marca 'created'
```

### Las cuatro capas de disparo

| # | Disparador | Latencia | Cubre |
|---|---|---|---|
| 1 | `repository_dispatch` (Supabase) | **10–30 s** | Camino normal, el que quieres |
| 2 | Cron `*/5 * * * *` (GitHub) | 0–15 min | Si falla pg_net, Vault o el token |
| 3 | Cron `17 * * * *` (GitHub) | ~1 h | Si GitHub deja de agendar del todo |
| 4 | `pg_cron` cada 10 min (Supabase) | ≤10 min | **Si GitHub entero falla** |

Las capas 2–4 ya funcionan **hoy**, sin hacer nada de este documento. Solo la capa 1 necesita configuración.

---

## 2. Archivos involucrados

| Archivo | Rol |
|---|---|
| `.github/workflows/empowerlink-registration.yml` | Workflow. Ya acepta `repository_dispatch` y lee `EMPOWERLINK_BATCH_SIZE` |
| `supabase/migrations/20240101000045_empowerlink_dispatch_trigger.sql` | Índice, función del trigger, triggers, respaldo `pg_cron` |
| `supabase/functions/empowerlink-dispatch/index.ts` | Edge Function que llama a GitHub |
| `supabase/functions/empowerlink-dispatch/deno.json` | Mapa de imports |
| `supabase/config.toml` | Registra la Edge Function |
| `workers/empowerlink-registration/index.mjs` | Worker. `BATCH_SIZE` ahora es configurable |

---

## 3. Prerrequisitos

- [ ] Node.js 20+ instalado (recomendado 22)
- [ ] [Supabase CLI](https://supabase.com/docs/guides/cli) instalado: `npm i -g supabase`
- [ ] Estar autenticado en Supabase: `supabase login`
- [ ] Acceso de administrador al repositorio de GitHub
- [ ] La **service role key** del proyecto Supabase a la mano
- [ ] Docker corriendo (solo si quieres probar en local antes de aplicar)

Verifica que el proyecto ya está enlazado:

```powershell
cd 'd:\crm byp solutions'
Get-Content supabase\.temp\project-ref
```

Debe imprimir: `gqairkxdsezjodrlvsue`

Si no está enlazado:

```powershell
supabase link --project-ref gqairkxdsezjodrlvsue
```

---

## 4. Crear el token de GitHub

El endpoint `/dispatches` **exige un token con permiso `Actions: write`**. Es el paso que más atención merece.

### Opción A — GitHub App (recomendada)

Es revocable y expira sola. Un PAT personal vive hasta que tú lo borres y da acceso a todo lo que el usuario puede hacer.

1. Ve a tu organización → **Settings** → **Developer settings** → **GitHub Apps** → **New GitHub App**
2. **App name:** `empowerlink-dispatch`
3. **Webhook:** déjalo desactivado, no se usa
4. **Repository permissions** → marca **`Actions: Read & write`**
5. **Install on:** selecciona solo `betancourt21arguello-oss/bypsolutions`
6. **Generate a private key** → descarga el `.pem`
7. En la página de la App, anota el **App ID** (aparece arriba del todo)

Luego genera el token de instalación desde la UI: en la página de la App, sección **Installations**, usa el flujo *Generate an installation access token* o la API:

```powershell
$appId = "123456"
gh api -X POST "https://api.github.com/app/installations/$appId/access_tokens" `
  -H "Accept: application/vnd.github+json" --jq '.token'
```

### Opción B — Personal Access Token (más simple)

1. GitHub → **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained tokens**
2. **Token name:** `empowerlink-dispatch`
3. **Expiration:** 90 días (ponle recordatorio en el calendario)
4. **Repository access:** *Only select repositories* → marca `bypsolutions`
5. **Permissions → Repository permissions → Actions:** `Read and write`
6. **Generate token** y cópialo — solo se muestra una vez

> ⚠️ Si eliges PAT, usa un **fine-grained** limitado a un repo. Nunca un token clásico (`ghp_`) con alcance amplio.

> 🔒 **No pegues el token en este archivo, ni en un commit, ni en un `.env` que se suba.** Va directo a Supabase Vault (siguiente paso).

---

## 5. Guardar los secretos en Supabase Vault

Abre el **SQL Editor** en el Dashboard de Supabase y ejecuta. Reemplaza los valores:

```sql
-- La service role key va en Vault porque el gateway de Supabase exige el
-- encabezado Authorization aunque la función tenga verify_jwt=false.
-- Dashboard > Settings > API Keys > service_role
select vault.create_secret('PEGA_AQUI_TU_SERVICE_ROLE_KEY', 'supabase_service_role_key');

-- El token de GitHub con permiso Actions: write.
select vault.create_secret('PEGA_AQUI_TU_TOKEN_DE_GITHUB', 'github_actions_token');
```

### Secreto opcional pero recomendado

Un string aleatorio largo. Si lo creas, la Edge Function rechazará cualquier llamada que no lo traiga, aunque alguien descubra la URL de la función:

```sql
select vault.create_secret(
  'AQUI_UN_STRING_LARGO_Y_ALEATORIO_POR_EXEMPLO_9f3a7c1e8b2d4056',
  'empowerlink_dispatch_secret'
);
```

Genera uno de forma segura:

```powershell
$bytes = New-Object byte[] 32
[System.Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
[Convert]::ToBase64String($bytes)
```

### Verificar que quedaron guardados

```sql
-- Debe devolver 2 o 3 filas. NO muestres decrypted_secret.
select name, created_at
from vault.secrets
where name in (
  'supabase_service_role_key',
  'github_actions_token',
  'empowerlink_dispatch_secret'
);
```

---

## 6. Configurar los secretos de la Edge Function

Son **distintos** de los de Vault. La función corre en Deno y lee con `Deno.env.get()`.

**Dashboard → Edge Functions → `empowerlink-dispatch` → Secrets → Add new secret**

| Nombre | Valor |
|---|---|
| `SUPABASE_URL` | `https://gqairkxdsezjodrlvsue.supabase.co` |
| `SUPABASE_SERVICE_ROLE_KEY` | La misma service role key del paso 5 |
| `GITHUB_REPO` | `betancourt21arguello-oss/bypsolutions` |
| `GITHUB_WORKFLOW_FILE` | `empowerlink-registration.yml` |
| `EMPOWERLINK_DISPATCH_SECRET` | El string del paso 5, **o déjalo vacío** si no creaste `empowerlink_dispatch_secret` |

> `SUPABASE_URL` y `SUPABASE_SERVICE_ROLE_KEY` ya los inyecta Supabase automáticamente en las funciones. Si los agregas a mano con el mismo valor, no hay conflicto.

> Si omites `EMPOWERLINK_DISPATCH_SECRET`, la función no valida el encabezado — funciona igual, solo queda menos protegida.

---

## 7. Aplicar la migración

```powershell
cd 'd:\crm byp solutions'
supabase db push
```

Debería listar la migración nueva:

```
Applying migration 20240101000045_empowerlink_dispatch_trigger.sql
```

### ⚠️ Si dice "remote migration versions not found"

Significa que la base tiene migraciones registradas que no están en tu máquina. **No uses `supabase db push --include-all` a ciegas** sobre producción. Primero sincroniza el historial:

```sql
-- SQL Editor: revisa qué versiones tiene registradas la base
select version from supabase_migrations.schema_migrations order by version;
```

Compara con tus archivos en `supabase/migrations/` y registra solo las que falten:

```sql
insert into supabase_migrations.schema_migrations (version, name)
values ('20240101000045', 'empowerlink_dispatch_trigger');
```

Luego repite `supabase db push`.

---

## 8. Desplegar la Edge Function

```powershell
supabase functions deploy empowerlink-dispatch
```

Si pide `--no-verify-jwt`, **no lo agregues**: `verify_jwt = false` ya está en `supabase/config.toml` y es correcto (pg_net no manda JWT).

---

## 9. Verificar que quedó bien

### 9.1 Objetos creados en la base

```sql
-- (a) Índices: deben existir los 3
select indexname from pg_indexes
where tablename = 'recruits' and indexname like 'idx_recruits_empowerlink%';

-- (b) Triggers: deben existir los 2 nuevos además de los que ya había
select tgname from pg_trigger
where tgrelid = 'public.recruits'::regclass and not tgisinternal;

-- (c) Extensiones
select extname from pg_extension where extname in ('pg_net', 'pg_cron', 'vault');

-- (d) Job de pg_cron
select jobname, schedule, active from cron.job
where jobname = 'empowerlink-fallback-dispatch';

-- (e) Secretos en Vault (solo nombres)
select name from vault.secrets
where name like '%empowerlink%' or name = 'supabase_service_role_key';
```

### 9.2 La Edge Function responde

```powershell
# Responde 500 missing_token si Vault está vacío, o 401 si mandas un
# secreto incorrecto. CUALQUIERA de esas respuestas prueba que vive.
Invoke-RestMethod -Uri `
  'https://gqairkxdsezjodrlvsue.supabase.co/functions/v1/empowerlink-dispatch' `
  -Method Post -Body '{}' `
  -Headers @{ 'Content-Type' = 'application/json' }
```

### 9.3 Prueba de extremo a extremo ⭐

Primero valida el workflow solo, sin tocar la base: GitHub → Actions → *EmpowerLink account creation* → **Run workflow**. Debe salir verde.

Ahora la prueba completa con una fila real:

```sql
-- Inserta una solicitud pendiente
insert into public.recruits (
  full_name, phone_model, empowerlink_registration_status, empowerlink_registration_org
) values (
  'PRUEBA DISPARO', 'iphone', 'pending', 'EQUIPO-DANIELA'
) returning id;
```

En **menos de 1 minuto**, revisa GitHub → Actions: debe aparecer una corrida con el evento `repository_dispatch`.

Si la fila se procesó, quedó así:

```sql
select id, empowerlink_registration_status, empowerlink_registration_error
from public.recruits
where full_name = 'PRUEBA DISPARO';
```

Limpia la prueba:

```sql
delete from public.recruits where full_name = 'PRUEBA DISPARO';
```

### 9.4 Confirmar que el respaldo quedó agendado

```sql
select jobname, schedule, active from cron.job
where jobname = 'empowerlink-fallback-dispatch';
```

Si `active` es `false` actívalo:

```sql
select cron.alter_job('empowerlink-fallback-dispatch', active => true);
```

---

## 10. Diagnóstico

| Síntoma | Causa probable | Solución |
|---|---|---|
| `500 missing_token` | No existe `github_actions_token` en Vault | Repetir paso 5 |
| `401 unauthorized` | Se configuró `EMPOWERLINK_DISPATCH_SECRET` pero el trigger no manda el header, o no coinciden | Verificar que ambos usen `empowerlink_dispatch_secret` |
| `502 github_error 401` | El token de GitHub venció o no tiene `Actions: write` | Regenerar token (paso 4) |
| `502 github_error 404` | Repo o nombre de archivo incorrectos | Revisar `GITHUB_REPO` y `GITHUB_WORKFLOW_FILE` |
| `Warning: project_url no esta definido` | `app.settings.project_url` no existe en tu proyecto | Ver la nota de abajo |
| Nunca se dispara nada | El trigger no está instalado | Repetir 9.1(b) |
| Solo entra 1 fila por corrida | Normal en `repository_dispatch` (`BATCH_SIZE=1`) | Sin cambios |
| El cron tampoco corre | GitHub desactivó los scheduled por 60 días de inactividad | Ver sección 11 |

### Ver los logs de la Edge Function

```powershell
supabase functions logs empowerlink-dispatch --tail
```

### Ver los últimos disparos desde pg_net

```sql
select id, status_code, created
from net._http_response
order by created desc
limit 10;
```

### Si `app.settings.project_url` no existe

En Supabase normalmente sí está. Si tu proyecto no lo tiene, reemplaza en la migración:

```sql
-- ANTES
v_url := current_setting('app.settings.project_url', true);

-- DESPUÉS (valor literal)
v_url := 'https://gqairkxdsezjodrlvsue.supabase.co';
```

Aplica lo mismo en `empowerlink_fallback_dispatch()`.

---

## 11. ⚠️ Revisar si GitHub desactivó los cron

**Esto es independiente de todo lo anterior y sigue sin verificar.**

GitHub desactiva automáticamente los workflows programados tras **60 días sin actividad** en el repositorio. Desde que se reactiva, el banner aparece en la pestaña Actions.

**Revísalo tú** (no puedo verlo sin acceso a la API):

1. GitHub → tu repositorio → pestaña **Actions**
2. Busca el banner *"Scheduled workflows are disabled"* o *"This scheduled workflow is disabled"*
3. Si aparece, haz clic en **Enable workflow**

Si el cron está activo y aun así no corre, recuerda que GitHub no garantiza los `*/5`: puede ejecutarse con 5–15 min de retraso.

---

## 12. Verificar que no se rompió nada

```powershell
# 1. Worker sintácticamente válido
cd 'd:\crm byp solutions\workers\empowerlink-registration'
node --check index.mjs

# 2. Migraciones parsean
cd 'd:\crm byp solutions'
python -c "import pglast; [print('OK', f.split('/')[-1]) for f in ['supabase/migrations/20240101000044_empowerlink_registration_queue.sql','supabase/migrations/20240101000045_empowerlink_dispatch_trigger.sql'] if pglast.parse_sql(open(f,encoding='utf-8').read())]"

# 3. Workflow YAML válido
python -c "import yaml; d=yaml.safe_load(open('.github/workflows/empowerlink-registration.yml',encoding='utf-8')); print('YAML OK')"
```

Confirma también que el cron sigue verde: GitHub → Actions → el workflow debe mostrar una corrida cada 5 minutos.

---

## 13. Checklist final

- [ ] `supabase login` hecho
- [ ] Token de GitHub con `Actions: write` creado (App o PAT fine-grained)
- [ ] `supabase_service_role_key` en Vault
- [ ] `github_actions_token` en Vault
- [ ] `empowerlink_dispatch_secret` en Vault (opcional)
- [ ] Los 5 secretos cargados en la Edge Function
- [ ] `supabase db push` aplicado sin errores
- [ ] `supabase functions deploy empowerlink-dispatch` exitoso
- [ ] Verificaciones de la sección 9.1 todas OK
- [ ] La Edge Function responde (no 500/502 inesperados)
- [ ] Prueba de extremo a extremo: la fila se procesó en <1 min
- [ ] `cron.job` con `empowerlink-fallback-dispatch` activo
- [ ] Banner de cron deshabilitado revisado en GitHub (sección 11)
- [ ] Sin regresiones (sección 12)

---

## 14. Reversión

Si algo sale mal y hay que deshacerlo:

```sql
-- Quitar los triggers (la base vuelve a comportarse como antes)
drop trigger if exists trg_dispatch_empowerlink_ins on public.recruits;
drop trigger if exists trg_dispatch_empowerlink_upd on public.recruits;

-- Quitar el respaldo de pg_cron
select cron.unschedule('empowerlink-fallback-dispatch');

-- Limpiar Vault
select vault.delete_secret('github_actions_token');
select vault.delete_secret('empowerlink_dispatch_secret');
```

```powershell
# Eliminar la función
supabase functions delete empowerlink-dispatch
```

**El sistema nunca queda sin procesar solicitudes:** aunque borres todo lo de la capa 1, el cron de 5 minutos (capa 2) sigue activo. Esa es justamente su función.

---

## 15. Seguridad — resumen

- El token de GitHub **nunca** se escribe en logs, respuestas ni commits
- El workflow **no recibe el `row_id` como input**: lee los pendientes desde la base. Un token filtrado solo permitiría *provocar* ejecuciones, nunca inyectar parámetros en el worker
- `vault.decrypted_secrets` solo es legible por `service_role`; las funciones del trigger son `SECURITY DEFINER` con permisos revocados a `PUBLIC`
- `claimPending()` reserva filas de forma atómica (`WHERE status = 'pending'`), así que dos corridas simultáneas nunca crean cuentas duplicadas
- El trigger de UPDATE **excluye** `OLD = 'processing'` para no realimentar el ciclo de reintentos y quemar minutos de Actions

### Rotar el token

El token expira. Cuando pase:

1. Genera uno nuevo (paso 4)
2. `select vault.update_secret('PEGA_EL_NUEVO', 'github_actions_token');`
3. Si usabas App, actualiza también el secreto de la Edge Function

Si dejas caducar, la función da `502` y el cron sigue funcionando. **No se pierden solicitudes.**




