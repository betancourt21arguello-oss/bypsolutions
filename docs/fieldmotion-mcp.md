# Campo de horas FieldMotion (MCP) en el Podio

Tercera fuente de horas para el Podio, además de **EmpowerLink** (`equipo_empowerlink` / `daily_podio`) y **TTAI** (`equipo_tier2_daily` / `ttai_contributors`).

## Cómo funciona

1. La Edge Function `supabase/functions/fieldmotion-sync/index.ts` se ejecuta cada hora (pg_cron `fieldmotion_sync_horas`, minuto 15) y usa el **MCP oficial de FieldMotion** con OAuth (`read` → `GET /recordings`). No scrapea ni escribe en FieldMotion.
2. Guarda snapshots diarios por `email` y `fecha` (zona `America/Caracas`) en **`public.equipo_fieldmotion`**:
   - `approved_seconds`, `approved_hours`, `approved_count`
   - `pending_seconds`, `pending_hours`, `pending_count` (pending + flagged)
   - `rejected_seconds`, `rejected_hours`, `rejected_count`
   - `total_recordings`, `synced_at`
3. El Podio lee la tabla mediante la RPC `get_podio_fieldmotion_daily(p_dias)` y suma las horas aprobadas del mes a las de EmpowerLink y TTAI para **cualquier tier** (`getHorasMes` en `aitrainer/podio/src/utils/horas.ts`). La tarifa se calcula según el tier efectivo (`getPago` / `utils/tarifas.ts`).
4. El cierre de mes para el cambio de tier también suma las tres fuentes:
   - Frontend: `cierreMes()` en `aitrainer/podio/src/utils/tierEstado.ts`.
   - BD: `podio_cierre_mes()` (actualizada por la migración).
5. Atribución por email: el email de FieldMotion se cruza con los correos del roster (`get_podio_equipo().emails` + `eod_agent_aliases`) y con normalización Gmail `+alias`. La migración agrega los alias conocidos:
   - `villegas140577+torin@gmail.com` → `Maria Del Valle Villegas De Torin`
   - `sofiblaza+ninoska@gmail.com` → `Sofia Ninoska Blanco Zamora`

   Si un correo nuevo de FieldMotion no cruza con ninguna ficha del Podio, se ignora con un warning (`[podio] FieldMotion sin roster`) y hay que agregarlo a `eod_agent_aliases`.

## Despliegue (una sola vez)

Requisitos: `supabase` CLI y `.env` local con `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_ACCESS_TOKEN` (para migraciones).

```bash
# 1) Aplicar la migración: tabla equipo_fieldmotion, RPCs, alias, cierre de mes y cron
node scripts/apply-migration.mjs supabase/migrations/20261218000000_fieldmotion_mcp.sql

# 2) Secretos de la Edge Function (OAuth del MCP)
#    Si no tienes client_id/refresh_token, genera unos nuevos con:
#      node scripts/fieldmotion-mcp-auth.mjs
supabase secrets set \
  FIELD_MOTION_MCP_CLIENT_ID='<client_id>' \
  FIELD_MOTION_MCP_REFRESH_TOKEN='<refresh_token>' \
  FIELD_MOTION_VENDOR_ID='eb10f3d5-0971-4e34-9ef4-76f54547d65b' \
  FIELD_MOTION_SYNC_SECRET='f6f199272838fc1a0e000e307000441a474981285a97c0b6'

# 3) Desplegar la Edge Function
supabase functions deploy fieldmotion-sync --no-verify-jwt

# 4) Copiar el secreto x-sync-secret al .env local (para el script manual)
#    FIELD_MOTION_SYNC_SECRET=f6f199272838fc1a0e000e307000441a474981285a97c0b6

# 5) Primera sincronización manual (opcional: backfill de N días)
node scripts/sync-fieldmotion-mcp.mjs       # ventana móvil de 30 días
node scripts/sync-fieldmotion-mcp.mjs 120   # backfill día por día (1..180)

# Verificar
curl -X POST "$VITE_SUPABASE_URL/functions/v1/fieldmotion-sync" \
  -H "apikey: $VITE_SUPABASE_ANON_KEY" -H "Authorization: Bearer $VITE_SUPABASE_ANON_KEY" \
  -H "x-sync-secret: $FIELD_MOTION_SYNC_SECRET" \
  -H "Content-Type: application/json" -d '{"action":"sync"}'
```

> El token `refresh_token` del MCP no se guarda en el repositorio; vive solo en los secretos de Supabase.
> El `FIELD_MOTION_SYNC_SECRET` de ejemplo es el mismo que crea la migración en `vault.secrets` (`fieldmotion_sync_secret`); si lo cambias en Supabase, cámbialo en ambos lados.

## Tabla y RPC

- `public.equipo_fieldmotion`: única por `(email, fecha)`; RLS activo sin policies (solo `service_role` y RPC `SECURITY DEFINER`).
- `public.get_podio_fieldmotion_daily(p_dias integer DEFAULT 90)`: devuelve `jsonb` con los últimos `p_dias` días (Caracas); `GRANT EXECUTE` a `anon, authenticated`.
- El Podio consulta esa RPC en `fetchFieldmotionDailyPodio()` (`aitrainer/podio/src/supabase.ts`) con la misma ventana de días que TTAI (`diasTier2`) para cubrir el cierre de tier de los meses del historial.

## Notas operativas

- **Hourly**: `fieldmotion-sync` usa `GET /recordings?period=30` (ventana móvil, 1 request paginado) con reintentos; si falla, conserva el snapshot anterior y responde error para reintentar la próxima hora.
- **Backfill**: `node scripts/sync-fieldmotion-mcp.mjs <días>` usa `day=YYYY-MM-DD` día por día; útil para historia anterior a 30 días.
- FieldMotion puede devolver `500`/`503 The service is busy` de forma esporádica en el MCP; la función reintenta con backoff y si falla no escribe datos parciales.
- Las horas aprobadas FieldMotion se reflejan en el podio (`getHorasMes`, total del equipo, pago y cierre de tier) y se muestran en el desglose de ingreso como “Horas FieldMotion (MCP)” cuando son > 0.
