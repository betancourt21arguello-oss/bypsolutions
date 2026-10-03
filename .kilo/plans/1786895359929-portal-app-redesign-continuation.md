# Portal-App Redesign Continuation Plan

## Current State
- React app exists at `portal-app/` with Vite + Tailwind v4
- `prototipo.html` added as design reference (untracked)
- Login page: split layout on desktop, centered card on mobile ✓
- Backend features implemented: pool filtering, 5-lead cap, Sup_URL reading, expandable materials ✓
- Current design uses slate neutrals and rose CTAs ✓

## Goal
Apply the exact visual design from `prototipo.html` to the React app components to complete the redesign.

## Implementation Tasks

### 1. Update Login Page Styling
- Apply glass-morphism card styling from prototype
- Add aurora background effect (animated gradient blobs)
- Use exact spacing, typography, and input styling from prototype
- Add theme toggle (dark/light) support
- Add gradient brand panel on desktop right side

### 2. Redesign Dashboard Layout
- Replace 2x2 KPI grid with single-row 4-column layout on desktop
- Add delta indicators (up/down arrows with percentages) to KPIs
- Add affiliate link card with gradient border styling
- Replace user card + materials with two-column layout:
  - Left: "Mis leads activos" panel with lead rows
  - Right: "Top reclutadores" mini leaderboard
- Remove old user greeting card and materials from dashboard

### 3. Create Dashboard Preview Components
- Add `ActiveLeadsPreview` component showing 3-4 recent active leads
- Add `TopRecruitersPreview` component showing top 3 recruiters with progress bars
- Both components should match prototype styling (glass panels, avatars, chips)

### 4. Update Pool Section Design
- Apply prototype lead row styling (avatar circles, metadata, claim buttons)
- Add empty state with orb icon and gradient styling
- Use chip badges for lead status
- Match spacing and hover effects from prototype

### 5. Redesign Leaderboard Section
- Add podium component for top 3 recruiters (gold/silver/bronze)
- Add rank rows for positions 4+ with progress bars
- Highlight current user row
- Apply gradient avatars and bar charts from prototype

### 6. Update Materials Section
- Replace accordion with grid layout (3 columns desktop, 1 column mobile)
- Apply glass card styling with hover effects
- Use icon circles with category colors
- Add ghost buttons for actions

### 7. Add Global Styling
- Add aurora background animation CSS
- Add glass morphism utilities
- Add gradient text utility
- Add chip component styles
- Ensure dark/light theme support via data-theme attribute

### 8. Update Navigation
- Replace emoji icons with lucide-react icons in sidebar
- Style active nav items with gradient background
- Update bottom nav styling for mobile
- Ensure responsive breakpoints match prototype

## Files to Modify
- `portal-app/src/App.tsx` - main component updates
- `portal-app/src/styles.css` - add global styles and utilities
- `portal-app/src/main.jsx` - ensure CSS import

## Validation
- Run `npm run build` to verify no compilation errors
- Test responsive breakpoints (mobile 360px, tablet, desktop)
- Verify all sections render correctly with mock data
- Test login/logout flow
- Test pool claim functionality
- Test theme toggle

## Notes
- Keep existing functionality intact (Supabase auth, data fetching, claim logic)
- Use existing component structure where possible
- Maintain TypeScript types and interfaces
- Follow existing code conventions
