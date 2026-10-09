# Plan: Merge `recruit_payment_methods` into `equipo_empowerlink`

## Goal
Eliminate `recruit_payment_methods` entirely. Move its payment columns into `equipo_empowerlink`. Make `equipo_empowerlink` the single source of truth for payment data, used by `dist/aitrainer/apply/addpaymentmethod/` (via RPCs). Ensure the hourly scraper links to existing rows rather than creating duplicates.

---

## Current Architecture

| Table | PK | Key columns | RLS |
|-------|----|-------------|-----|
| `equipo_empowerlink` | `nombre` (text) | `id` uuid FK→recruits, `suppervisot_id`, `fuente`, `estado`, `participante_id` | `supervisor_read_own_team` (authenticated) |
| `recruit_payment_methods` | `id` uuid | `recruit_id` uuid UNIQUE FK→recruits, `binance_id`, `status`, `skipped`, `locked`, `locked_at`, `locked_by`, `payment_token`, `payment_token_used_at`, `payment_token_rotated_at`, `source`, `recruiter_id`, `ip_address`, `user_agent` | anon: none; authenticated: full read/update |

**RPCs** (all SECURITY DEFINER):
- `gen_payment_token()` → text (used as column default)
- `get_payment_method(p_recruit_id, p_token)` → jsonb (anon+authenticated)
- `submit_payment_method(...)` → jsonb (anon+authenticated; enforces `locked`)
- `upsert_payment_method_on_apply(...)` → jsonb (anon+authenticated; INSERT ... ON CONFLICT DO UPDATE WHERE binance_id IS NULL)
- `set_payment_method_lock(p_recruit_id, p_locked)` → jsonb (authenticated only)
- `rotate_payment_token(p_recruit_id)` → jsonb (authenticated only)
- `list_payment_methods(p_only_pending)` → SETOF (authenticated only)

**Clients** (all call RPCs by name — no direct table access):
- `aitrainer/apply/supabaseClient.ts`: `getPaymentMethod`, `submitPaymentMethod`, `savePaymentMethodOnApply`
- `aitrainer/recruitment-admin/lib/supabase.ts`: `fetchPaymentMethods`, `setPaymentLock`, `rotatePaymentToken`
- `portal-app/src/lib/pagos.ts` + `hooks/usePagos.ts`: `list_payment_methods` for "faltan datos de pago" chip

**Scraper** (`D:/sincronizador/index.js`):
- Runs hourly via GitHub Actions
- Reads EmpowerLink dashboard "Su equipo" table + `partner_buzones_de_mi_gente` RPC
- Upserts into `equipo_empowerlink` by **`nombre`** (`onConflict: 'nombre'`)
- Writes: `fuente`, `horas_aprobadas`, `en_espera_qc`, `no_aprobadas`, `supervisor`, `flag`, `correo_institucional`, `participante_id`, `head_mount`, `que_falta`, `buzon_creado`, `clave_lista`
- Does NOT write: `id`, `suppervisot_id`, payment columns, `created_at`, `updated_at`
- Cleanup step: deletes rows whose `nombre` not in current scrape (`calcularAusentes`)

---

## Required Changes

### 1. New Migration: `supabase/migrations/20241008000001_equipo_empowerlink_pago_merge.sql`

#### A. Add `origen` column (discriminator for applicant rows)
```sql
ALTER TABLE public.equipo_empowerlink
  ADD COLUMN IF NOT EXISTS origen text NOT NULL DEFAULT 'equipo';
-- After migration: UPDATE ... SET origen = 'equipo' WHERE origen IS NULL;
-- Optional CHECK: CHECK (origen IN ('equipo','apply','migracion')) -- mirrors recruits.origen
```

#### B. Add payment columns (exact list from user)
```sql
ALTER TABLE public.equipo_empowerlink
  ADD COLUMN IF NOT EXISTS binance_id text,
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'pending' 
    CHECK (status IN ('pending','submitted','skipped')),
  ADD COLUMN IF NOT EXISTS skipped boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS locked boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS locked_at timestamptz,
  ADD COLUMN IF NOT EXISTS locked_by uuid,
  ADD COLUMN IF NOT EXISTS payment_token text NOT NULL DEFAULT public.gen_payment_token(),
  ADD COLUMN IF NOT EXISTS payment_token_used_at timestamptz,
  ADD COLUMN IF NOT EXISTS payment_token_rotated_at timestamptz;
```
- `payment_token` default uses existing `gen_payment_token()` (volatile → evaluates per row at ADD COLUMN time, which is desired)

#### C. Unique index on `id` (required for ON CONFLICT and RPC lookups)
```sql
-- Pre-check: fail if duplicates exist
DO $$
DECLARE dup_count int;
BEGIN
  SELECT count(*) INTO dup_count
  FROM (
    SELECT id FROM public.equipo_empowerlink WHERE id IS NOT NULL
    GROUP BY id HAVING count(*) > 1
  ) d;
  IF dup_count > 0 THEN
    RAISE EXCEPTION 'Duplicate id values in equipo_empowerlink — cannot create unique index. Resolve first.';
  END IF;
END $$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_equipo_empowerlink_id_unique
  ON public.equipo_empowerlink (id) WHERE id IS NOT NULL;
```

#### D. Rewrite `trg_zz_equipo_pago_ensure` (BEFORE INSERT ON equipo_empowerlink)
- Remove `INSERT INTO public.recruit_payment_methods`
- When `NEW.id IS NOT NULL` (quiz/applies flow): validate recruit exists, skip name matching/creation
- When `NEW.id IS NULL` (scraper/team-management flow): keep existing match/create logic
- Keep `NEW.id := v_recruit_id` assignment

#### E. Add `payment_methods_locked` trigger on `equipo_empowerlink`
```sql
-- Reuse existing function set_payment_methods_locked()
CREATE TRIGGER payment_methods_locked
  BEFORE INSERT OR UPDATE OF binance_id ON public.equipo_empowerlink
  FOR EACH ROW EXECUTE FUNCTION public.set_payment_methods_locked();
```
Trigger order (alphabetical): `payment_methods_locked` < `trg_set_updated_at...` < `trg_sync...` < `trg_zz...` < `validate_equipo_recruit_match`

#### F. Data Migration (single transaction)
```sql
-- 1. Direct match: payment rows whose recruit_id = equipo.id
UPDATE public.equipo_empowerlink e
SET binance_id = pm.binance_id, status = pm.status, skipped = pm.skipped,
    locked = pm.locked, locked_at = pm.locked_at, locked_by = pm.locked_by,
    payment_token = pm.payment_token, payment_token_used_at = pm.payment_token_used_at,
    payment_token_rotated_at = pm.payment_token_rotated_at,
    origen = CASE WHEN e.origen = 'equipo' THEN 'equipo' ELSE 'apply' END  -- preserve existing
FROM public.recruit_payment_methods pm
WHERE pm.recruit_id = e.id;

-- 2. Orphans: payment rows whose recruit has NO equipo row with that id
--    Try to match by normalized nombre where equipo.id IS NULL
WITH orphan AS (
  SELECT pm.*, r.full_name AS r_full_name
  FROM public.recruit_payment_methods pm
  JOIN public.recruits r ON r.id = pm.recruit_id
  WHERE NOT EXISTS (SELECT 1 FROM public.equipo_empowerlink e WHERE e.id = pm.recruit_id)
),
matched AS (
  SELECT o.*, e.nombre AS e_nombre, e.id AS e_id
  FROM orphan o
  JOIN public.equipo_empowerlink e
    ON public._byp_pago_norm(e.nombre) = public._byp_pago_norm(COALESCE(o.full_name, o.r_full_name))
   AND e.id IS NULL
  WHERE e.nombre IS NOT NULL
)
UPDATE public.equipo_empowerlink e
SET id = m.recruit_id,
    binance_id = m.binance_id, status = m.status, skipped = m.skipped,
    locked = m.locked, locked_at = m.locked_at, locked_by = m.locked_by,
    payment_token = m.payment_token, payment_token_used_at = m.payment_token_used_at,
    payment_token_rotated_at = m.payment_token_rotated_at,
    origen = 'apply'
FROM matched m
WHERE e.nombre = m.e_nombre;

-- 3. Remaining orphans: INSERT new equipo rows
INSERT INTO public.equipo_empowerlink (nombre, id, suppervisot_id, fuente, origen,
    binance_id, status, skipped, locked, locked_at, locked_by,
    payment_token, payment_token_used_at, payment_token_rotated_at)
SELECT 
  COALESCE(pm.full_name, r.full_name) AS nombre,
  pm.recruit_id,
  pm.recruiter_id AS suppervisot_id,
  pm.source AS fuente,
  'apply' AS origen,
  pm.binance_id, pm.status, pm.skipped, pm.locked, pm.locked_at, pm.locked_by,
  pm.payment_token, pm.payment_token_used_at, pm.payment_token_rotated_at
FROM public.recruit_payment_methods pm
JOIN public.recruits r ON r.id = pm.recruit_id
WHERE NOT EXISTS (SELECT 1 FROM public.equipo_empowerlink e WHERE e.id = pm.recruit_id)
  AND NOT EXISTS (
    SELECT 1 FROM public.equipo_empowerlink e 
    WHERE public._byp_pago_norm(e.nombre) = public._byp_pago_norm(COALESCE(pm.full_name, r.full_name))
      AND e.id IS NULL
  )
ON CONFLICT (nombre) DO NOTHING; -- Log conflicts, don't lose payment data
```

#### G. RPC Rewrites (all CREATE OR REPLACE, same signatures, same GRANT/REVOKE pattern)

**`get_payment_method`**: SELECT from equipo_empowerlink + recruits JOIN, mask binance_id
```sql
SELECT e.id, COALESCE(e.nombre, r.full_name), e.status, e.skipped, e.locked,
       e.binance_id, 'binance', e.updated_at
FROM public.equipo_empowerlink e
LEFT JOIN public.recruits r ON r.id = e.id
WHERE e.id = p_recruit_id AND e.payment_token = p_token;
```

**`submit_payment_method`**: UPDATE equipo_empowerlink WHERE id = p_recruit_id AND payment_token = p_token AND NOT locked. Return same shape.

**`upsert_payment_method_on_apply`**:
- UPDATE existing row by id WHERE binance_id IS NULL
- ELSE INSERT new row:
  - `nombre` = COALESCE(p_full_name, (SELECT full_name FROM recruits WHERE id = p_recruit_id))
  - `id` = p_recruit_id
  - `supervisor` = COALESCE(p_recruiter, (SELECT recruiter_id FROM recruits WHERE id = p_recruit_id))::text (so trg_sync derives suppervisot_id)
  - `fuente` = p_source, `origen` = 'apply'
  - payment columns from params
- ON CONFLICT (id) DO UPDATE ... WHERE equipo_empowerlink.binance_id IS NULL

**`set_payment_method_lock`**: UPDATE equipo_empowerlink SET locked, locked_at, locked_by WHERE id = p_recruit_id

**`rotate_payment_token`**: UPDATE equipo_empowerlink SET payment_token = gen_payment_token(), payment_token_used_at = NULL, payment_token_rotated_at = now() WHERE id = p_recruit_id

**`list_payment_methods`**: 
```sql
SELECT e.id AS recruit_id, COALESCE(e.nombre, r.full_name) AS full_name,
       r.id_number, r.email, 'binance' AS method,
       e.binance_id, e.status, e.skipped, e.locked, e.locked_at,
       e.payment_token, e.payment_token_used_at,
       e.fuente AS source, e.created_at, e.updated_at
FROM public.equipo_empowerlink e
LEFT JOIN public.recruits r ON r.id = e.id
WHERE e.id IS NOT NULL
  AND (NOT COALESCE(p_only_pending, false) OR e.status <> 'submitted')
  AND COALESCE(e.origen, 'equipo') <> 'apply'  -- exclude applicant rows from roster views
ORDER BY e.updated_at DESC;
```

#### H. Filter applicant rows (`origen = 'apply'`) from ALL roster/metrics RPCs
Update ~15 RPCs to add `AND COALESCE(e.origen, 'equipo') <> 'apply'`:
- `get_equipo(p_supervisor_id)`
- `get_equipo_global()`
- `get_equipo_count()`
- `get_ranking()` / `ranking_score` / `ranking_period_filter` / `ranking_join_by_role`
- `podio_public_read`
- `get_equipo_estado`
- `cleanup_completed_referrals_rpc`
- `get_apply_url`
- `informe_diario_portal` (2 queries)
- `pagos_supervisores`
- `prev_month` / `estado_activo`
- `rpc_toggle_headmount` / `rpc_set_agente_estado` (UPDATE by nombre — harmless but add filter for consistency)

#### I. Safety Archive + Drop
```sql
-- Archive before drop (safety net)
CREATE TABLE public._recruit_payment_methods_archive_20261008 AS
SELECT * FROM public.recruit_payment_methods;

-- Drop table (cascades its triggers)
DROP TABLE public.recruit_payment_methods;

-- Drop now-unused function (its trigger died with the table)
DROP FUNCTION IF EXISTS public.set_payment_methods_updated_at();
-- Keep: gen_payment_token (used as default), set_payment_methods_locked (used by new trigger)
```

---

### 2. Scraper Update (`D:/sincronizador/index.js` + `dedupe.js`)

**Problem**: Scraper cleanup deletes rows not in dashboard → wipes quiz-created applicant rows with payment data.

**Fix in `dedupe.js` → `calcularAusentes`**: exclude rows with `origen = 'apply'` OR `payment_token IS NOT NULL` from deletion.

```javascript
// In calcularAusentes, after getting existentes from DB:
const { data: existentesConOrigen } = await supabase
  .from('equipo_empowerlink')
  .select('nombre, origen, payment_token');

// Filter out protected rows
const protegidos = new Set(
  (existentesConOrigen || [])
    .filter(r => r.origen === 'apply' || r.payment_token)
    .map(r => r.nombre.toLocaleLowerCase())
);

const ausentes = (existentes || [])
  .filter(n => !presentes.has(limpiar(n).toLocaleLowerCase()))
  .filter(n => !protegidos.has(limpiar(n).toLocaleLowerCase()));
```

Also ensure scraper's `prepararRegistros` preserves `id`/`payment_token`/etc. when upserting (it already does — only writes its 13 fields).

---

### 3. Quiz/Apply Flow — Create equipo_empowerlink row on apply

**Location**: `aitrainer/apply/supabaseClient.ts` → `savePaymentMethodOnApply` calls `upsert_payment_method_on_apply`.

**No client code change needed** — the RPC `upsert_payment_method_on_apply` is rewritten to:
- If row exists by `id`: UPDATE payment cols
- Else: INSERT new equipo_empowerlink row with `origen='apply'`, `id=p_recruit_id`, `supervisor` text = recruiter uuid (so trg_sync derives `suppervisot_id`)

The quiz (aitrainer/quiz) calls `saveApplication` → `submit_application` RPC (creates recruits row). Then the form step 5 calls `savePaymentMethodOnApply` → which now creates the equipo row.

---

### 4. Tests to Update

| Script | Change |
|--------|--------|
| `scripts/_test_payment_methods.mjs` | Assert against `equipo_empowerlink` instead of `recruit_payment_methods`; add `origen` column checks |
| `scripts/_test_migration_pago_equipo.mjs` | Fixture: remove `recruit_payment_methods` creation; test new trigger behavior |
| `scripts/verify-payment-methods-live.mjs` | RPC-based — should pass unchanged |
| `scripts/verify-payment-portal-live.mjs` | Bundle test — should pass unchanged |
| `scripts/generate-payment-links.mjs` | Rewrite INSERTs to use `equipo_empowerlink` (or call `upsert_payment_method_on_apply` via RPC) |

---

### 5. Validation Plan

1. **PGlite tests**: `npm run test:migration:payment` and `npm run test:migration:pago_equipo` pass
2. **Staging deploy**: apply migration, run `verify:payment:live` and `verify:payment:portal`
3. **Manual E2E**:
   - Create test candidate via quiz → verify recruits + equipo rows created (origen='apply', payment_token set)
   - Open addpaymentmethod link → page loads, shows form
   - Submit Binance ID → page shows "saved + locked", RPC returns `locked: true`
   - Recruitment admin panel: `fetchPaymentMethods` shows row, `setPaymentLock(false)` unlocks, re-submit works
   - Scraper run: verify it updates roster fields (fuente, horas) on the applicant row without deleting it or losing payment_token
   - Portal "Mi equipo": applicant row NOT visible (filtered by origen)
   - `get_equipo_count` / `informe_diario`: counts unchanged

---

## Rollback Path

1. Restore `recruit_payment_methods` from `_recruit_payment_methods_archive_20261008`
2. Revert migration (DROP columns, triggers, RPCs — or run down migration)
3. Redeploy client bundles (no code change needed — RPC signatures identical)

---

## Open Decisions (Resolved)

| Decision | Resolution |
|----------|------------|
| Applicant rows in equipo_empowerlink? | **Yes** — with `origen='apply'`, filtered from all roster/metrics RPCs |
| Archive before drop? | **Yes** — `_recruit_payment_methods_archive_20261008` |
| `ip_address`/`user_agent` audit columns? | **Drop** — not in user's column list; recruits already stores application-time IP/UA |
| Scraper cleanup preserves applicant rows? | **Yes** — filter by `origen='apply'` OR `payment_token IS NOT NULL` |

---

## Files to Modify

### Supabase Migrations (new)
- `supabase/migrations/20241008000001_equipo_empowerlink_pago_merge.sql` (single atomic migration)

### Supabase Migrations (amended — filter applicant rows)
- `supabase/migrations/20240101000023_fix_leaderboard_and_equipo_rls.sql` (`get_equipo`)
- `supabase/migrations/20240101000037_equipo_empowerlink_tracker_fields.sql` (`get_equipo_global`)
- `supabase/migrations/20240101000027_equipo_public_count.sql` (`get_equipo_count`)
- `supabase/migrations/20240101000024_ranking_score.sql` / `20240101000030_ranking_period_filter.sql` / `20240101000036_ranking_join_by_role.sql`
- `supabase/migrations/20240101000031_podio_public_read.sql`
- `supabase/migrations/20240101000038_equipo_empowerlink_estado.sql`
- `supabase/migrations/20240101000034_cleanup_completed_referrals_rpc.sql`
- `supabase/migrations/20240101000032_get_apply_url.sql`
- `supabase/migrations/20240101000057_informe_diario_portal.sql`
- `supabase/migrations/20240101000053_pagos_supervisores.sql`
- `supabase/migrations/20240101000041_add_prev_month_to_equipo_empowerlink.sql`
- `supabase/migrations/20240101000040_equipo_empowerlink_estado_activo.sql`
- `supabase/migrations/20240101000039_equipo_empowerlink_global_rpcs.sql` (tracker RPCs)

### Scraper (D:/sincronizador)
- `dedupe.js` → `calcularAusentes`: filter out `origen='apply'` / `payment_token IS NOT NULL`
- `index.js` → ensure `prepararRegistros` doesn't overwrite protected columns (already safe)

### Test Scripts
- `scripts/_test_payment_methods.mjs`
- `scripts/_test_migration_pago_equipo.mjs`
- `scripts/generate-payment-links.mjs`

---

## Risks & Mitigations

| Risk | Mitigation |
|------|------------|
| Duplicate `id` in existing data blocks unique index | Pre-check DO block fails loudly with details; manual resolution required |
| Name mismatch: quiz `nombre` ≠ scraper `nombre` → duplicate rows | `trg_zz_equipo_pago_ensure` uses `_byp_pago_norm` fuzzy match; if quiz row uses full_name, scraper uses dashboard name; run `verificar_podio.js` to audit |
| Scraper cleanup deletes applicant rows | `calcularAusentes` excludes `origen='apply'` / `payment_token IS NOT NULL` |
| RPC rewrite breaks client | Signatures unchanged; `list_payment_methods` return shape preserved via JOIN to recruits |
| Migration too large / locks table | All DDL is ADD COLUMN (fast default in PG11+), index CONCURRENTLY not possible with WHERE; acceptable for ~200 rows |

---

## Execution Order

1. Write migration file
2. Update scraper `dedupe.js`
3. Update test scripts
4. Run PGlite tests locally
5. Deploy migration to staging (supabase db push)
6. Run verification scripts against staging
7. Deploy scraper workflow changes
8. Manual E2E on staging
9. Production deploy

---

## Out of Scope

- Changing `nombre` PK to `id` (breaking change, not needed)
- Adding `ip_address`/`user_agent` columns (user's list excludes them)
- Modifying `partner_buzones_de_mi_gente` RPC (not in this repo)
- Portal-app / recruitment-admin UI changes (RPC-compatible)

---

**Plan ready for implementation.**