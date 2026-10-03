# Plan: Fixes for `aitrainer/entrena-la-ia-hoy` integration

## Context
After integrating `entrena-la-ia-hoy` into the root build, three issues remain:
1. `Sheet.tsx` iframe is blocked by `X-Frame-Options: deny` on the target page.
2. No favicon is set (inline SVG exists but a proper `.ico` is preferred).
3. `dist/aitrainer/entrena-la-ia-hoy/_redirects` is missing a SPA fallback rule for the app's own routes.
4. Branding uses a local SVG (`Reticle`) instead of the official external logo.

## Decisions
- **Sheet iframe**: Remove the iframe entirely. Keep the modal with a friendly fallback message and the "ABRIR EN PESTAÑA" external-link button.
- **Favicon**: Replace the inline SVG in `index.html` with `<link rel="icon" href="./favicon.ico">`. Copy root `favicon.ico` into the app's dist output via `copy-for-deploy.js`.
- **Logo**: Replace the `Reticle` SVG + text brand in `TopBar.tsx` with an `<img>` pointing to `https://bypsolutionsbpo.com/img/logo.png`. Remove the now-unused `Reticle` import.
- **SPA redirect**: Add `/aitrainer/entrena-la-ia-hoy/* /aitrainer/entrena-la-ia-hoy/index.html 200` to `_redirects` before the catch-all `/*` rule.

## Tasks

### 1. Fix `Sheet.tsx` — remove blocked iframe
- Remove the `<iframe src={DOSSIER_URL} ... />` block.
- Replace with a centered message block explaining that the dossier opens in a new tab.
- Keep the "ABRIR EN PESTAÑA" link button functional (it already works).

### 2. Fix `index.html` — use local favicon
- Replace the inline `<link rel="icon" ... data:image/svg+xml ...>` with:
  ```html
  <link rel="icon" href="./favicon.ico" />
  ```

### 3. Fix `TopBar.tsx` — use external logo
- Replace `<Reticle />` + text brand with:
  ```tsx
  <img
    src="https://bypsolutionsbpo.com/img/logo.png"
    alt="ByP Solutions"
    className="size-8 sm:size-9 object-contain"
  />
  ```
- Remove the `Reticle` import.
- Remove the "OPERADORES IA · VENEZUELA" sub-text if the logo image carries the full brand; otherwise keep it. *(Decision: keep sub-text as a small mono tag next to the logo, since the image may not include the tagline.)*

### 4. Update `copy-for-deploy.js` — copy favicon
- Add a new entry:
  ```js
  ["favicon.ico", "dist/aitrainer/entrena-la-ia-hoy/favicon.ico"],
  ```
- Place it in the existing copy loop or as a dedicated small block before the `console.log`.

### 5. Fix `_redirects` — add SPA fallback
- Insert before the `/*` catch-all rule:
  ```
  # ---------- AITRAINER - ENTRENA LA IA HOY ----------
  /aitrainer/entrena-la-ia-hoy/* /aitrainer/entrena-la-ia-hoy/index.html 200
  ```

### 6. Optional cleanup
- `Reticle` is now unused outside `ui.tsx`. Leave it exported in case other apps import it, or remove it if confirmed unused repo-wide. *(Decision: leave it — it is a generic UI primitive and removal is out of scope for this fix.)*

## Validation
1. Run `npm run build:entrena-la-ia-hoy` and confirm:
   - `dist/aitrainer/entrena-la-ia-hoy/index.html` contains `<link rel="icon" href="./favicon.ico">` and no inline SVG favicon.
   - `dist/aitrainer/entrena-la-ia-hoy/favicon.ico` is copied by `copy-for-deploy.js` (or exists after full build).
   - Built HTML references `https://bypsolutionsbpo.com/img/logo.png` in the TopBar.
   - Sheet component renders fallback text and external-link button, no iframe.
2. Run `npm run build` and confirm `copy-for-deploy.js` completes without errors.
3. Manually inspect `dist/aitrainer/entrena-la-ia-hoy/_redirects` to ensure the new rule is present and ordered correctly.
4. Open the deployed URL and verify:
   - Favicon loads in the browser tab.
   - Logo image loads in the top bar.
   - Dossier modal shows fallback text and the external-link button works.
   - Refreshing a deep path under `/aitrainer/entrena-la-ia-hoy/` serves the app's `index.html` (not the root one).

## Risks
- If `https://bypsolutionsbpo.com/img/logo.png` is slow or unavailable, the top bar will show a broken image. Mitigation: add an `onError` handler that hides the image or falls back to text.
- If the root `favicon.ico` is outdated, the deployed favicon will be stale. Mitigation: replace the root `favicon.ico` source file if a newer one is intended.
