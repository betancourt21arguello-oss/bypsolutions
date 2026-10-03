# Plan: Re-implement `@aitrainer/crm/` recruiter self-registration form

## Context

- The live site `https://bypsolutionsbpo.com/aitrainer/crm/?register=open` serves a **recruiter self-registration** form (React + framer-motion + Supabase, Vite production build). It is gated behind the URL query param `?register=open`.
- The local repo only contains a **stale placeholder** `crm/index.html` that references a non-existent `/src/crm/main.tsx`. The built source is missing locally.
- The user confirmed the live form "had an agreement and a signature" and wants it re-implemented under `aitrainer/crm/` so it builds/deploys again.
- Analysis of the live minified bundle (`index-CxughD2e.js`) confirmed:
  - **Gate:** reads `register` query param; form is revealed only when `?register=open`.
  - **Agreement:** long Spanish contract (6 sections: Objeto/Objetivo, Estructura de Compensación, Responsabilidades y Filtros, Logística de Equipos, NDA, Aceptación y Arranque) + an acceptance checkbox with exact label **"Acepto los términos de esta alianza comercial, la estructura de pagos de ByP Solutions y las polítiques de confidencialidad aquí descritas."**
  - **Signature:** a custom canvas component (`onSignatureChange` callback, 400×160) producing a data URL (standard `canvas.toDataURL()` pattern).
  - **Stack:** React 19, framer-motion, `@supabase/supabase-js`.
- Decision (user-confirmed): the form **inserts into the `recruiters` table only** (no Supabase Auth user creation). This mirrors `recruitment-admin/lib/supabase.ts` `createRecruiter`.

## Stack & conventions (match existing siblings)

- **Vite + React + TypeScript** (same as `recruitment-admin` and `apply`).
- Reuse the **exact Supabase client pattern** from the siblings:
  - `const supabaseUrl = import.meta.env.VITE_SUPABASE_URL`
  - `const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY`
  - `export const HAS_SUPABASE = Boolean(supabaseUrl && supabaseAnonKey)`
  - `export const supabase = HAS_SUPABASE ? createClient(supabaseUrl, supabaseAnonKey) : null`
- Entry: `crm/index.html` must point to `./main.tsx` (NOT the stale `/src/crm/main.tsx`). Mount into `<div id="crm-root">`.
- Keep `?register=open` gating. Without it, render a simple "Acceso no autorizado / enlace inválido" message.
- Optionally add framer-motion for the reveal animation (already a dependency in the live build; add to `package.json` if not present).

## Files to create / modify

1. **`aitrainer/crm/index.html`** (overwrite stale placeholder)
   - Title `CRM Reclutadores | ByP Solutions`, `<div id="crm-root">`, `<script type="module" src="./main.tsx">`.

2. **`aitrainer/crm/package.json`** (new)
   - `name: "crm"`, `private: true`, `type: "module"`.
   - `scripts`: `dev` (vite), `build` (`tsc -b && vite build`), `preview`.
   - `dependencies`: `react`, `react-dom`, `@supabase/supabase-js`, `framer-motion`.
   - `devDependencies`: `vite`, `@vitejs/plugin-react`, `typescript`, `@types/react`, `@types/react-dom`.

3. **`aitrainer/crm/tsconfig.json`** + **`tsconfig.node.json`** (new) — mirror sibling Vite React TS config (target ES2020, `jsx: react-jsx`, `moduleResolution: bundler`, `strict: true`).

4. **`aitrainer/crm/vite.config.ts`** (new) — `@vitejs/plugin-react`, `base: "/aitrainer/crm/"` so the built assets resolve under the deployed path. Output to `dist/`.

5. **`aitrainer/crm/.env.example`** (new) — document `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` (same project as the other apps). Note: `.env` is git-ignored; do not commit secrets.

6. **`aitrainer/crm/src/lib/supabase.ts`** (new) — copy the client-init pattern from `recruitment-admin/lib/supabase.ts` (top of file through `createClient`). Keep it minimal (URL/key + `supabase` export + `HAS_SUPABASE`).

7. **`aitrainer/crm/src/lib/recruiters.ts`** (new) — `submitRecruiter(payload)`:
   - Guard `if (!supabase) throw new Error("Supabase not configured")`.
   - `const id = crypto.randomUUID();`
   - `await supabase.from("recruiters").insert({ id, ...payload }).select("*").single();`
   - Payload includes the form fields below + `agreement_accepted: true` + `signature_url` + `created_at: new Date().toISOString()`. (Matches `recruiters` columns used elsewhere: `full_name, email, team_capacity, role` — extend the table with the new columns; see Migration note.)

8. **`aitrainer/crm/src/components/SignaturePad.tsx`** (new) — canvas 400×160, pointer/touch drawing, `Clear` button, `onChange(dataUrl: string | null)` emitting `canvas.toDataURL("image/png")`. Reuse the structure of the signature capture in `apply/App.tsx` (pointer events + `toBlob`/`toDataURL`).

9. **`aitrainer/crm/src/App.tsx`** (new) — the main component:
   - Read gate: `const params = new URLSearchParams(window.location.search); const open = params.get("register") === "open";`. If `!open`, render unauthorized message and return.
   - States: form fields, `agreementAccepted` (checkbox), `signature` (data URL), `submitting`, `submitted`, `error`.
   - Render order:
     1. **Agreement panel** — the 6-section Spanish contract text (reproduce the sections found in the live bundle: Objeto y Objetivo; Estructura de Compensación — Salario Base $200, Bono por Agente $15, Bono de Excelencia $0.15/h, Bono de Célula Élite $50; Responsabilidades y Filtros; Logística de Equipos; Acuerdo de Confidencialidad (NDA); Aceptación y Arranque).
     2. **Acceptance checkbox** — exact label text above; `disabled` submit until checked.
     3. **Form fields** (at minimum, and extend as the live form had): `full_name` (Nombre completo, required), `email`, `phone`/`whatsapp`, `id_number` (cédula), `team_capacity` (default 20), `role` (default `"recruiter"`), payment fields (bank/account or PayPal/wallet), `address`. NOTE: the full field list lives in the truncated tail of the minified bundle and could not be enumerated verbatim; implement the confirmed fields and keep the field set easily extensible. Flag this to the user after implementation.
     4. **SignaturePad** — "Firma Digital" label + `<SignaturePad onChange={setSignature} width={400} height={160} />`. Require non-empty before submit.
     5. **Submit button** — `onSubmit` calls `submitRecruiter`, shows success ("Solicitud enviada") or error.
   - Use framer-motion `AnimatePresence`/fade for reveal if desired (optional, keep parity with live look).

10. **`aitrainer/crm/src/main.tsx`** (new) — `createRoot(document.getElementById("crm-root")).render(<StrictMode><App/></StrictMode>)`.

11. **`aitrainer/crm/src/crm.css`** (new) — minimal styling (pastel bg, slate text, rounded cards) to match the existing `bg-pastel-bg` theme already used by `recruitment-admin`/`apply`.

## Data flow (confirmed)

`URL ?register=open` → render form → recruiter fills agreement + fields + draws signature → `submitRecruiter()` → `supabase.from("recruiters").insert({ id: uuid, full_name, email, ..., agreement_accepted:true, signature_url, created_at })` → success/error UI.

No Supabase Auth user is created (per user decision). The recruiter appears in the `recruiters` table and is then manageable from `recruitment-admin` (same table already used by `RecruiterManager`).

## Migration / schema note

The `recruiters` table currently has `id, full_name, email, team_capacity, role, created_at` (see `recruitment-admin/lib/supabase.ts`). The new form needs additional columns: `phone`, `id_number`, `address`, `payment_info` (jsonb or text), `agreement_accepted` (bool, default false), `signature_url` (text), `agreement_text_version` (text/int optional). Either:
- (a) add these columns via a Supabase migration / SQL in the dashboard, or
- (b) store the extra agreement+signature data in a new table `recruiter_agreements` keyed by `recruiter_id`.
The plan assumes approach (a) with nullable columns so existing admin code keeps working. Confirm column additions with the DB owner before deploy.

## Validation

1. `cd aitrainer/crm && npm install` then `npm run build` — must succeed (no TS errors).
2. `npm run dev`, open `http://localhost:5173/?register=open` → form renders.
3. Open without `?register=open` → unauthorized message shown, no form.
4. Try submit with unchecked agreement or empty signature → blocked with inline error.
5. Fill all fields + checkbox + signature → submit → row appears in Supabase `recruiters` table with `agreement_accepted=true` and `signature_url` populated.
6. `npm run preview` of the `dist/` build and verify assets load under `/aitrainer/crm/` base.

## Risks / open questions

- **Field set incomplete:** The exact full field list of the live form is in the truncated tail of the minified bundle (line 85) and could not be read verbatim. Implement the confirmed fields + signature + agreement; after building, compare against the live form and extend. The user should provide the live form's field list if exact parity is required.
- **Supabase env:** `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY` must be the same project as the other apps; supply via `.env` (git-ignored). RLS on `recruiters` must permit anon `insert` for this public form (the live form already did this — verify policy).
- **Schema additions:** Extra columns must be added to `recruiters` (or a companion table) before deploy; coordinate with DB owner.
- **Signature storage:** stored as a data URL string in `signature_url` (text). If a Storage bucket is preferred, mirror `apply`'s `saveDigitalSignature` (uploads PNG to `signatures` bucket). Default to text column for simplicity unless user prefers Storage.

## Out of scope

- Recruiter login/Auth accounts (per decision).
- Admin UI changes (existing `recruitment-admin` already lists/manages `recruiters`).
- Backfilling the stale placeholder's missing `src/crm/main.tsx` into any other path.
