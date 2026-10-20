# Plan: Portal-app fixes (responsive, stand-by persistence, scraper inactivity, team visibility)

**Repo:** `D:\crm byp solutions\portal-app` (Vite + React + Supabase)
**Scraper:** `D:\sincronizador\unified_scraper.js`
**Validation:** `npm run build` (vite) and `npx tsc --noEmit` (no lint/test scripts exist in package.json)
**Supabase migrations:** live in `D:\sincronizador\supabase\migrations` (portal-app has no migrations folder)

---

## Current state (findings)

1. **Responsive:** Shell `#app` uses raw CSS `grid-template-columns: 264px minmax(0, 1fr)` while Tailwind applies `lg:grid-cols-[auto_1fr]` on desktop. Mobile (`max-width: 1023px`) uses single column + hidden sidebar + topbar/bottom-nav. The user's complaint ("mobile works, desktop doesn't") is vague — no specific broken element identified. Prime suspect: the fixed 264px sidebar vs Tailwind auto grid, or desktop overflow/clipping.
2. **Stand-by:** `EquipoPreview` (App.tsx:968) keeps `standby` in local `useState<Set<string>>`. It is lost on page refresh. No `standby`/`stand-by` table exists in Supabase migrations.
3. **Scraper inactivity:** `actualizarEstadoProduccion` (unified_scraper.js:674) already uses a 7-day window (`sumarDiasCaracas(fechaHoy, -6)`) and marks `inactivo` when an agent did not produce today AND has 0 hours in that window. User reports it behaves as 3 days — contradiction to verify. No other 3-day inactivity logic found yet in `unified_scraper.js`.
4. **Team visibility (request #4):** `EquipoPreview` receives `team: EquipoMember[]` (has `nombre`, `horas_aprobadas`, `supervisor`, `flag` — but NOT `estado`). `estado` lives on `EquipoMemberGlobal` from `get_equipo_global` (used in TeamTracker). Currently nothing removes `inactivo` / `sin supervisor` members, orders by estado, or styles `en proceso`/null members with a gray "en progreso" badge.

---

## Decisions (recommended)

- **Responsive:** Investigate the `#app`/sidebar grid conflict and desktop-only clipping/overflow; make desktop render sidebar + main correctly. Ask user to point at the specific broken element if the grid fix doesn't match.
- **Stand-by persistence:** New Supabase table `agente_standby(recruiter_id uuid REFERENCES recruiters(id), nombre text, activo boolean NOT NULL DEFAULT true, updated_at timestamptz)`, PK `(recruiter_id, nombre)`, RLS so a recruiter can only read/write their own rows. `EquipoPreview` loads stand-by on mount and upserts on toggle. Play button = set `activo=false` (remove from stand-by); Stand-by = set `activo=true`.
- **Scraper:** Lock inactivity threshold at exactly 7 days of zero production. Keep `sumarDiasCaracas(fechaHoy, -6)` (already 7 days) and make the intent explicit; also scan `podio_scraper.js` for any 3-day logic. Only flip to `inactivo` after a full 7-day zero-production window.
- **Team visibility:** Apply to the **"Mi equipo" panel (`EquipoPreview`, the view in the screenshot)** and keep TeamTracker consistent. Exclude `estado === 'inactivo'` and `supervisor` null/empty (`sin supervisor`). Order: `activo` first, then `en proceso` / `null` (aceptado). Render `en proceso`/null members in gray with a badge "En progreso". Requires threading `equipoGlobal` (has `estado`) into `EquipoPreview` or cross-referencing by `nombre`.

---

## Tasks

1. **Responsive desktop fix** — Inspect `#app` grid/sidebar conflict + desktop overflow; adjust CSS so desktop shows sidebar + main without clipping. Confirm the exact broken element with the user if needed.
2. **Stand-by table migration** — Add migration in `D:\sincronizador\supabase\migrations` creating `agente_standby` with RLS (recruiter-scoped).
3. **Persist stand-by/play** — In `EquipoPreview`: load stand-by set from Supabase on mount; on toggle, upsert `agente_standby` and reflect locally; play button removes stand-by.
4. **Scraper inactivity = 7 days** — Verify/lock the 7-day zero-production threshold in `unified_scraper.js` `actualizarEstadoProduccion`; check `podio_scraper.js` for stray 3-day logic.
5. **Team visibility & ordering** — Filter out `inactivo` and `sin supervisor` from `EquipoPreview`; order activos first, then `en proceso`/null; gray + "En progreso" badge for the latter. Thread `estado` from `equipoGlobal` into `EquipoPreview`.
6. **Validate** — Run `npm run build` and `npx tsc --noEmit`; review scraper diff.

---

## Open questions (to confirm before/while implementing)

1. Which view(s) should request #4 cover — the "Mi equipo" panel (`EquipoPreview`, matches the screenshot) and/or the full TeamTracker page? [Recommended: `EquipoPreview` + keep TeamTracker consistent.]
2. Preferred stand-by table name / columns? [Recommended: `agente_standby(recruiter_id, nombre, activo, updated_at)`.]
3. Specific element/layout that breaks on desktop for the responsive issue? [Recommended: investigate `#app`/sidebar grid conflict first.]

---

## Rollback / risk

- Stand-by: additive table + local-state fallback; if Supabase write fails, keep local state and show nothing destructive.
- Scraper: 7-day threshold only delays `inactivo` flip; easily reverted by changing the window back.
- Team visibility: filtering removes rows from the list only; data untouched in Supabase.
