# Podio Payment & Streak Gamification Plan

## Goal
Align payment calculation with business rules and add visually stimulating gamification so agents want to reach 100h/month target.

---

## Current vs Required Behavior

| Scenario | Current | Required |
|----------|---------|----------|
| **< 100h, streak active** | $2.50/h | Show **projected** $2.50/h (on track) |
| **< 100h, no streak** | $2.00/h | Show $2.00/h + catch-up messaging |
| **≥ 100h, 4+ green weeks** | $2.50/h + $3.33 extra | $2.50/h + $3.33 extra ✓ |
| **≥ 100h, < 4 green weeks** | $2.50/h + $3.33 extra | **$2.50/h + $3.33 extra** (streaks don't gate payment) |

**Key insight**: Streaks are **visual progress indicators only**. Payment at 100h+ is always $250 base + $3.33 extra. Streaks help agents stay on track during the month.

---

## Files to Modify

### 1. `src/utils/tarifas.ts` - Core payment logic
- `calcPago()`: At 100h+, always use $2.50 base rate (remove `enRacha` check for metaAlcanzada)
- Keep $3.3344 extra rate for hours > 100

### 2. `src/utils/rachaDaily.ts` - Streak projection
- Add `proyectarVerdesMes()`: Calculate if agent will hit 4 green weeks by month-end
  - Input: `verdes` (completed), `semanaActual` trajectory, `semanasRestantesMes`
  - Output: `onTrack: boolean`, `verdesProyectados: number`, `mensaje: string`
- Update `computeRachaDaily()` return to include projection fields

### 3. `src/utils/neon.ts` - Visual level & projected rate
- `getNeonLevel()`: Add `projectedRate` field for <100h based on streak projection
- `getPago()`: Use corrected `calcPago` (already imports it)
- `getNextUnlock()`: Show projected unlock based on trajectory

### 4. `src/utils/compensation.ts` - Compensation display
- `getCompensationInfo()`: Use projected rate for <100h tier
- Update motivational copy to reference projection

### 5. `src/components/AgentProgressHero.tsx` - Main agent view
- **New**: Projected rate badge with trajectory indicator
- **New**: "On track / Off track" visual with animated progress ring
- **New**: Milestone confetti at 25h, 50h, 75h, 100h
- **New**: Streak fire animation when week closes green
- Enhance weekly progress bar with trajectory forecast

### 6. `src/components/RachaResumen.tsx` - Team overview
- **New**: Team "on track" percentage ring
- **New**: Projected green weeks per agent mini-chart
- Highlight agents who can still recover

### 7. `src/components/RobotAvatar.tsx` - Robot states
- **New**: "Charging" state (off track), "Firing" state (on track), "Supernova" (100h+)
- Particle effects for streak milestones

### 8. `src/utils/confetti.ts` (new) - Celebration system
- Milestone bursts: 25h, 50h, 75h, 100h, each extra 10h
- Streak week completion: green fire particles
- Monthly target: golden supernova

---

## Implementation Order

1. **Core logic fixes** (tarifas.ts, rachaDaily.ts) - ensures correct calculations
2. **Projection utilities** (neon.ts, compensation.ts) - projected rates for UI
3. **RobotAvatar enhancements** - visual state machine
4. **Confetti/milestone system** - reusable celebration
5. **AgentProgressHero** - main view with projected rate, trajectory ring, milestones
6. **RachaResumen** - team projection overview
7. **Integration testing** - verify all flows

---

## Visual Gamification Details

### Projected Rate Display (< 100h)
```
┌─────────────────────────────────────┐
│  🎯 PROYECTADO: $2.50/h (EN META)   │  ← Green glow, pulsing
│  ████████░░ 72% → 4 verdes          │  ← Trajectory ring
│  3 verdes ✓ | Sem 4: 18/25h ⚡      │  ← Week breakdown
└─────────────────────────────────────┘
```

### Off Track Display
```
┌─────────────────────────────────────┐
│  ⚠️ PROYECTADO: $2.00/h (FUERA META)│  ← Amber pulse
│  ████░░░░░░ 40% → 2 verdes          │
│  1 verde ✓ | Sem 2: 12/25h 🔴      │
│  Necesitas: 25h esta sem + 25h sig │  ← Catch-up plan
└─────────────────────────────────────┘
```

### 100h+ Achievement
```
🏆 META ALCANZADA - ROBOT SUPERNOVA
$250 base + $3.33/h extra
[Confetti burst] [Robot golden glow] [Share button]
```

---

## Edge Cases

1. **Mid-month joiners**: Project based on weeks remaining
2. **QC pending hours**: Include in trajectory (rachaPendienteAprobacion)
3. **Month boundary**: Reset projection on 1st, carry verdes from completed weeks
4. **Partial week data**: Use `evaluableSemana` + `cumpleProyectado` for current week

---

## Validation Checklist

- [ ] `calcPago(100, false)` → $250 base, $2.50/h effective
- [ ] `calcPago(120, false)` → $250 + $66.69 = $316.69
- [ ] `calcPago(50, true)` → $125 (but UI shows projected $2.50)
- [ ] `calcPago(50, false)` → $100 (UI shows $2.00 + catch-up)
- [ ] Projection: 3 verdes + week 4 at 20h → on track (can reach 25h)
- [ ] Projection: 1 verde + week 2 at 5h → off track (needs 3 perfect weeks)
- [ ] Robot avatar: off track → charging (dim), on track → firing (bright), 100h → supernova
- [ ] Milestone confetti triggers at correct hours
- [ ] Team view shows accurate on-track count