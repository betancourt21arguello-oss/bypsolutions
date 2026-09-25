# EmpowerLink registration worker

Este worker es independiente de `sincronizador/` y solo procesa filas `public.recruits` con `empowerlink_registration_status = 'pending'`.

## Variables requeridas

- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`
- `EMPOWERLINK_DEFAULT_PASSWORD`

Las variables se configuran como secretos del workflow. El worker no registra la contraseña, el correo completo ni otros datos personales en sus logs.

## Ejecución local

```powershell
$env:SUPABASE_URL = "https://PROJECT.supabase.co"
$env:SUPABASE_SERVICE_ROLE_KEY = "SERVER_ONLY_KEY"
$env:EMPOWERLINK_DEFAULT_PASSWORD = "SECRET_VALUE"
npm ci
node index.mjs
```

La automatización requiere autorización explícita de EmpowerLink para crear cuentas. El proceso completa solamente la creación de la cuenta y no continúa a capacitación, examen o firma.

## Cuándo se ejecuta

Hay tres caminos que despiertan el workflow, en orden de latencia:

| Disparador | Latencia tipica | Cuando aplica |
|---|---|---|
| `repository_dispatch` (Supabase) | ~10-30 s | Una solicitud entra en `pending` |
| Cron `*/5 * * * *` | 0-15 min (GitHub no lo garantiza) | Red de seguridad periodica |
| Cron `17 * * * *` | ~1 h | Red de seguridad si GitHub deja de agendar |
| `pg_cron` cada 10 min (en la base) | <=10 min | Respaldo si falla el camino de GitHub |

`EMPOWERLINK_BATCH_SIZE` acota cuantas filas se reclaman por corrida: el dispatch usa `1` para atender rapido la fila que acaba de entrar, el cron usa `5`. El `claimPending()` es atomico (reserva con `WHERE status = 'pending'`), asi que dos corridas simultaneas nunca crean cuentas duplicadas.

## Despliegue del disparo inmediato (una sola vez)

1. Crear un token con permiso `Actions: write` limitado a este repositorio. Recomendado: un **GitHub App** (revocable, expira) en vez de un PAT personal.
2. Guardar los secretos en Supabase Vault. Los dos primeros los lee la
   migracion; `github_actions_token` es lo que la funcion usa para hablar con
   la API de GitHub:

```sql
-- El service role key va aqui porque el gateway de Supabase pide
-- Authorization aunque la funcion tenga verify_jwt=false.
select vault.create_secret('service_role_key_aqui', 'supabase_service_role_key');

-- Token de GitHub con permiso 'Actions: write' en este repositorio.
select vault.create_secret('ghp_xxx', 'github_actions_token');

-- Opcional: si lo creas, la Edge Function exigira este encabezado.
select vault.create_secret('cadena_aleatoria_larga', 'empowerlink_dispatch_secret');
```

3. Fijar los secretos de la Edge Function (Dashboard > Edge Functions > empowerlink-dispatch > Secrets):

| Nombre | Valor |
|---|---|
| `SUPABASE_URL` | la URL del proyecto |
| `SUPABASE_SERVICE_ROLE_KEY` | la service role key |
| `GITHUB_REPO` | `betancourt21arguello-oss/bypsolutions` |
| `GITHUB_WORKFLOW_FILE` | `empowerlink-registration.yml` |
| `EMPOWERLINK_DISPATCH_SECRET` | el mismo valor de `empowerlink_dispatch_secret` (o vacio para desactivarlo) |

4. Aplicar la migracion y desplegar la funcion:

```bash
supabase db push
supabase functions deploy empowerlink-dispatch
```

## Notas de seguridad

- El workflow **no recibe el `row_id` como input**: lee los pendientes desde la base. Un token filtrado solo permitiria provocar ejecuciones, nunca inyectar parametros en el worker.
- `vault.decrypted_secrets` solo es legible por `service_role`; el trigger es `SECURITY DEFINER` y sus permisos estan revocados a `PUBLIC`.
- El token de GitHub nunca aparece en los logs de la funcion ni en las respuestas.


