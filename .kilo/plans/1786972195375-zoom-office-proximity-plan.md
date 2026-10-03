# Plan: Fix ZOOM office proximity + device model validation

## 1. Problem summary
- **ZOOM offices**: When the user selects Petare (Miranda), only Miranda offices are shown. Caracas (Distrito Capital) offices are hidden even though they are geographically closer. The same issue affects other metro/border municipalities.
- **Device models**: `ALLOWED_DEVICE_MODELS` in `types.ts` already lists newer models (iPhone 17, iPhone 17 Pro, iPhone 17 Pro Max, Samsung Galaxy S25, Google Pixel 9), but the runtime validator `validateDeviceModel()` in `supabaseClient.ts` does not include them. Selecting one of these models causes immediate rejection (`step="closed"`), so users perceive them as "not showing".
- **Deliverable**: After code changes, commit, build, and deploy.

## 2. Files to change
1. `aitrainer/apply/App.tsx` — improve `filteredZoomOffices` logic
2. `aitrainer/apply/supabaseClient.ts` — extend `validateDeviceModel` allowed list

## 3. Decisions

### 3a. ZOOM office proximity
- Add a `PROXIMITY_MAP` constant in `App.tsx` keyed by `estado|municipio`.
- For Greater Caracas metro municipalities in Miranda (`Sucre`, `Baruta`, `Chacao`, `El Hatillo`, `Guaicaipuro`), also include `Distrito Capital` offices.
- For Vargas (`La Guaira`, `Catia La Mar`, `Maiquetía`, `Caraballeda`, `Carayaca`), also include `Distrito Capital`.
- Fallback: if no proximity rule matches, keep current estado-only filter.
- Keep the existing same-state offices as the primary list; cross-state offices are appended after them so local options remain first.

### 3b. Device validation
- Extend the `allowed` array in `validateDeviceModel()` to include all models from `ALLOWED_DEVICE_MODELS`:
  - `iPhone 17`, `iPhone 17 Pro`, `iPhone 17 Pro Max`
  - `Samsung Galaxy S25`
  - `Google Pixel 9`

## 4. Implementation steps

### Step 1 — `aitrainer/apply/App.tsx`
- Add `PROXIMITY_MAP: Record<string, string[]>` before the `App` component.
- Replace the single-line `filteredZoomOffices` with logic that:
  1. Starts with same-estado offices.
  2. Appends offices from proximity estados if a rule matches the selected `estado + municipio`.
  3. If no `estado` selected yet, returns the full unfiltered list (unchanged).

### Step 2 — `aitrainer/apply/supabaseClient.ts`
- Add the missing device models to the `allowed` array inside `validateDeviceModel()`.

### Step 3 — Build & deploy
- Run `npm run build:apply` from repo root.
- Commit and push the changed files.

## 5. Validation
- Unit-level: selecting `Miranda / Sucre / Petare` should return Caracas offices in the dropdown.
- Unit-level: `validateDeviceModel("iPhone 17")` returns `"valid"`.
- Build completes without errors.
- Deploy via `git push origin main`.
