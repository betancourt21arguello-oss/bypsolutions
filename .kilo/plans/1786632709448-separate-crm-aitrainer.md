# Plan: Separate @crm/ from @aitrainer/crm/

## Problem
`D:\crm byp solutions\crm\crm-index.html` was created as an entry point for `@crm/` but it points to `/src/crm/main.tsx`, which is the React app of `@aitrainer/crm/`. This caused the two systems to be mixed up. They are totally different systems.

## Goal
`@crm/` must have an initial screen exactly like the one `@aitrainer/crm/` currently has — asking ONLY for the campaign name. After entering, it must access that campaign's dashboard. Do not touch anything in `@aitrainer/crm/`.

## Current State
- `aitrainer/crm/` = React CRM (`src/crm/`, `aitrainer/crm/index.html`). Its initial screen is `CampaignPortal.tsx` — only asks for campaign name, then shows Dashboard/Kanban/Team.
- `crm/` = Portal de Cliente. Currently has:
  - `index.html` — full portal dashboard with embedded login asking for **email + password + campaign name**
  - `crm-index.html` — bare shell pointing to `/src/crm/main.tsx` (the aitrainer React app — this is the confusion)
  - `admin/index.html` — admin portal (out of scope)

## Decision
The "exactly igual" requirement applies to the **initial screen behavior** (only asks for campaign name), not the tech stack. `@crm/` is a plain-HTML portal and should remain so. We will remove the cross-reference and simplify the existing login.

## Steps

1. **Remove `D:\crm byp solutions\crm\crm-index.html`**
   - This is the source of the mix-up; it points to `@aitrainer/crm/`'s React app.
   - Also remove its build output `D:\crm byp solutions\dist\crm\crm-index.html`.

2. **Modify `D:\crm byp solutions\crm\index.html`**
   - Remove the email and password `<input>` fields from the login screen.
   - Update `<title>` from `Portal de Cliente | ByP Solutions` to `CRM Reclutadores | ByP Solutions` (matching `@aitrainer/crm/`).
   - Update login screen `<h2>` from `Acceso a Portal` to `Acceso Reclutadores`.
   - Update login subtitle from `Ingresa tus credenciales y el nombre de la campaña para continuar` to `Ingresa el nombre de la campaña para continuar`.
   - Update the campaign input label/placeholder to match `CampaignPortal.tsx` (e.g., `Ej: Campaña Verano 2026`).
   - Keep the dashboard exactly as-is.

3. **Modify `D:\crm byp solutions\src\portal\portal.ts`**
   - In `handleLogin()`:
     - Remove Supabase auth (`db.auth.signInWithPassword`) and email/password validation.
     - Keep the existing Supabase query against `registros` table filtered by `campana` to verify the campaign exists.
     - If campaign exists → hide `loginScreen`, show `appShell`, call `loadDashboard()`.
     - If not found → show alert `Campaña no encontrada o sin registros.`.
   - Keep all other portal logic unchanged.

## Files Changed
- `D:\crm byp solutions\crm\index.html` (modified)
- `D:\crm byp solutions\src\portal\portal.ts` (modified)
- `D:\crm byp solutions\crm\crm-index.html` (removed)
- `D:\crm byp solutions\dist\crm\crm-index.html` (removed)

## Out of Scope
- `D:\crm byp solutions\aitrainer\crm\` — do not touch.
- `D:\crm byp solutions\src\crm\` — do not touch.
- `D:\crm byp solutions\crm\admin\` — out of scope.
