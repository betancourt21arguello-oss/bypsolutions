# portal-app: make bottom-nav opaque + flush to bottom

## Context
Two issues reported on mobile (≤1023px):

1. **Production still shows overlap.** The prior fix (reserving space under `<main>` via
   `main { padding-bottom: calc(118px + env(safe-area-inset-bottom)) }` at `src/styles.css:1122`)
   was never deployed. This repo deploys only through `git push origin main` → Cloudflare
   (no wrangler/CI). Production still serves the old, un-reserved layout, so the fixed nav
   covers content. The change must be committed + pushed to reach production.

2. **New requirements (this plan):** the bottom-nav is currently a *semi-transparent floating pill*
   (`background: color-mix(in srgb, var(--bg-2) 82%, transparent)` + `backdrop-filter: blur(20px)`
   at `src/styles.css:1174-1177`) sitting 14px off the bottom edges (`left/right/bottom: 14px`,
   `border-radius: 22px`). The user wants it:
   - **Opaque** (not see-through).
   - **Flush to the complete bottom** — no space/margin/padding below it, edge-to-edge.

User chose **full-width flush bar** (left:0, right:0, bottom:0, square corners, native-style),
confirmed via question.

## Changes (all in `src/styles.css`, inside `@media (max-width:1023px)`)

### 1. `.bottom-nav` (`styles.css:1165`) → opaque, flush, edge-to-edge
Replace the block with:
```css
  .bottom-nav {
    display: flex;
    position: fixed;
    z-index: 50;
    left: 0;
    right: 0;
    bottom: 0;
    padding: 8px 8px calc(8px + env(safe-area-inset-bottom));
    background: var(--bg-2);
    border-top: 1px solid var(--border-strong);
    border-radius: 0;
    box-shadow: 0 -2px 12px rgba(0,0,0,.18);
  }
  html[data-theme="light"] .bottom-nav { box-shadow: 0 -2px 12px rgba(15,23,42,.10); }
```
Rationale:
- Solid `var(--bg-2)` (same token the old 82% used) removes transparency; `backdrop-filter` deleted.
- `left/right/bottom: 0` + `border-radius: 0` pins it flush and edge-to-edge.
- `border-top` (not a full ring) gives a clean separator line; remove the floating pill border/ring.
- `env(safe-area-inset-bottom)` is kept **inside** the nav's own padding (so iOS home indicator /
  PWA safe area is padded within the bar, not as a gap below it). This honors "no space below the nav"
  while keeping buttons clear of the home indicator.
- Top shadow gives separation without the old bottom glow.

### 2. `main` bottom padding (`styles.css:1122`) → tighten to nav height
Keep the space reservation (essential so content clears the now-flush nav), but reduce the
over-large 118px buffer to match the nav's actual height (~68px) with a small safety margin:
```css
  main { padding-bottom: calc(80px + env(safe-area-inset-bottom)); }
```
(Leaving 118px also works but adds ~40px of dead whitespace at the bottom of every section.)
The nav already absorbs `env(safe-area-inset-bottom)` internally, so a single safe-area add here
is sufficient and avoids double-counting.

### 3. Out of scope (note only, do NOT block)
- `.pwa-install-banner` (`styles.css:1240`) is also a transparent floating pill at `z-index:70` over
  the same `bottom`. When visible it still overlaps the nav. Not requested; leaving as-is. If desired
  later, make it opaque and lift it above the nav (e.g. `bottom: calc(navHeight + safe-area)`).
- Desktop layout (`min-width:1024px`) has no bottom-nav; untouched.

## Validation
1. `npm run build:portal-app` (repo-root `vite.portal-app.config.ts`) — confirm CSS compiles.
2. Mobile (~360px) DevTools device toolbar:
   - Bottom bar is solid (no content showing through) and spans full width, flush to the bottom edge.
   - Switch through all nav sections; bar stays fixed/on top.
   - Scroll to the bottom of Materials and Leaderboard (longest lists); last card/row is fully visible
     above the bar (not cut off) with no excessive gap.
   - On iOS / installed PWA, content clears the home indicator via safe-area inset.
3. **Deploy to production:** commit the change and `git push origin main` (triggers Cloudflare).
   This is required for the fix to appear in production — the prior attempt never shipped.
