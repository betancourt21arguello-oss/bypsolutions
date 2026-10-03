# Apply Form Redesign Plan

## Objective
Redesign `aitrainer/apply/` into a 5-step mobile-first candidate application flow for "Entrenador de Visión Robótica e IA" with silent Supabase registration, device EXIF validation, NDA acceptance, personal data collection, HEXACO integrity test, and digital signature. Remove all CV parsing logic.

## Current State (Broken)
- `supabaseClient.ts` is corrupted: contains a 1932-line React component instead of Supabase client helpers.
- `App.tsx` is a 1465-line monolith with old 4-step flow (Hard Gates, Profile, Logistics, Commitment) + CV parsing via pdfjs/mammoth.
- `types.ts` has mixed old/new types.
- No `package.json` in `aitrainer/apply/`; dependencies are hoisted to root.
- Missing dependencies for new features: `exif-js`, `react-signature-canvas`.

## New Flow (5 Steps)
1. **Step 0 — Device Disclaimer & EXIF Validation**
   - Show disclaimer: "Este formulario debe ser llenado desde el dispositivo que usarás para el trabajo."
   - Ask: "¿Estás ingresando desde el dispositivo que usarás para el trabajo?" (Sí/No)
   - If No → render closing message and stop.
   - If Yes → dropdown: iPhone 12+, Samsung S22+, Pixel 6+, "No estoy ingresando desde el dispositivo adecuado".
   - Live photo capture: `<input type="file" accept="image/*" capture="environment">` — photo of ID card.
   - Read EXIF frontend; validate model against allowlist.
   - If invalid → close form with message.
   - If valid → upload photo to Supabase Storage (`applications` bucket), store URL, advance.

2. **Step 1 — NDA / Terms Acceptance**
   - Modern, minimalist, mobile-first UI (iPhone 12+/S22+/Pixel 6+ optimized).
   - Display full NDA text (provided in spec).
   - Checkbox: "He leído, entiendo y acepto los Términos y Condiciones, el Acuerdo de Confidencialidad (NDA) y las políticas de pago basadas en calidad establecidas por ByP Solutions y Empowerlink BPO."
   - Must check to continue.

3. **Step 2 — Personal Data Form**
   - Full name
   - Cédula de Identidad
   - Número de WhatsApp (+58 validation)
   - Correo Electrónico
   - Dirección Exacta with Google Maps Autocomplete (save address string + lat/lng)
   - Tipo de Entorno: radio buttons "Entorno Doméstico (Casa)" / "Entorno Comercial/Negocio"
   - If Comercial → show "Nombre y Rubro del Negocio"
   - Referido por (optional)

4. **Step 3 — Integrity Test (HEXACO)**
   - 10 questions, 1–5 Likert scale.
   - Attention check at position 6: "Para confirmar que estás leyendo las instrucciones detenidamente, selecciona la opción 'En desacuerdo' (opción 2) para esta pregunta."
   - Track start time; reject if total duration < 35s.
   - Scoring:
     - P2, P6, P9 positive: 1=1pt, 5=5pts.
     - P1, P3, P4, P5, P7, P8, P10 negative (inverted): 1=5pts, 2=4pts, 3=3pts, 4=2pts, 5=1pt.
     - Max 50 pts. Pass ≥ 38.
     - Red flags: 4 or 5 on P1, P3, P5, P7 → auto-reject.
     - Attention check wrong → auto-reject.

5. **Step 4 — Digital Signature**
   - Canvas signature pad.
   - Upload PNG to Supabase Storage bucket `signatures`.
   - Collect timestamp, IP address (from Supabase or frontend), user-agent.

## Silent Registration (Step 0 → Step 1 transition)
- When advancing from Step 0 to Step 1, attempt silent Supabase Auth registration using the email collected later (or collect email early).
- `supabase.auth.admin.getUserByEmail(email)` to check existence.
- If not found → `supabase.auth.signUp(email, tempPassword)` + insert into `profiles` table.
- If found → alert: "Ya existe una cuenta con este correo. Intenta con otro correo o contacta a tu reclutador."
- Do NOT block navigation; just warn. Form submit will still validate.

## Supabase Schema Requirements
- `profiles` table: `id (uuid, auth.uid)`, `email`, `full_name`, `device_type`, `phone_model`, `onboarding_step`, `created_at`.
- `recruits` table: all form fields + `status` (`new` | `rejected` | `pending_review`), `score_test`, `signature_url`, `ip_address`, `user_agent`, `rejection_reason`, `phone_model`, `device_photo_url`, `created_at`.
- Storage bucket: `signatures` (public) + `applications` (for device photo).

## Implementation Order (Strict)

### Phase 1: Backend (types + supabase client)
1. **Restore `supabaseClient.ts`** — Replace corrupted content with real Supabase module exporting:
   - `supabase` client instance
   - `HAS_SUPABASE` boolean
   - `uploadFileToSupabase(bucket, path, file)`
   - `signIn(email, password)`
   - `getSession()`
   - `registerUser(email, password)` → silent signup
   - `saveUserProfile(profile)`
   - `saveApplication(payload, files)` → insert into `recruits`
   - `calculateIntegrityScore(responses)` → `{ score, passed, flags }`
   - `validateDeviceModel(model)` → `'valid' | 'invalid' | 'unknown'`
   - `readExifData(file)` → `{ model, Make, ... }`
   - `checkConnectionType(type)` → boolean (only "Fibra Óptica" passes)
   - `saveDigitalSignature(blob)` → upload to `signatures` bucket
   - `updateApplicationStatus(id, status, reason)`

2. **Update `types.ts`** — Clean types for new flow:
   - `FormState` interface matching Step 2–4 fields.
   - `IntegrityTestState` interface.
   - `ALLOWED_DEVICE_MODELS` constant.
   - `INTEGRITY_TEST_QUESTIONS` array.
   - Remove old `role_type`, `category_id`, `job_type`, `tools`, `portfolio_url`, etc.

3. **Add missing dependencies** — Install `exif-js` and `react-signature-canvas` (or implement lightweight alternatives).

### Phase 2: Static UI (Personal Data + HEXACO)
1. **Rewrite `App.tsx`** — New 5-step component:
   - Remove all CV parsing code (pdfjs, mammoth, extractCvText, parseCvText, startParse, Dropzone for CV, fast-track UI).
   - Remove old Step 0 (device_type/connection_type selects), old Step 1 (profile with CV), old Step 2 (logistics), old Step 3 (commitment/payment).
   - Implement Step 0 (disclaimer + EXIF), Step 1 (NDA), Step 2 (personal data), Step 3 (HEXACO), Step 4 (signature).
   - Mobile-first layout: single column, large touch targets, minimal horizontal padding.

2. **Update `apply.css`** — Add styles for:
   - NDA scrollable text block.
   - Likert scale buttons (1–5) large enough for thumbs.
   - Signature canvas container.
   - EXIF camera capture button.
   - Closing/thank-you screen for device rejection.

### Phase 3: Hardware Components (EXIF + Signature)
1. **EXIF Camera Component** — `<input type="file" accept="image/*" capture="environment">` + `exif-js` reader.
   - Preview captured photo.
   - Show detected model or fallback message.
   - Block advance if model invalid.

2. **Signature Canvas Component** — Use `react-signature-canvas` or custom `<canvas>`.
   - Clear / Confirm buttons.
   - Upload to `signatures` bucket on confirm.
   - Pass public URL to parent form state.

## Risks & Mitigations
- **Circular imports**: `supabaseClient.ts` currently imports itself. Must be fixed before any other file imports it.
- **Missing package.json in apply/**: Dependencies are hoisted. Ensure new deps (`exif-js`, `react-signature-canvas`) are added to root `package.json`.
- **Google Maps Autocomplete**: Requires API key. Use a simple text input with `places` library or just a plain input if key is unavailable. Plan should flag this as a decision point.
- **EXIF on iOS**: Safari may strip EXIF from camera photos. Fallback to manual dropdown selection if EXIF unreadable.
- **react-signature-canvas peer deps**: Verify compatibility with React 19.

## Validation
- `npm run build` (root) must succeed.
- `npm run dev` and manually test each step on mobile viewport (375px–390px width).
- Verify Supabase inserts in `recruits` and `profiles` tables.
- Verify signature uploads to `signatures` bucket.
- Verify EXIF rejection flow closes form correctly.

## Open Questions
1. Should the email be collected in Step 0 (for silent registration) or Step 2 (personal data)? **Recommendation**: collect in Step 2 to reduce early friction; register silently when advancing from Step 2 to Step 3.
2. Google Maps Autocomplete API key available? If not, use plain text input with lat/lng fallback via a simple map picker or manual entry.
3. `react-signature-canvas` vs custom canvas? Recommendation: custom lightweight canvas to avoid dependency issues with React 19, unless team prefers the library.
