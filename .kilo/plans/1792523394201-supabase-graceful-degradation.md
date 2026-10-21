# Plan: Graceful degradation for Supabase 503 outages (aitrainer/podio)

**Plan file:** `.kilo/plans/1792523394201-supabase-graceful-degradation.md`
**Project:** `D:\crm byp solutions\aitrainer\podio`
**Goal:** Keep the dashboard functional when Supabase RPCs return 503 (PGRST002 "Could not query the database for the schema cache") instead of showing a hard "No hay datos disponibles" error page.

## Root cause

`src/supabase.ts:46-57` — `fetchMembersFromSupabase()` (RPC `get_podio_equipo`) **throws** on RPC error. In `src/App.tsx:93-102` it sits inside `Promise.all` **without** a `.catch()`. A single Supabase 503 fails the entire `loadData()`, so the user sees "No hay datos disponibles" even though every other fetcher (`fetchDailyPodio`, `fetchPodioMes`, `fetchCalidadFromSupabase`, `fetchAjustesManualesFromSupabase`, `fetchRecruitsFromSupabase`) already returns `[]` gracefully on error.

`src/supabase.ts:29-38` `cleanupReferrals()` already swallows errors internally — no change needed.

## Confirmed decision (user-approved)

When Supabase is down: degrade gracefully. Make `fetchMembersFromSupabase` return `[]` on error (consistent with other fetchers), keep the UI functional with whatever data loaded, and show a **non-blocking** connection-warning banner with a manual "Reintentar" button. No client-side backoff retry loop (PostgREST retries internally; the button covers user-initiated retry).

## Tasks

1. **`src/supabase.ts`** — `fetchMembersFromSupabase`: wrap the `supabase.rpc("get_podio_equipo")` call in try/catch. On error, `console.warn` and return `[]` instead of throwing. Remove the early `throw new Error("Faltan variables...")` only when env vars are missing? Keep that throw (env misconfig is a dev error, not a runtime outage) — but gate it behind `!supabase` check which already exists. Only the RPC-error path changes to `return []`.

2. **`src/App.tsx`** — Add `supabaseDown` state (boolean). In `loadData`, wrap the `Promise.all` (or individual fetchers) so any RPC failure sets `supabaseDown = true` but does not abort. Render a non-blocking amber warning banner (below the existing `errorEnv` block, above the empty-state) saying Supabase is temporarily unresponsive and data may be partial, with a "Reintentar" button calling `loadData`. The existing hard "No hay datos disponibles" empty state should only show when `members.length === 0 && !supabaseDown` (i.e. genuinely no data, not just a transient outage).

3. **Verification** — Run `npm run build` (vite build) to confirm TypeScript compiles and the bundle emits. No lint/typecheck scripts exist in `package.json`.

## Files affected

- `src/supabase.ts` — `fetchMembersFromSupabase` error handling
- `src/App.tsx` — `supabaseDown` state, warning banner, retry wiring

## Out of scope

- Fixing the Supabase server-side outage (PGRST002 is on Supabase's Postgres).
- Client-side automatic retry with backoff.
- Offline / cached data persistence.
- The `get_apply_url` RPC call (already falls back to `src/data/applyUrls.json`).

## Validation

- `npm run build` exits 0 and produces `dist/`.
- Manually: with Supabase unreachable, page renders member list (possibly empty) + amber warning banner + Retry button; no hard error page.
