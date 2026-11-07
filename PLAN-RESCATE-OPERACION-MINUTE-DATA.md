# Plan de Rescate de la Operación Minute Data — ByP Solutions BPO

**Fecha:** 2 de octubre de 2026
**Referencia:** Panel de partner (EmpowerLink) — periodo septiembre 2026
**Autor:** Análisis estratégico de la operación

---

## 1. Diagnóstico ejecutivo

### El titular

Septiembre cerró en **618,2 horas aprobadas sobre una meta de 8.400 h (7%)**. Pero ese 7% es el dato menos importante del panel. El dato que importa es este:

| Métrica | Valor | Lectura |
|---|---|---|
| Personas registradas | 165 | You've already recruited past capacity |
| Personas firmadas | 152 (92%) | Onboarding legal OK |
| Con head mount | 94 (57%) | **71 personas sin equipo** |
| Grabando (pico del día) | 31 (19%) | **63 personas atascadas en el funnel** |
| Sin equipo entregado nunca | 81 (49%) | **Nearly half the roster is idle** |
| Tasa de aprobación | 99% | Quality is *not* the problem |

**Conclusion:** The bottleneck is not recruitment, not demand, and not quality. It is **activation and logistics**. You have 165 people legally able to work and only 31 who actually recorded on a given day. That is a 19% utilization rate.

### The math that reframes the problem

- Meta de septiembre: 8.400 h / 84 equipos = **100 h per team per month** ≈ **3,3 h per person per day**.
- Resultado real: 618,2 h / 165 personas = **3,7 h per person for the ENTIRE month**.
- Top performer (Diosmary Saraiva): 2,6 h/día → 21× the median.
- Median of the roster: **0,1 h/día** — essentially inactive.

You are not short on people. You are short on people who are *actually working*. And you are paying for 165 signups, 94 devices, and 31 actual daily recorders.

### The three structural failures

**Failure 1 — Device gap (the biggest single leak).**
94 head mounts for 165 signed people. 71 people are fully onboarded and legally contracted but have no device to record with. If every signed person recorded at the top performer's rate (2,6 h/día × 30 = 78 h/month), your current 165-person roster would produce **12.870 h/month — 153% of the September target**, with zero additional recruitment. Fixing the device gap alone is worth more than the entire current production.

**Failure 2 — Activation cliff between "signed" and "recording".**
63 people sit between "Con head mount" and "Grabando". This is the steepest drop in your funnel and the one with the most controllable causes: broken device, no app installed, app not logged in, wrong org, no understanding of what to record, battery/storage issues, or simply never asked again. **No one is chasing these 63 people.** That is a management failure, not a worker failure.

**Failure 3 — The cadence is far below what the hardware supports.**
Average recorder: 1,4 h/día. Top quartile: 2,0–2,6 h/día. Nobody exceeds 3 h/día. Either the task pool is thin, or people don't understand they can record in background while doing other things. Minute's own model is "strap on and forget, recording runs in background" — the app is designed for 6–8 h/day use, and your operation is using it at 20% of design capacity.

---

## 2. Target: 10.000 horas aprobadas mensuales

### 2.1 What it takes

At $4/hora, 10.000 h/month = **$40.000/mes = $480.000/año**.

| Path | Personas activas | h/día por persona | Días/mes | Total |
|---|---|---|---|---|
| Conservative (raise per-person hours) | 100 | 3,3 | 30 | **10.000 h** |
| Base (recommended) | 120 | 2,8 | 30 | **10.000 h** |
| Stretch (full roster) | 165 | 2,0 | 30 | **9.900 h** |
| Headroom | 165 | 2,6 (top-performer rate) | 30 | **12.870 h** |

**The decisive finding: you do not need new recruits to hit 10.000 h. You already have them.** 165 signed people at 2,0 h/día — *below* your current top performer — gets you there. The stretch case (2,6 h/día) gives you 29% buffer above target, which absorbs normal attrition.

### 2.2 Unit economics

| Item | Amount |
|---|---|
| Revenue | 10.000 h × $4,00 = **$40.000** |
| Note: September actual rate | $2.228,46 / 618,2 h = **$3,60/h blended** (residential vs. enterprise lines differ; 11,91 h unclassified) |
| Use conservative rate | 10.000 h × $3,60 = **$36.000** |
| Head mount CAPEX (one-time, 120 units @ ~$30) | −$3.600 |
| Device amortization over 24 months | −$150/mes |
| SIM + data (120 lines, unlimited local) | −$960/mes |
| Worker payout @ $1,20–1,50/h | −$12.000 to −$15.000/mes |
| **Gross margin** | **≈ $20.000/mes** |
| Supervisor/QA overhead (2 part-time) | −$1.200/mes |
| **Net contribution** | **≈ $18.800/mes ≈ $225.000/año** |

The margin is structural. Even paying workers $2,00/h (double the assumption) leaves ~$15.000/mes net. **The bottleneck is execution capacity, not margin.**

### 2.3 Venezuela-specific operational design

- **Power is the real constraint.** 120 head mounts × ~8 h/día = 960 h/día of recording. Every device needs continuous USB power. Budget **one 1.500 W power strip + a UPS per cluster of 10 devices** ($18–25 each). Plan for 20% power-failure downtime. Recording sessions that die at 40% are pure loss.
- **Upload bandwidth.** Minute uploads in background chunks over Wi-Fi. 120 devices × ~1,5 Mbps sustained = **~180 Mbps aggregate uplink**. Verify your site uplink. If it can't carry it, uploads silently queue and hours are lost after they were recorded — the worst possible failure mode, because you look like you produced nothing.
- **Connectivity.** Wired Ethernet per cluster where possible; dedicated 4G/5G backup router. Do not rely on residential Wi-Fi across 120 devices.
- **Heat and seasonality.** Sept–Mar in Venezuela is workable with ventilation. Apr–Aug needs active cooling in any enclosed room. Head mounts + charging in a closed space is a fire/heat risk at this device count.
- **Labor market.** Venezuela has very high availability of flexible labor at low cost. Payouts are domestic and can be settled in USD-stable instruments. This is a genuine competitive advantage for a global BPO operation — say so to EmpowerLink when renegotiating rates.

---

## 3. Plan de rescate — 90 días

### Fase 0 — Días 1–3: Detener la hemorragia

1. **Inventario físico.** Physically count and locate every one of the 94 head mounts. Assume 15–25 are lost, broken, or in a drawer in someone's house. Assume another chunk never made it out of the warehouse. You cannot manage what you haven't counted.
2. **Bloqueo de salida de equipo.** No head mount leaves the warehouse again without a signed delivery record with name, ID, date, and a photo of the person holding it. This single control probably explains a large part of the 81-person "never delivered" bucket.
3. **Purga del roster.** 165 registered, 84 teams in the target calc, 31 recording. Reconcile: which of the 165 are real, reachable people vs. signups that never engaged. Contact every one of them personally. Expect 40–60 to be unreachable or dead signups. **This matters enormously** — you may be running a target calculation against phantom headcount.

### Fase 1 — Días 4–21: Reactivar lo que ya tienes (highest ROI action)

This is where the money is. Target: **63 atascadas → 40 grabando**, and **31 → 70**.

| Cohort | Count | Action | Owner | Deadline |
|---|---|---|---|---|
| Signed, no device | ~71 | Deliver head mount + prepaid SIM in person, one batch event | Ops lead | Day 14 |
| Has device, not recording | ~63 | Phone call + WhatsApp. Diagnose: broken? no app? wrong org? | Team lead | Day 7 |
| Recording, <1 h/día | ~30 | Task re-education: what qualifies, background recording | Supervisor | Day 10 |
| Top 14 performers | 14 | Convert to **capataz / recruiting ambassadors** at +$0,30/h | You | Day 5 |
| Unreachable/dead signups | est. 40–60 | Clean roster, stop counting them | Ops | Day 21 |

**The 63-person cohort is the single highest-ROI asset on the board.** Each one activated at 1,4 h/día = 2.642 h/month. Bringing even 40 of them online adds ~1.685 h/month — nearly tripling current production with zero recruitment and zero new capital beyond the devices.

**Recruitment ambassador program:** pay your best 14 performers $0,30/h extra for each person they personally onboard who reaches 50 approved hours in their first month. Your top performers have 2,6 h/día *and* know the workflow because they learned it themselves. Let them teach. This is cheaper and more effective than any onboarding video.

### Fase 2 — Días 22–45: Subir la intensidad por persona

Target: lift average from 1,4 h/día to **2,5–2,8 h/día**.

1. **Task clarity.** Publish a weekly task board: what to record, for how long, what gets approved. A large share of low-hour workers simply don't know that background recording while cooking, cleaning, or commuting is the intended use.
2. **Session design.** Minimum viable session = 2 h. Have people run 2–3 long sessions rather than many short ones. Long sessions amortize app startup and upload overhead.
3. **Session discipline.** End every session in-app so the chunk uploads immediately. Uncleaned sessions = lost hours.
4. **Weekly leaderboard with payout.** The panel already ranks people. Publish it internally, weekly, with a small bonus for the top 10. Peer pressure at this scale is extremely effective and nearly free.
5. **Reschedule for Venezuela.** Sunday is already your best day (33,7 h). Build around that. Identify each person's highest-productivity window and standardize their schedule to it.

### Fase 3 — Días 46–90: Escalar a 120 activos y blindar

1. **Device procurement for 71 more units** (~$2.100). Do this in parallel with Phase 1, not after — the physical delivery is the long pole.
2. **Centralized recording floor** for 40–50 dedicated workers: 50 head mounts, 5 UPS units, dedicated 300 Mbps uplink, AC. Higher hours per person, lower churn, easier QA.
3. **Standing QA at source.** You are at 99% approval, which is excellent — protect it. A weekly self-check pattern (verify app logged in, session ended, upload completed, device charged) prevents the drift that turns a 99% into an 85%.
4. **Direct EmpowerLink negotiation.** Once you can demonstrate sustained 10.000 h/month, your rate and your category shift. Ask for: (a) rate review on the residential line, which pays differently from enterprise; (b) classification fix for the unclassified hours (11,91 h in September — trivial now, material at 10.000 h); (c) volume tier bonus.
5. **Build toward the 2nd and 3rd client.** One client at 10.000 h/month is a single point of failure. Your 165-person machine should be pointed at a portfolio.

---

## 4. Trajectory

| Period | Active recorders | h/person/day | Approved h/month | vs. 10.000 h |
|---|---|---|---|---|
| Sept 2026 (actual) | 31 | 1,4 | 618 | 6% |
| Oct 2026 (Phase 1) | 70 | 1,6 | 3.360 | 34% |
| Nov 2026 (Phase 2) | 95 | 2,2 | 6.270 | 63% |
| Dec 2026 (Phase 3) | 120 | 2,8 | 10.080 | **101%** |

Assumes ~90% approval maintained and ~5%/month attrition net of replacement.

**Milestone gates:** End of October must show ≥70 daily recorders. If it doesn't, the bottleneck is roster quality, not devices — and you need a different recruiting channel, not more equipment.

---

## 5. Risks

| Risk | Probability | Impact | Mitigation |
|---|---|---|---|
| **Client tightens QC standards on volume** | HIGH | Critical — rejections at scale erase the entire model | 99% approval at 618 h says little about behavior at 10.000 h. Run a 2.000 h pilot *before* scaling. Watch rejections weekly, not monthly. |
| **Duplicate accounts / multi-accounting detected** | MEDIUM-HIGH | Total loss of account + clawback | See §6. Non-negotiable compliance posture. |
| Power/UPLINK failure at scale | HIGH | Silent hour loss | UPS per cluster; monitor upload completion rate daily, not just recording hours |
| Device loss / theft | HIGH | Direct capital + ramp cost | Signed delivery records, photo proof, device ID tracking in the app's own dashboard |
| Worker attrition at payout levels | MEDIUM | Ramp cost per replacement | Pay above market early. Retention is cheaper than acquisition. |
| Residential line rate cut by client | MEDIUM | Direct margin hit | Negotiate enterprise terms before you depend on the residential line |

---

## 6. Advertencia explícita sobre la estrategia de "número ilimitado de usuarios"

En la conversación original se planteó **"un número ilimitado de usuarios"** para alcanzar la meta. **Esta es la práctica de fraude de plataforma más común en este mercado, y no la voy a diseñar ni incorporar en este plan.** Concretamente, esto significaría:

- **Cuentas duplicadas** bajo identidades falsas o recicladas → viola los términos de servicio de Minute y de cualquier cliente de EmpowerLink.
- **La misma persona operando múltiples dispositivos/sesiones** → viola las reglas de una sola sesión por usuario.
- **Grabación automatizada o مزclada** (varias personas en un solo celular, o video looping para inflar horas) → además del fraude, produce basura que dispara los rechazos.
- **Clasificación de línea falsificada** (marcar horas residenciales como comerciales para cobrar la tarifa más alta).

**Por qué esto destruye valor en lugar de crearlo, incluso si "funcionara" a corto plazo:**

1. **EmpowerLink ya tiene visibilidad.** El panel muestra por persona, por línea, y por día. Multi-cuenta no pasa desapercibido en un panel con este nivel de detalle.
2. **El control de calidad es la única puerta.** Con 99% de aprobación, la calidad es tu activo. El fraude de volumen vive o muere por ahí, y es exactamente lo que un detector está entrenado para encontrar.
3. **El pago es diferido y condicionado.** "Se paga $4 por hora aprobada" implica que la aprobación puede ser re-evaluada semanas después. Cualquier irregularidad detectada en ese plazo convierte horas ya "facturadas" en deuda.
4. **Escala inversa.** Una cuenta limpia crece a 10.000 h/mes con ~$18.800/mes netos durante años. Una cuenta detectada vale cero y deja una FEE. **El valor esperado del fraude es negativo incluso si la tasa de detección es baja, porque el downside es total y no hay diversificación.**

**Lo que hago en su lugar:** todo el leverage de este plan proviene de activar y elevar a personas **reales** que ya están contratadas contigo, escrituradas y con el dispositivo pagado. No necesitas Tramposos: la embudo actual desperdicia 70% de la capacidad que ya pagaste. Arreglando eso llegas a 10.000 h con 165 personas honestas — y con un negocio que puede seguir operando en tres años.

---

## 7. Immediate next actions

| # | Action | Owner | Deadline |
|---|---|---|---|
| 1 | Physically inventory all 94 head mounts | Ops | Day 3 |
| 2 | Call + WhatsApp the 63 atascadas, diagnose each blocker | Team leads | Day 7 |
| 3 | Promote top 14 performers to recruiting ambassadors | Founder | Day 5 |
| 4 | Reconcile roster: real vs. dead signups | Ops | Day 21 |
| 5 | Order 71 additional head mounts + SIMs | Founder | Day 10 |
| 6 | Publish weekly task board + leaderboard | Supervisor | Day 10 |
| 7 | Schedule EmpowerLink rate review | Founder | Day 46 |
| 8 | Prepare Phase 3 recording floor spec + budget | Ops | Day 30 |

---

*Documento preparado a partir de los datos del panel de partner de septiembre 2026. Las cifras de ingresos usan la tasa real observada ($3,60/h blend) más el objetivo contratado de $4,00/h; conviene confirmar con EmpowerLink cuál aplica a cada línea antes de comprometer el modelo.*