# Portal-app: 100% responsive hardening (no horizontal overflow)

## Context
The portal-app renders with a **hybrid layout system**:
- **Shell** (authenticated) uses Tailwind utilities: `grid grid-cols-1 md:grid-cols-[auto_1fr]`, sidebar `hidden md:flex`, topbar/bottom-nav `md:hidden`, and content wrapped in `max-w-5xl mx-auto px-4`. Tailwind `md` = **768px**.
- **Inner components** (`.dash-cols`, `.kpis`, `.panel`, `.podium`, `.mat-*`, `.aff-*`, `.lead`, `.rank-row`) use **custom CSS** whose responsive collapse only triggers at `@media (max-width: 1023px)` — a **different breakpoint** (1023 vs 768).

This mismatch means there is no single, consistent breakpoint. On certain widths the shell shows the desktop 2-column grid while inner rules assume mobile (or vice-versa), and some flex/grid text wrappers rely on `min-width: 0` ancestors that may be missing — the classic cause of "content wider than the screen." `body { overflow-x: hidden }` currently masks the symptom but clips content instead of fixing it.

Goal (user-confirmed scope = **Targeted hardening**): make the app reflow to fit any viewport width with **no horizontal scroll / no clipped content**, keeping the current design and systems. Vertical "fit the screen" is treated as out of scope unless requested.

## Decisions
- **One breakpoint at 1024px (Tailwind `lg`).** Align the authenticated shell from `md` (768) → `lg` (1024) so it matches the inner custom CSS `1023px` rule. Result: `≤1023` = mobile layout (no sidebar, collapsed inner, bottom-nav); `≥1024` = desktop (sidebar + 4-col kpis / 2-col dash-cols). Tablet 768–1023 gets a clean single-column layout.
- **Fix root causes, not just hide overflow.** Add `min-width: 0` / `flex-shrink: 0` guards so text containers can shrink; keep `overflow-x: hidden` only as a safety net.
- **Login screen left on `md`** (its split at 768 is fine and independent) — optional to also bump to `lg` for consistency, not required.

## Implementation tasks (in `portal-app/src`)

### 1. Align shell breakpoint `md` → `lg` (App.tsx)
Change these Tailwind classes on the **authenticated** shell only:
- L277: `grid grid-cols-1 md:grid-cols-[auto_1fr]` → `lg:grid-cols-[auto_1fr]`
- L278: `sidebar hidden md:flex` → `hidden lg:flex`
- L338: `topbar md:hidden` → `lg:hidden`
- L371: `bottom-nav md:hidden` → `lg:hidden`

(Login L431/L608 `md:` unchanged unless consistency is desired.)

### 2. Flex/grid shrink hardening (`styles.css`)
- `.dash-cols > * { min-width: 0; }` — grid children must be allowed to shrink.
- `.panel { min-width: 0; }` (already a child in `.dash-cols`/`.kpis` contexts).
- `.lead .btn-ghost { flex-shrink: 0; }` so action buttons keep size and `.meta` (already `min-width:0`) absorbs the rest.
- `.rank-row .pts { flex-shrink: 0; }` (pair with existing `.rank-row .meta { min-width:0 }`).
- `.matcard-top` title/description block: add `min-width: 0` to the text column (icon already `flex-shrink:0`).
- Defensive: `img { max-width: 100%; }` (logo + any future images) so media never forces width.
- `.podium { flex-wrap: wrap; }` (safety for ultra-narrow; pods already `flex:1; max-width:130px`).

### 3. Small-screen safety breakpoint (`styles.css`)
Add inside/after the existing `@media (max-width: 1023px)` block (or a new one):
- `@media (max-width: 540px) { .kpis { grid-template-columns: 1fr; } }` — 1-column KPIs on tiny phones (currently 2-col at ≤1023).
- Keep existing `@media (max-width: 380px)` login tweaks.

### 4. Leave as-is
- `body { overflow-x: hidden }` stays as a net (not the fix).
- Dead `.main` / `#app` custom CSS (unused; JSX uses Tailwind `main`) — leave; optional cleanup later.

## Files to change
- `portal-app/src/App.tsx` (4 class changes in authenticated shell).
- `portal-app/src/styles.css` (shrink guards + 1 small breakpoint).

## Validation
1. `npm run build:portal-app` (repo-root `vite.portal-app.config.ts`) builds clean.
2. Browser / Chrome DevTools device toolbar at widths **320, 360, 414, 768, 834, 1024, 1280, 1440**:
   - Assert no horizontal scrollbar: `document.documentElement.scrollWidth <= window.innerWidth`.
   - Visually confirm no clipped/cut-off content in every section (Dashboard with team + ranking, Leads/pool, Leaderboard podium, Materials).
   - Specifically re-test the view(s) that exhibited overflow.
3. Manual interaction: collapse/expand sidebar at ≥1024; confirm bottom-nav only at ≤1023; confirm KPI/dash-cols/podium reflow correctly across the breakpoints above.

## Risks
- Bumping the shell to `lg` hides the sidebar on tablets 768–1023 (intended; they get the mobile single-column layout). Verify this is acceptable UX.
- `min-width: 0` changes are additive/low-risk but should be checked so no element unexpectedly collapses to zero width (text should ellipsis, not vanish).

## Open questions
- Vertical "fit exactly within the screen" (no vertical scroll / everything visible at once) is **out of scope** unless you want it — currently only horizontal overflow is addressed.
- Whether to also align the Login screen breakpoint to `lg` for full consistency (optional).
