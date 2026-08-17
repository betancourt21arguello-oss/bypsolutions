# Plan: Fix portal-app dashboard data issues

## Problem analysis

### 1. Top reclutadores only shows logged-in recruiter

**Root cause**: RLS policies on `recruits` and `recruiters` restrict reads to the authenticated user's own records.

- `recruits_read_own_or_pool`: `recruiter_id IS NULL OR recruiter_id = auth.uid()`
- `recruiters_select_own`: `id = auth.uid()`

`useLeaderboard` (App.tsx:113) runs two direct queries:
1. `supabase.from('recruits').select('recruiter_id').not('recruiter_id', 'is', null)` → returns only the logged-in user's recruits
2. `supabase.from('recruiters').select('id, full_name')` → returns only the logged-in user's profile

Result: leaderboard always has 1 entry (the current user) with their own count.

### 2. Mi equipo doesn't show data

**Root cause**: `equipo_empowerlink` was created manually in the Supabase dashboard (not in any migration). It likely has RLS enabled but no policies, or the `supervisor` column doesn't match `user.id` format.

`useEquipoEmpowerlink` (App.tsx:174) queries:
```ts
supabase.from('equipo_empowerlink')
  .select('nombre, horas_aprobadas, no_aprobadas, supervisor, flag')
  .eq('supervisor', recruiterId);
```

Without proper RLS policies, this query is blocked.

### 3. Horas sections show no data

Direct consequence of #2 — `totalHorasAprobadas`, `totalHorasNoAprobadas`, `sin100Horas`, `con100Horas` are all computed from `useEquipoEmpowerlink` results.

## Fix plan

### Step 1: Add SECURITY DEFINER functions (new migration)

Create a new migration file `supabase/migrations/20240101000023_fix_leaderboard_and_equipo_rls.sql` that:

1. **Creates `get_leaderboard()`** — returns all recruiters with their recruit counts, bypassing RLS on `recruits`:
   ```sql
   CREATE OR REPLACE FUNCTION public.get_leaderboard()
   RETURNS TABLE (
     recruiter_id uuid,
     recruiter_name text,
     recruit_count bigint
   )
   LANGUAGE plpgsql
   SECURITY DEFINER
   SET search_path = public
   AS $$
   BEGIN
     RETURN QUERY
     SELECT
       r.id,
       r.full_name,
       COUNT(rec.id)::bigint
     FROM recruiters r
     LEFT JOIN recruits rec ON rec.recruiter_id = r.id
     GROUP BY r.id, r.full_name
     ORDER BY recruit_count DESC;
   END;
   $$;
   GRANT EXECUTE ON FUNCTION public.get_leaderboard() TO anon, authenticated;
   ```

2. **Creates `get_equipo(p_supervisor_id uuid)`** — returns team members for a supervisor, bypassing RLS on `equipo_empowerlink`:
   ```sql
   CREATE OR REPLACE FUNCTION public.get_equipo(p_supervisor_id uuid)
   RETURNS TABLE (
     nombre text,
     horas_aprobadas text,
     no_aprobadas text,
     supervisor uuid,
     flag text
   )
   LANGUAGE plpgsql
   SECURITY DEFINER
   SET search_path = public
   AS $$
   BEGIN
     RETURN QUERY
     SELECT e.nombre, e.horas_aprobadas, e.no_aprobadas, e.supervisor, e.flag
     FROM equipo_empowerlink e
     WHERE e.supervisor = p_supervisor_id;
   END;
   $$;
   GRANT EXECUTE ON FUNCTION public.get_equipo(uuid) TO anon, authenticated;
   ```

3. **Adds RLS policies for `equipo_empowerlink`** as a safety net (in case the table already has RLS enabled):
   ```sql
   ALTER TABLE IF EXISTS public.equipo_empowerlink ENABLE ROW LEVEL SECURITY;
   DROP POLICY IF EXISTS "supervisor_read_own_team" ON public.equipo_empowerlink;
   CREATE POLICY "supervisor_read_own_team"
     ON public.equipo_empowerlink FOR SELECT TO authenticated
     USING (supervisor = auth.uid());
   ```

### Step 2: Update `src/App.tsx`

**Modify `useLeaderboard` (lines 113–164)**:
- Replace the two separate queries with a single call to `get_leaderboard()`
- Map the function results to the existing `leaders` state shape

**Modify `useEquipoEmpowerlink` (lines 174–224)**:
- Replace the `supabase.from('equipo_empowerlink').select(...).eq('supervisor', recruiterId)` query with a call to `get_equipo(recruiterId)`
- Keep the existing total calculations, `sin100Horas`, and `con100Horas` logic unchanged

### Step 3: Deploy and validate

1. Apply the migration: `supabase db push` or run the SQL in the Supabase SQL Editor
2. Rebuild and deploy `portal-app`
3. Verify:
   - Top reclutadores shows all recruiters (not just the logged-in one)
   - Mi equipo shows team members
   - Horas totales, Horas no aprobadas, Sin 100 horas, Con 100 horas show correct counts
