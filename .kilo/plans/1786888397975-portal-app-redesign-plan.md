# Plan: Modern SaaS UI Overhaul for portal-app

## Current state
- `portal-app/src/App.tsx` already has login, dashboard, pool, and active leads views.
- Navigation is split: desktop sidebar + mobile bottom nav exists.
- UI already uses slate/rose palette, but still lacks premium polish: no skeleton loaders, no bento-grid KPIs, no quick actions, no lead pipeline states, no leaderboard, no Magic UI background, and login submit button lacks integrated loading state.

## Goal
Transform the current functional portal into a modern SaaS-first UI while preserving all existing Supabase flows, aileads logic, 5-lead cap, cid filtering, and `Sup_URL` affiliate link behavior.

## Decisions to implement

### 1. Login page polish
- Keep current split layout: mobile centered card, desktop 50/50 with brand panel.
- Add an animated subtle background in the brand panel: CSS-only animated gradient or mesh; do not add new runtime dependencies unless already present.
- Add submit button loading state: disable button and show inline spinner during `login()` / `resetPasswordForEmail()`, without full-screen blocking.

### 2. App shell
- Keep desktop sidebar and mobile bottom nav.
- Add collapsible sidebar toggle for desktop only, using local UI state; keep bottom nav hidden on desktop.

### 3. Loading states
- Replace global section spinners with skeleton cards that mimic lead card shape:
  - 3-pulse skeleton rows for pool/active leads.
  - 2-pulse skeleton rows for dashboard profile card.
- Keep spinners only for tiny inline actions if needed.

### 4. Dashboard bento grid
- Add a 2x2 responsive bento grid above the profile/affiliate card:
  - KPI 1: Active leads count (from `aileads` where `claimed_by = user.id` and not registered).
  - KPI 2: Daily claimed count (claims created today).
  - KPI 3: Conversion rate = claimed leads that have matching `recruits.cid`.
  - KPI 4: Pending contact = active leads with no status or old `claimed_at`.
- Fetch via lightweight Supabase counts on mount and on section focus.

### 5. Quick actions on active leads
- Each active lead card gets two icon buttons:
  - WhatsApp deep link: `https://wa.me/{phone_number}?text=...`
  - Email: `mailto:{email}` with prefilled subject.
- Use small ghost buttons with slate/rose styling; keep mobile tap targets >= 44px.

### 6. Lead pipeline mini-states
- Add a lightweight status field on the recruiter-side view only:
  - States: `pending` | `contacted` | `registering` | `completed` | `no_response`
- Store in a new local state map keyed by lead id; do NOT write back to Supabase yet unless requested.
- Visual pill badge with semantic colors:
  - pending = slate
  - contacted = amber
  - registering = blue
  - completed = emerald
  - no_response = red
- Add a small status dropdown/cycle button on each active lead card.

### 7. Leaderboard widget
- Desktop: small card in sidebar footer showing top 3 recruiters by conversion count this week.
- Mobile: accessible via a new top tab "Ranking" or as a card inside Panel.
- Data source: aggregate `recruits` joined with `recruiters.full_name` grouped by `recruiter_id`, count distinct converted leads, filter last 7 days.
- Anonymous fallback if `full_name` missing: show initials or "Recrutador X".

### 8. Empty states
- Keep existing `EmptyState` component.
- Apply it to pool, active leads, and new leaderboard when no data.

## Files to modify
- `portal-app/src/App.tsx`
- `portal-app/src/styles.css`
- `portal-app/src/data/materials.ts` (optional, only if materials need restructuring)

## Validation
- Build passes with `npm run build:portal-app`.
- Full build passes with `npm run build`.
- Manual checks:
  - Login submit shows button spinner and does not double-submit.
  - Mobile bottom nav works; desktop sidebar is visible and scrollable.
  - KPIs update when leads are claimed/registered.
  - WhatsApp/mailto buttons open correct apps.
  - Status badges update visually and do not affect backend data.
  - Leaderboard renders top 3 and handles empty state.

## Rollout
- Single commit after implementation.
- No database migration required for these UI-only changes.
- Keep all existing Supabase auth and aileads logic intact.

## Open questions
None. Proceed with implementation.
