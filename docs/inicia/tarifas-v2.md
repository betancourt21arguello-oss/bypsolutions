# Inicia · tarifas v2 (USD) · fuente: aitrainer/inicia/src/lib/rules.ts

Aprobadas por el usuario para optimizar márgenes. Todo en USD.

## VANGUARDIA (C1)
- Mes 1: $2.00/h aprobada.
- Mes 2+: $2.25/h aprobada.
- Ciclo quincenal: 1–15 se paga el 30/31 del mismo mes; 16–fin se paga el 15 del mes siguiente.
- Adelanto opcional del 40% solo sobre horas aprobadas al día 15.

## OVERCLOCK (C2)
- Nivel 1 (mes 1): 1–100 h a $2.00/h en todas las horas. Desde 101 h: $2.50/h en las primeras 100 h ($250) + $3.33 por cada hora adicional (marginal, desde la 101).
- Nivel 2 (si cerró ≥101 h el mes anterior; aplica a todas las horas del mes): 1–50 h $2.00 · 51–100 h $2.40 · 101+ h $2.90.
- Pago mensual el día 10 del mes siguiente.
- Hasta 3 cuentas familiares por `team_id`.

## STRIKER (C3)
- Tramos por total mensual aprobado (normal + bonus):
  - 1–20 h: $2.00 normal / $2.75 bonus
  - 21–50 h: $2.20 normal / $3.25 bonus
  - 51+ h: $2.40 normal / $3.75 bonus
- Bóveda: +5% con exactamente 1 retiro en el mes ≥ $100. Se aplica ÚNICAMENTE sobre las ganancias de tareas bonus, no sobre horas normales.
- Pago acumulativo los viernes; corte jueves 11:59 p.m. (UTC-4). Solo saldo aprobado (DISPONIBLE).

## Fuera de alcance de este cambio
- El flujo viejo (`landing.tsx`, `components/quiz/steps.tsx`, `lib/tiers.ts`, `lib/schedule.ts`) todavía muestra las tarifas anteriores (p. ej. $2.50 y tramos 81+). Está en producción; alinearlo es una decisión aparte.
