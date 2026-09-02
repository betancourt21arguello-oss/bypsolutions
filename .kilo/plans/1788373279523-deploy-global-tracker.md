# Plan: Deploy Global tracker + verify on live

## Context

The Global tracker feature is implemented locally (migration `20240101000037_equipo_empowerlink_tracker_fields.sql`, `App.tsx`, `styles.css`) but has not been pushed to production. The user has asked to deploy and verify it on live.

**Discovery from prior failed run** (`deploy-log.txt`):

```
wrangler 4.123.0
ERROR: A file or directory could not be found.
Missing file or directory: D:\crm byp solutions\dist\aitrainer\gana-con-ia\404.html
```

The 404 page for the `gana-con-ia` sub-app is produced by the Next.js `postbuild` step in `aitrainer/gana-con-ia/package.json:7`, which is triggered by the root `npm run build` chain (`build` script line 30). The earlier failure means either:

- The `npm run build` was interrupted before reaching the gana-con-ia step, OR
- Wrangler was invoked directly without running the full build chain.

Either way, the unblocker is: **run the full `npm run build` from the repo root** so all 13 sub-apps (including gana-con-ia) build into `dist/`, then deploy.

## Deploy topology (confirmed by reading code)

- **Hosting**: Cloudflare Pages, project name `byp-solutions` (`aitrainer/gana-con-ia/package.json:8` — `npx wrangler pages deploy ../.. --project-name=byp-solutions`).
- **Artifact directory**: repo root `dist/` (built from 13 Vite/Next.js sub-apps).
- **Build orchestrator**: root `package.json` script `build` (line 30), which calls every sub-build and finishes with `node scripts/copy-for-deploy.js`.
- **DB**: Supabase (migrations in `supabase/migrations/`). The new migration `20240101000037_equipo_empowerlink_tracker_fields.sql` is local only — must be applied separately via `supabase db push` (or Dashboard SQL editor) against the live project before the frontend's `update()` calls succeed.
- **No checked-in `wrangler.toml`** — wrangler is invoked per-command. Auth is via the prior `wrangler login` (state in `.wrangler/`).
- **git is currently denied by the sandbox** — there is no `git commit` / `git push` step in this plan; we only build and push to Cloudflare + apply SQL to Supabase.

## Goals

1. Apply the new Supabase migration to the live database.
2. Build the full `dist/` so all sub-apps are present (fixes the previous 404 blocker).
3. Deploy `dist/` to Cloudflare Pages (`byp-solutions`).
4. Verify the Global tracker is reachable and functional on the live URL.

## Out of scope

- Rolling back if something breaks — explicit user instruction required.
- Reverting unrelated changes — none expected; we only touch the artifacts the new code produced.
- Migrating the Supabase schema in any way other than the new `…0037_…sql` file.

## Pre-flight (must pass before deploy)

1. **Confirm wrangler auth is still valid**:
   - `Test-Path D:\crm byp solutions\.wrangler\config\default.toml` should exist (or equivalent cached OAuth). If not, `npx wrangler login` is required.
2. **Confirm Supabase access**:
   - `supabase projects list` (or read `supabase/.temp/…` if cached) returns the live project. If the CLI is not linked, the migration must be applied via the Supabase Dashboard SQL editor.
3. **Confirm the build will succeed for every sub-app**:
   - The portal-app build is already verified locally (`✓ built in 31.83s`, no new TS errors).
   - Other sub-apps (form, apply, track, crm, crm-portal, recruitment-admin, entrena-la-ia-hoy, gana-con-ia, aitrainer-bps-el-aicap-2608, podio, manual, jobs) have not been touched. If any of them is currently broken, the `npm run build` chain will fail and block the deploy.

## Ordered task list

1. **Apply the Supabase migration (live DB)**.
   - Preferred: `supabase db push` (requires linked project). Should be a no-op for already-applied migrations and will apply `…0037_…sql`.
   - Fallback: open `supabase/migrations/20240101000037_equipo_empowerlink_tracker_fields.sql` in the Supabase Dashboard SQL editor and run it. This is idempotent (`ADD COLUMN IF NOT EXISTS`, `DROP POLICY IF EXISTS`, `DROP FUNCTION IF EXISTS`).
   - Verify after applying: `\d public.equipo_empowerlink` (or Dashboard → Table editor) shows the four new columns; `select proname, prosecdef from pg_proc where proname='get_equipo_global'` returns 1 row with `prosecdef = true`.

2. **Full build from the repo root** (fixes the 404 blocker).
   - `npm run build` from `D:\crm byp solutions`.
   - This runs all 13 sub-builds and finishes with `node scripts/copy-for-deploy.js`.
   - If it fails on any sub-app unrelated to portal-app, stop and ask the user — we should not push a broken build.

3. **Verify the artifact**:
   - `Test-Path D:\crm byp solutions\dist\aitrainer\gana-con-ia\404.html` → `True` (this was the previous blocker).
   - `Test-Path D:\crm byp solutions\dist\portal-app\index.html` → `True`.
   - `Test-Path D:\crm byp solutions\dist\portal-app\assets\index-*.js` → multiple matches (the latest one corresponds to this build).
   - `Get-ChildItem D:\crm byp solutions\dist\portal-app\assets` and confirm there is a fresh `.js` + `.css` pair with the new `.toggle` styles. The CSS should contain `.toggle.on` and `.toggle.off`.

4. **Deploy to Cloudflare Pages**:
   - `cd aitrainer/gana-con-ia && npm run deploy` (this runs `npm run build` again then `npx wrangler pages deploy ../.. --project-name=byp-solutions`).
   - **Risk**: the gana-con-ia `deploy` script re-runs the Next.js build, which overwrites `dist/aitrainer/gana-con-ia/`. The portal-app bundle in `dist/portal-app/` is **not** re-touched, so it stays fresh. Acceptable.
   - If the user wants to skip the redundant Next build, alternative: `npx wrangler pages deploy . --project-name=byp-solutions` from the repo root.

5. **Live verification (the four flows from the plan's validation section)**:
   - `https://crm.byp.solutions/portal-app/` (or whatever the live entry is — confirm from Cloudflare Pages project).
   - Login as supervisor → sidebar shows Panel / Pool / **Global** / Materiales (no Ranking tab).
   - Panel page → "Ver ranking completo →" button present and opens the leaderboard view.
   - Global tab → agents grouped by supervisor, sorted by hours desc; agents without supervisor listed under "Sin supervisor asignado".
   - Toggle "tiene headmount" on a row → persists after a hard refresh; if that row had 0 hours, the yellow `⚠ 0 h` chip disappears and "Agregar justificación" is no longer offered.
   - On a row with 0 hours and `tiene_headmount = false` → click "Agregar justificación" → save text → row shows the justification + relative timestamp; "Agregar justificación" button hidden.
   - Hard refresh the page → all changes (toggle + justification) persist.

6. **Quick functional probes** (browser DevTools console or supabase-js from a scratch page):
   - `supabase.rpc('get_equipo_global')` as an authenticated supervisor returns rows with the new columns populated.
   - `supabase.from('equipo_empowerlink').update({ justificacion: 'test' }).eq('nombre', '<someone>')` as a supervisor → succeeds; same call as a recruiter or unauthenticated client → fails (RLS `supervisor_update_own_team` is in effect).
   - Then revert the `test` justification via the Dashboard UI so we don't leave junk data.

## Risks & mitigations

- **Build break in an unrelated sub-app**: only portal-app was modified; if a sibling sub-app fails, abort and ask the user. Don't ship a half-built `dist/`.
- **Cloudflare cache**: Pages may serve a stale `index.html` for up to a few minutes. Force a hard refresh (Ctrl+Shift+R) when verifying.
- **Supabase migration applied to wrong project**: confirm project ID before running `db push`. The migration is safe to re-apply (idempotent) so a double-apply is fine, but a wrong-project apply would pollute the wrong DB.
- **Two supervisors racing on the same row**: known limitation, no fix in scope (per plan).
- **Existing `get_equipo_global` permission**: SECURITY DEFINER + `GRANT EXECUTE TO authenticated` should work for both supervisor and recruiter JWTs. If the RPC errors for recruiters with "permission denied", drop the role gate on the section and only keep it on the sidebar item.
- **Sandbox can't run wrangler**: `wrangler` requires an interactive OAuth login in many cases. If the sandbox blocks the deploy, surface that to the user immediately and stop — do not silently skip the deploy.

## Validation checklist

- [ ] `dist/aitrainer/gana-con-ia/404.html` exists.
- [ ] `dist/portal-app/assets/index-*.css` contains `.toggle.on` and `.toggle.off`.
- [ ] Live URL loads `/portal-app/`, login as supervisor, Global tab visible.
- [ ] Toggle persists across refresh.
- [ ] Justification persists across refresh.
- [ ] RLS UPDATE is enforced: recruiter JWT cannot `update` `equipo_empowerlink`.
- [ ] No console errors on the Global page.
