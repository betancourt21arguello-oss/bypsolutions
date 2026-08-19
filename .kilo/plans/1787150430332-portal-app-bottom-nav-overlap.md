# portal-app: bottom-nav overlaps mobile content

## Problem
On mobile (≤1023px), the fixed bottom navigation (`.bottom-nav`, `styles.css:1165`) floats over the
content instead of sitting above it with reserved space. The last items of each section get hidden
behind the nav bar.

The bottom-nav is correctly `position: fixed; z-index: 50` (it *is* "on top"), so the nav is not the
problem — the missing space reservation is. The CSS already intends to reserve that space:

- `styles.css:1122` (inside `@media (max-width:1023px)`):
  `.main { padding: 20px 16px calc(118px + env(safe-area-inset-bottom)); }`
- `styles.css:562` (desktop): `.main { padding: 30px 36px 110px; ... }`

But the actual `<main>` element in `App.tsx:364` is
`<main className="relative min-h-screen">` and **never carries the `.main` class**. A grep of `src`
confirms `.main` is referenced in CSS only, never in markup. As a result the bottom padding that
would clear the fixed nav is dead CSS and the content scrolls underneath the nav.

## Root cause
Dead/orphaned `.main` selector: the bottom-space reservation for the fixed nav is defined on a class
that is not present on the real element, so no space is reserved → nav covers content.

## Fix
Apply the bottom space reservation to the real `<main>` element on mobile only. Keep it scoped to the
existing `@media (max-width: 1023px)` block so desktop is untouched.

Recommended minimal change (CSS-only, no App.tsx edit, no desktop impact):

In `src/styles.css`, inside the `@media (max-width: 1023px)` block, replace the unused
`.main { padding: 20px 16px calc(118px + env(safe-area-inset-bottom)); }` (line 1122) with a rule
that targets the actual element and only sets the bottom padding:

```css
main { padding-bottom: calc(118px + env(safe-area-inset-bottom)); }
```

Rationale:
- The inner content wrapper (`<div className="max-w-5xl mx-auto px-4 py-6">`) already supplies the
  left/right/top padding, so only `padding-bottom` is needed to clear the nav.
- `118px` (nav height ≈ 68px + 14px offset ≈ 82px from bottom) leaves a safe buffer; `env(safe-area-inset-bottom)`
  handles iOS home-indicator/PWA safe area (already used by `.bottom-nav` at line 1171 and `.main` at 1122).
- Scoped to the mobile media query, so the `lg` desktop layout (no bottom-nav) is unaffected.

Alternative if a bare-tag selector is undesirable: add a class (e.g. `main-content`) to the `<main>`
element in `App.tsx:364` and target `.main-content` with the same mobile-only `padding-bottom`. Both
achieve the same result; the bare `main` selector is the smallest diff.

## Edge cases to verify
- **Tall content (scrolling):** with `padding-bottom` on `<main>` (min-height:100vh), the document
  extends so the last item can scroll fully above the fixed nav. Confirm on the Materials and
  Leaderboard sections (longest lists).
- **Short content:** main is ≥ viewport height; bottom padding keeps the last card clear of the nav.
- **Login screen:** no `.bottom-nav` is rendered when unauthenticated (`App.tsx:294`), so no change.
- **PWA install banner (`styles.css:1240`):** it is `position: fixed; z-index: 70` at the SAME
  `bottom: calc(14px + ...)` as the bottom-nav, so while it is visible it overlaps the nav. This is a
  separate pre-existing overlap, not the reported bug; note it but do not block this fix on it.

## Validation
1. `npm run build:portal-app` (repo-root `vite.portal-app.config.ts`) to confirm the CSS compiles.
2. Manually test in a ≈360px mobile viewport (DevTools device toolbar) and, if possible, the installed
   PWA on a phone:
   - Switch through all nav sections; the bottom bar stays fixed/on top.
   - Scroll to the bottom of each section; the last card/row is fully visible above the nav (not cut off).
   - On iOS, confirm content clears the home indicator via the safe-area inset.
