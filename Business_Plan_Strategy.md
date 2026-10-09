# BUSINESS PLAN & ESTRATEGIA DE CRECIMIENTO — ByP Solutions BPO

**Fecha:** 9 de octubre de 2026
**Base:** análisis del stack (quiz, portal-app, apply, podio, entrena-la-ia-hoy), investigación de mercado de 6 competidores y datos operativos reales (45 agentes, 50 h/día, 98% aprobación, 4 supervisores × 25).
**Entregables:** este documento + `Modelo_Financiero_3Anios.bas` (script VBA para Excel, Apéndice A).

---

## 1. RESUMEN EJECUTIVO

### Dónde estás
Tienes un contrato con **EmpowerLink** (cliente 1) por **10.000 h/mes a $4/h** ($40.000/mes de capacidad), pero produces **~1.500 h/mes (15%)** con 45 agentes. Tu margen es **$1,20/h** ($4,00 − $2,50 agente − $0,30 supervisor), del que pagas publicidad. El problema **no es reclutamiento**: es **activación y retención**. Pagas $2,00–2,50/h cuando el mercado paga $3–7/h directo, el headmount se lo lleva el agente que se va, y tu referido ($20 único) es 30× más débil que el de la competencia ($0,50/h de por vida).

### La tesis (tu idea, refinada)
Convertir **EmpowerLink en "La Academia"**: todo agente nuevo entra a $3/h (Tier 1), se entrena en QC y rachas, y al completar **100h + 4 rachas verdes** se gradúa a **Tier 2 ($4,50 + $0,50 bono de calidad)** en **TrainThemAI** ($7/h post-piloto). El piloto de 1.000h corre con agentes Tier 1 a $3/h, así que el margen por hora se mantiene (~$1,55–1,60/h) en ambas etapas. Cliente 1 subsidia el hardware y entrena la fuerza de trabajo; Cliente 2 es donde se gana dinero.

### Visión 12 meses
- **100 agentes activos** (4 supervisores × 25), ~10.000 h/mes de producción total
- Piloto de 1.000h con TrainThemAI completado → tarifa de producción $7/h activa
- **Ingresos ~$470.000/año**; **utilidad tuya ~$48.000/año** (run-rate de salida ~$42.000/año, creciendo)
- Sistema de Team Leaders con override por hora (reemplaza el $20 único)
- Beneficios (cine, podio, rachas) + community manager → churn de 15–20% a ~9%

### Visión 36 meses
- **200 agentes, 8–10 supervisores, 3 clientes** (EmpowerLink + TrainThemAI + un tercero a ~$6,50/h)
- **Ingresos ~$1,3M/año**; **utilidad tuya ~$171.000/año**; utilidad del proyecto ~$227.000/año
- El stack (quiz → apply → portal → podio) se convierte en producto: "operaciones de datos que se ven", vendido a otros laboratorios de IA

### Los 5 movimientos que cambian el negocio
1. **Academia con tiers** (sube el sueldo a $3/h desde el día 1; se paga sola con volumen y retención)
2. **Team Leaders con override por hora** ($0,25/h L1 + $0,10/h L2) en vez de $20 único
3. **Headmount con opción de compra a 100h** (ya está en tu contrato; hay que hacerlo cumplir y rastrear seriales)
4. **Pago quincenal (5 y 20)** para igualar a TrainThemAI/Claru (hoy pagas mensual y pierdes gente)
5. **$1.500 de capital de activación** del inversionista como adelanto recuperable de su 45%

---

## 2. DIAGNÓSTICO: DÓNDE ESTÁS HOY

### 2.1 Los números reales

| Métrica | Valor actual |
|---|---|
| Contrato cliente 1 (EmpowerLink) | 10.000 h/mes × $4 = $40.000/mes de capacidad |
| Producción real | 45 agentes × 50 h/día totales ≈ **1.500 h/mes (15%)** |
| Utilización por agente | ~1,1 h/día vs. meta de 3,3 h/día (100 h/mes) |
| Pago agente | $2,00 base / $2,50 a 100h / $3,3344 excedente |
| Pago supervisor | $0,30/h del equipo (4 supervisores × 25) |
| Referido | $20 único por referido calificado (100h) |
| Headmount | $15 + $5 envío = **$20/unidad**, comodato gratis, 1 mes |
| Publicidad | ~$50/mes, CAC ~$2 por agente activo |
| Aprobación de material | **98%** (activo competitivo clave) |
| Margen bruto/hora | $4,00 − $2,50 − $0,30 = **$1,20/h (30%)** |

**Lectura:** a 1.500 h/mes facturas ~$6.000 con una infraestructura de $40.000. Nadie llega a las 100h, así que todos cobran tarifa base ($2,00) y el tramo excedente ($3,3344) nunca se activa. El cuello de botella es **activación** (¿por qué 45 personas onboarded producen solo 1,1 h/día?) y **churn** (la rotación devora la producción).

### 2.2 Tu stack como activo (leído del código)

- **quiz** (Next.js + Supabase): captura con `fit_score` 0–100, califica a ≥90 pts, exige disponibilidad de 100h/mes, espeja a Supabase + panel local. Es un **motor de leads pre-calificados**, no volumen basura.
- **portal-app**: reclutadores reclaman leads, scraper de Minute diario (06:00–21:00), control de métodos de pago (Binance lockeado), validación de cédula VE, oficinas Zoom, PWA.
- **apply**: onboarding de 8 pasos con **contrato de comodato firmado + PDF versionado + hash** (trazabilidad legal que KGeN no tiene).
- **podio**: motor de compensación, rachas, leaderboards, podio, duelos. Es tu **activo de retención y visibilidad** — exactamente lo que EmpowerLink vende ("operaciones que se ven").
- **entrena-la-ia-hoy**: landing de ads con LeadForm.

**Conclusión:** tu infraestructura está un nivel por encima de la competencia. El problema es el **modelo de compensación**, no la tecnología.

---

## 3. ANÁLISIS COMPETITIVO

| Competidor | Paga al contribuyente | Ciclo de pago | Referidos | Hardware | Debilidad detectable |
|---|---|---|---|---|---|
| **KGeN.quest** (Humyn Labs / Kratos Studios, Chipre) | $3/h primeras 9h → $4/h | Semanal, PIX (Brasil) | **3 niveles: $0,50 / $0,30 / $0,20 por hora** | Lo compra el participante | Baja confianza: contador "ya pagamos" vacío, bans sin soporte, políticas opacas, foco Brasil |
| **TrainThemAI** (Wyoming, ops en Córdoba AR) | $5–6/h | 5 y 20, USDT BEP-20 | Pods con team leads (30+) | No provisto | 7.000+ operadores en 40+ países: atención diluida; **también es un BPO como tú** |
| **Claru.ai** | $6/h hogar, $7/h cocina/jardín/garaje | Quincenal, Wise/Payoneer | No visible | No provisto | Solo 6 países (MX, BR, AR, CO, CL, PE): **no opera en Venezuela** |
| **OpenTrain AI** | $6/h + $20 bono a 20h | — | — | **Reembolsa headstrap a 20h** | Solo AR, BR, CL, CO, MX: **no opera en Venezuela**; exige inglés |
| **EmpowerLink** (tu cliente 1, Medellín) | $4/h a sus vendors | — | Programa de vendors BPO | **Paga headmount + envío** | Su modelo depende de vendors como tú; vende "visibilidad" |
| **Reporting Pal** (tu inversionista, Guatemala) | — | — | — | — | IT consultancy, Google Cloud partner, 4–10 empleados |

### Hallazgos clave
1. **Todos pagan $3–7/h DIRECTO con ciclo semanal/quincenal.** Tú pagas $2,00–2,50 con escalón a 100h. Tu agente puede irse a KGeN y ganar 20–100% más por hora. **La fuga de talento es estructural, no operativa.**
2. **Venezuela es un océano azul:** Claru y OpenTrain no operan ahí; KGeN está en Brasil. Tienes 45 agentes VE con 98% de aprobación y oficinas Zoom locales.
3. **Tu referido es 30× más débil:** $20 único vs. $0,50/h de por vida de KGeN (un referido con 100h/mes = $600/año para KGeN).
4. **TrainThemAI es tu aliado y tu competidor:** es un agregador con agentes directos. Tu defensa: agentes **graduados en QC** (98%) + hardware provisto + presencia local.

---

## 4. EVALUACIÓN DEL MODELO: 5 INEFICIENCIAS ESTRUCTURALES

1. **Arbitraje roto.** Compites pagando por debajo del mercado cuando el mercado es accesible directo para tus agentes. Con $4/h de ingreso y $2,50 de agente, no hay espacio para subir sueldo **en el modelo actual** — pero sí en el modelo de tiers con dos clientes.
2. **Comodato sin consecuencia.** 1 mes, gratis, sin depósito, sin rastreo de seriales → el headmount (~$20) se convierte en costo hundido que **financia a la competencia**.
3. **Referido subvaluado.** $20 único no alinea al referidor con la retención. Si el referido se va a los 20 días, el referidor ya cobró.
4. **Supervisión desalineada.** $0,30/h premia volumen, no retención ni calidad. Un supervisor puede tener 25 agentes con 30% de churn y ganar igual.
5. **Pago mensual.** KGeN paga semanal, TrainThemAI y Claru quincenal. Tú pagas mensual por Binance: **el peor ciclo del mercado** para un agente venezolano con necesidades de caja.

---

## 5. OCÉANOS AZULES Y VENTAJAS ASIMÉTRICAS

1. **Venezuela sin competencia.** Ninguno de los 4 competidores opera allí. Tu red de oficinas Zoom, validación de cédula y comunidad VE es una ventaja que no se copia en 6 meses. **Estrategia: domina VE, luego expande a Colombia (EmpowerLink es de Medellín) y el resto de LATAM.**
2. **La Academia como pipeline de talento.** Nadie entrena y luego "gradúa" operadores entre clientes. Tú usas el hardware subsidiado por EmpowerLink para entrenar la fuerza de trabajo que produce a $7/h en TrainThemAI. El costo de entrenamiento lo paga tu cliente 1.
3. **Portafolio multi-proyecto + hardware con opción de compra.** Un agente con un solo headmount puede producir para 2–3 clientes y **quedarse el equipo a las 100h**. Ningún competidor ofrece esto: KGeN es una sola campaña, TrainThemAI es una sola plataforma, OpenTrain solo reembolsa.

---

## 6. LA ARQUITECTURA "ACADEMIA" — TU PROPUESTA, REFIRMADA

### 6.1 Por qué tu idea funciona
Tu propuesta resuelve el canibalismo con TrainThemAI: **C1 y C2 trabajan en etapas complementarias del mismo agente**, no compiten por las mismas horas. Y el piloto a $5/h con agentes a $3/h deja el **mismo margen** que la producción a $7/h con agentes a $4,85: ~$1,55–1,60/h. Es elegante y financieramente consistente.

### 6.2 Sistema de tiers (propuesta definitiva)

| Tier | Cliente | Pago agente | Requisito |
|---|---|---|---|
| **Tier 1 — Academia** | EmpowerLink ($4/h) | **$3,00/h** | Ninguno: entra desde el día 1 |
| **Tier 2 — Certificado** | TrainThemAI ($7/h) | **$4,50/h base + $0,50/h bono de calidad** (efectivo $4,85 para ~70%) | Graduación (ver 6.3) |
| **Cliente 3 (Año 2)** | Nuevo (~$6,50/h) | $4,50/h | Agentes certificados |

**Por qué $4,50 + bono y no $5,00 liso:** $5,00 iguala la oferta directa de TrainThemAI pero te deja sin margen si la calidad cae. El bono de $0,50 condiciona el tope a la calidad (100% de aprobación), protege tu margen promedio ($4,85) y gamifica la calidad. Si el mercado aprieta, subes el bono antes que la base.

### 6.3 Criterios de graduación (refinamiento de tu "5 rachas")
- **100 horas aprobadas** + **4 rachas verdes consecutivas** (25 h/semana × 4 = 100h exacto: la matemática cierra sola)
- **0 strikes** en el mes de graduación + **≥95% de aprobación**
- **Mínimo 30 días activo**
- **"Racha Dorada" (5 rachas):** bono de $10 + 2 entradas de cine + mención en el podio (tu idea de "5 rachas" se convierte en el premio de prestigio, no en la puerta de graduación)

### 6.4 Economía por hora

| | Cliente 1 (Academia) | Cliente 2 piloto | Cliente 2 producción |
|---|---|---|---|
| Ingreso/hora | $4,00 | $5,00 | $7,00 |
| Agente | $3,00 | $3,00 | $4,85 (blended) |
| Supervisor | $0,35 | $0,35 | $0,35 |
| Overhead (ads, CM, beneficios, TL) | ~$0,35 | ~$0,50 | ~$0,20 |
| **Margen bruto/hora** | **~$0,65** | **~$1,55** | **~$1,60** |
| **Tu parte (55% en C2)** | **$0,65 (100%)** | **~$0,85** | **~$0,88** |

El piloto y la producción dejan el mismo margen: **el modelo no depende de que el piloto termine para ser rentable**.

---

## 7. ECONOMÍA DE REFERIDOS: TEAM LEADERS (reemplaza el $20 único)

**Diseño:**
- **Auto-promoción:** cualquier agente con **5 referidos activos** (referido con 20h+ aprobadas en los últimos 30 días) se convierte en **Team Leader** automáticamente.
- **Override:** **$0,25/h** sobre las horas aprobadas de sus referidos directos (L1) + **$0,10/h** sobre la red extendida (L2). Se paga mensual con su propia nómina, en Binance.
- **Ascenso:** Team Leader + 10 referidos activos + retención de equipo ≥80% durante 3 meses → **Supervisor trainee** (sombra a un supervisor, +$0,15/h) → **Supervisor** cuando se abre un equipo nuevo.
- **Costo:** ~$0,15–0,20/h blended (60% de horas referidas × $0,25 + 15% × $0,10). Más barato que el churn que previene.

**Por qué gana todo el mundo:**
- El referidor gana **$25/mes por cada referido que produce 100h** (vs. $20 una sola vez) — y **solo mientras el referido produzca**: alinea referir con **retener**.
- Un Team Leader con 10 referidos activos a 80h/mes = 800h × $0,25 = **$200/mes pasivos** + su propia producción.
- Tú ganas: CAC viral (publicidad tiende a cero en referidos) y supervisores que nacen de la operación, no de afuera.

---

## 8. SISTEMA DE INCENTIVOS, BENEFICIOS Y RETENCIÓN

### 8.1 Agentes (presupuesto: ~$12/agente/mes)
- **Meta 100h del mes:** $10
- **Racha x4 (graduación):** 2 entradas de cine (~$8)
- **Racha Dorada x5:** $10 + 2 entradas + mención en podio
- **Podio mensual top 3 (horas × calidad):** $25 / $15 / $10
- **Calidad 100% de aprobación en el mes:** $10
- **Aniversario 3 / 6 / 12 meses:** $15 / $25 / $50

### 8.2 Team Leaders
- Override por hora (sección 7) + podio propio de Team Leaders + prioridad de ascenso a supervisor.

### 8.3 Supervisores (que estén contentos)
- **$0,30/h base** + **$0,05/h de bono de retención** (si su equipo retiene ≥80% mes a mes)
- **$2 por cada agente nuevo onboarded** en su equipo (entrenar vale)
- **Podio de supervisores mensual:** $50 + reconocimiento público
- A 2.500 h/mes de equipo: **$750–875/mes** — competitivo en Venezuela y escala con tu crecimiento.

### 8.4 Community manager
- **$200/mes** (contratar al llegar a 75+ agentes). Antes: 1 **Embajador** por equipo a $25/mes.
- Funciones: comunidad de WhatsApp, recordatorios diarios de racha, anuncios de podio, distribución de beneficios, onboarding de pares (buddy program), escucha de fricciones antes de que se vuelvan churn.
- **ROI:** si retiene 2 agentes/mes, se paga solo (cada agente retenido = 100h × ~$1,20–1,60 de margen).

### 8.5 Pago quincenal (crítico)
Mueve la nómina a **días 5 y 20** (como TrainThemAI) o 15 y fin de mes. El flotante lo cubre el capital de activación (sección 10) y el margen de C1. **Pagar mensual es tu mayor palanca de churn corregible hoy.**

---

## 9. PROYECCIONES FINANCIERAS (escenario base)

**Supuestos clave** (todos editables en el modelo VBA): churn 9%, onboarding adaptativo, 40→70→100 h/agente en rampa, piloto 1.000h en mes 4, producción C2 desde mes 5 (rampa 4 meses), C2 en régimen 3.000/5.000/7.000 h (Año 1/2/3), tercer cliente desde Año 2 (2.000→4.000 h a $6,50/h), meta de agentes 100/150/200.

| | **Año 1** | **Año 2** | **Año 3** |
|---|---|---|---|
| Horas producidas | ~102.700 | ~180.000 | ~240.000 |
| Ingresos totales | **~$470.000** | **~$960.000** | **~$1.330.000** |
| Costo agentes | ~$329.000 | ~$687.000 | ~$947.000 |
| Overhead | ~$73.000 | ~$122.000 | ~$157.000 |
| **Utilidad proyecto** | **~$68.000** | **~$151.000** | **~$227.000** |
| **Utilidad tuya (55% C2 + 100% C1/C3)** | **~$48.000** | **~$111.000** | **~$171.000** |
| Utilidad inversionista (45% C2) | ~$20.000 | ~$40.000 | ~$56.000 |
| Agentes (fin de año) | ~100 | ~150 | ~200 |

*(Cifras estimadas a mano; el modelo VBA calcula el valor exacto y vivo.)*

**Sensibilidad (utilidad tuya por hora en C2):** a $7,00/h y agente a $4,85 → **$0,88/h**; si TrainThemAI baja a $6,50 → $0,63/h; si subes el agente a $5,50 → $0,43/h. **Conclusión: defiende la tarifa de $7/h y usa el bono de calidad, no la base, para competir por talento.**

**Nota de escala:** el Año 2 requiere **6 supervisores** (150 agentes) y el Año 3 **8–10** (200 agentes). Tu límite real no es la demanda (EmpowerLink quiere 10.000 h/mes), es **la capacidad de supervisión**: cada 25 agentes = 1 supervisor. Presupuesta la contratación de supervisores como inversión, no como costo.

---

## 10. EL ACUERDO DE $1.500 CON EL INVERSIONISTA

### 10.1 Para qué sirven (y cómo decírselo)
Los $1.500 son **capital de activación del piloto**, no gasto operativo:

| Uso | Monto |
|---|---|
| 25 headmounts para la cohorte piloto (25 × $20) | $500 |
| Flotante de nómina mes 1 del piloto (~230h × $3) | $700 |
| Publicidad del piloto (~100 leads × $2) | $200 |
| Contingencia (reemplazos, calidad) | $100 |

**Por qué es un buen negocio para él:** el piloto de 1.000h **desbloquea la tarifa de $7/h**, que vale ~$4.400/mes de utilidad bruta del proyecto en régimen. El adelanto se recupera de su propio 45% en **menos de 2 meses** de split. Sin los $1.500, el piloto no arranca y el $7/h no existe.

### 10.2 Estructura recomendada: adelanto recuperable (préstamo puente sin intereses)
1. El inversionista aporta **$1.500** como **Capital de Activación del Piloto**.
2. **Recuperación:** 100% del adelanto se deduce de su **45%** en las primeras distribuciones de ganancias de Cliente 2, empezando el mes siguiente al piloto exitoso.
3. **Desembolso por hitos:** 50% al firmar el SOW del piloto, 50% al llegar a 300h (30% del piloto).
4. **Si el piloto no alcanza 500h en 60 días:** el adelanto se convierte en **deuda del proyecto (no personal)**, a repagar de futuras ganancias; el hardware queda como activo del proyecto.
5. **El hardware comprado con el adelanto es propiedad del proyecto** (se amortiza contra producción antes del split, como ya acordaron).
6. **Gobernanza:** reporte semanal de horas y % de aprobación — tu podio ya lo genera, así que el costo de transparencia es cero.

### 10.3 Guion para la conversación
> "Para ejecutar el piloto de 1.000 horas necesito $1.500 de capital de activación: 25 headmounts ($500), el flotante de la primera nómina ($700), publicidad ($200) y contingencia ($100). Es un adelanto sin intereses que se recupera de tu 45% en las primeras distribuciones — se paga solo en menos de dos meses. El piloto es lo que desbloquea los $7/hora: en régimen eso son ~$4.400 al mes de utilidad bruta del proyecto, de los que tú llevas ~$2.000. Si el piloto no pasa de 500 horas en 60 días, el adelanto queda como deuda del proyecto y el hardware como activo, no como pérdida tuya."

### 10.4 Alternativas si prefiere otra estructura
- **Capital semilla:** los $1.500 entran al 45% desde el día 1 (sin clawback) — más simple, pero le das participación por dinero que se recupera rápido.
- **Pre-compra de hardware:** $1.500 = 75 headmounts propiedad del proyecto, amortizados por hora producida antes del split.
- **No pedir los $1.500:** financia el piloto con el margen de C1 (~$0,65/h × 1.500h = ~$975/mes) — más lento, pero sin diluir. **Recomendación: pide los $1.500; el tiempo vale más que el 45% de un mes.**

---

## 11. PLAN DE OPERACIONES Y GO-TO-MARKET — PRÓXIMO TRIMESTRE (90 DÍAS)

**Semanas 1–2 — Lanzamiento del nuevo modelo**
- Publicar el sistema de tiers y el calendario de pago quincenal (5 y 20) en podio y comunidad
- Activar overrides de Team Leader ($0,25/$0,10) y auto-promoción a 5 referidos activos
- Amendar el contrato de comodato a **v2**: propiedad del headmount a 100h aprobadas + rastreo de seriales + cláusula de devolución/pago de $20 si abandona antes

**Semanas 3–4 — Retención**
- Activar racha x4 (entradas de cine), Racha Dorada x5, podio mensual top 3, bono de calidad
- Contratar 4 Embajadores ($25/mes cada uno) y lanzar el buddy program
- Bono de retención de supervisores en vivo; primer podio de supervisores

**Semanas 5–6 — Piloto**
- Reclutar la cohorte piloto (25 agentes: $200 ads + overrides de Team Leaders)
- Firmar el SOW del piloto con TrainThemAI: 1.000h, hitos de 300h/700h, criterios de aprobación, formato de entrega
- Desembolso del capital de activación ($1.500) por hitos

**Semanas 7–10 — Ejecución del piloto**
- Producción diaria con QC 98%; revisión semanal de strikes
- Dashboard semanal al inversionista (horas, aprobación, margen) desde podio
- Graduar a los primeros Tier 2 (100h + 4 rachas) y asignarlos a producción C2

**Semanas 11–12 — Escala**
- Cierre del piloto → activar tarifa $7/h y rampa de producción (750 → 3.000 h/mes)
- Negociar con EmpowerLink: **prima de calidad** ($4,25/h si mantienes ≥95% de aprobación) y forecast mensual garantizado de horas
- Plan Año 2: 6 supervisores, 150 agentes, tercer cliente (~$6,50/h), community manager

---

## 12. RIESGOS Y DEPENDENCIAS

| Riesgo | Impacto | Mitigación |
|---|---|---|
| **Dependencia de EmpowerLink** (80% de horas Año 1) | Alto | Prima de calidad + forecast garantizado; tercer cliente en Año 2; nunca >60% de un solo cliente |
| **Canibalismo TrainThemAI** (agentes directos compiten) | Medio | La Academia produce operadores QC-graduados; portafolio multi-proyecto; hardware con opción de compra |
| **Churn durante el piloto** (agentes nuevos a $3/h vs. $5–6 directo) | Medio | Hardware provisto, soporte local, rachas, pago quincenal, buddy program |
| **Flotante de caja** (pagas quincenal, cobras el 5/20) | Medio | Capital de activación + margen de C1 como colchón (~$975/mes) |
| **Macro Venezuela** (cortes, inflación) | Medio | Pago en USD (Binance), PWA offline, red de oficinas Zoom |
| **Caída de aprobación al escalar** | Alto | QC entrenado en la Academia, bono de calidad, bono de retención de supervisores atado a calidad |

---

## 13. IMPLICACIONES TÉCNICAS (cambios en tu stack)

1. **`aitrainer/podio/src/utils/tarifas.ts`** — reemplazar `TARIFA_BASE/RACHA/EXCEDENTE` ($2,00/$2,50/$3,3344) por constantes de tier (`TIER1 = 3.00`, `TIER2_BASE = 4.50`, `BONO_CALIDAD = 0.50`) y añadir dimensión **cliente/proyecto** al motor de compensación. La meta de 100h pasa a ser **puerta de graduación**, no escalón de tarifa.
2. **`aitrainer/podio/src/utils/referrals.ts`** — sustituir el `bonusTotal = qualified × 20` por motor de override por hora (L1 $0,25, L2 $0,10) + auto-promoción a Team Leader a 5 referidos activos.
3. **`aitrainer/apply/headmountContract.ts`** — versión v2 "préstamo con opción de compra": propiedad a 100h aprobadas, número de serial, cláusula de devolución o pago de $20 si abandona antes.
4. **`portal-app`** — panel de supervisor con KPIs de retención y calidad; roster de Team Leaders con ganancias por override; calendario de pagos quincenal (5/20).
5. **`podio`** — módulo de beneficios (billetera de entradas, perks de racha x4/x5, premios de podio) y switcher de proyecto por agente (qué cliente produce cada hora).
6. **`quiz`** — añadir a la captación: ¿tiene headmount?, preferencia de proyecto y disponibilidad real de 25h/semana (ya filtra por 100h/mes).

---

## APÉNDICE A: SCRIPT VBA PARA EXCEL

**Instrucciones:** abre Excel (libro nuevo) → Alt+F11 → Insertar → Módulo → pega todo el código → F5 con el cursor dentro de `CrearModeloFinanciero`. Se crean las hojas **SUPUESTOS** (celdas amarillas editables), **PROYECCION** (36 meses, fórmulas vivas) y **RESUMEN** (anual + sensibilidad). El mismo archivo se entrega como `Modelo_Financiero_3Anios.bas` para importar directamente (Archivo → Importar).

```vba
' ============================================================================
' MODELO FINANCIERO 3 AÑOS — ByP Solutions BPO
' Estrategia: "La Academia" (EmpowerLink $4/h) + TrainThemAI ($5/h piloto -> $7/h)
' ============================================================================

Sub CrearModeloFinanciero()

    Dim wsS As Worksheet, wsP As Worksheet, wsR As Worksheet
    Dim c As Long, r As Long
    Dim pa As String, meta As String, steadyC2 As String

    Application.ScreenUpdating = False
    Application.DisplayAlerts = False
    Application.Calculation = xlCalculationAutomatic

    On Error Resume Next
    ThisWorkbook.Worksheets("SUPUESTOS").Delete
    ThisWorkbook.Worksheets("PROYECCION").Delete
    ThisWorkbook.Worksheets("RESUMEN").Delete
    On Error GoTo 0

    Set wsS = ThisWorkbook.Worksheets.Add
    wsS.Name = "SUPUESTOS"
    Set wsP = ThisWorkbook.Worksheets.Add
    wsP.Name = "PROYECCION"
    Set wsR = ThisWorkbook.Worksheets.Add
    wsR.Name = "RESUMEN"

    wsS.Tab.Color = RGB(255, 192, 0)
    wsP.Tab.Color = RGB(31, 78, 121)
    wsR.Tab.Color = RGB(0, 128, 0)

    ' ================= SUPUESTOS =================
    wsS.Range("A1").Value = "SUPUESTOS DEL MODELO — ByP Solutions BPO"
    wsS.Range("A1").Font.Bold = True
    wsS.Range("A1").Font.Size = 14
    wsS.Range("A2").Value = "Edita SOLO las celdas amarillas. Todo lo demas se recalcula."
    wsS.Range("A2").Font.Italic = True

    wsS.Range("A4").Value = "TARIFAS ($ por hora aprobada)"
    wsS.Range("A4:C4").Interior.Color = RGB(31, 78, 121)
    wsS.Range("A4:C4").Font.Bold = True
    wsS.Range("A4:C4").Font.Color = RGB(255, 255, 255)

    Dim tarifas As Variant
    tarifas = Array( _
        Array("Cliente 1 — EmpowerLink (Academia)", 4, "Contrato 10.000 h/mes; ellos pagan headmount + envio"), _
        Array("Cliente 2 — TrainThemAI (piloto)", 5, "1.000 h de piloto"), _
        Array("Cliente 2 — TrainThemAI (produccion)", 7, "Tarifa post-piloto acordada"), _
        Array("Agente Tier 1 (Academia)", 3, "Paga TODO nuevo ingreso desde el dia 1"), _
        Array("Agente Tier 2 (base)", 4.5, "Se gradua con 100h + 4 rachas verdes"), _
        Array("Bono calidad Tier 2", 0.5, "Solo si 100% de aprobacion del mes"), _
        Array("% Tier 2 que gana el bono", 0.7, "70% de los graduados lo obtiene"), _
        Array("Supervisor (base, $/h del equipo)", 0.3, "4 supervisores x 25 personas"), _
        Array("Bono retencion supervisor ($/h)", 0.05, "Si retencion del equipo >= 80%"), _
        Array("Override Team Leader — Nivel 1 ($/h)", 0.25, "Sobre horas aprobadas de sus referidos"), _
        Array("Override Team Leader — Nivel 2 ($/h)", 0.1, "Sobre horas de referidos de sus referidos") _
    )
    For r = 5 To 15
        wsS.Range("A" & r).Value = tarifas(r - 5)(0)
        wsS.Range("B" & r).Value = tarifas(r - 5)(1)
        wsS.Range("C" & r).Value = tarifas(r - 5)(2)
        wsS.Range("C" & r).Font.Italic = True
        wsS.Range("B" & r).Interior.Color = RGB(255, 242, 204)
        If r = 11 Or r = 12 Then wsS.Range("B" & r).NumberFormat = "0.00%"
    Next r

    wsS.Range("A17").Value = "COSTOS Y OVERHEAD"
    wsS.Range("A17:C17").Interior.Color = RGB(31, 78, 121)
    wsS.Range("A17:C17").Font.Bold = True
    wsS.Range("A17:C17").Font.Color = RGB(255, 255, 255)

    Dim costos As Variant
    costos = Array( _
        Array("Headmount (unitario, incluye envio)", 20, "$15 equipo + $5 envio"), _
        Array("% de horas producidas por referidos", 0.6, "Base del override L1"), _
        Array("% de horas nivel 2 (red extendida)", 0.15, "Base del override L2"), _
        Array("Publicidad base / mes", 50, "Costo fijo de campañas"), _
        Array("Publicidad por agente activo / mes", 2, "CAC real medido: ~$2"), _
        Array("Community manager / mes", 200, "WhatsApp, rachas, podio, beneficios"), _
        Array("Beneficios por agente / mes", 12, "Cine, podio, racha x4/x5, calidad"), _
        Array("% utilidad Cliente 2 para el inversionista", 0.45, "Split 55% ByP / 45% socio") _
    )
    For r = 18 To 25
        wsS.Range("A" & r).Value = costos(r - 18)(0)
        wsS.Range("B" & r).Value = costos(r - 18)(1)
        wsS.Range("C" & r).Value = costos(r - 18)(2)
        wsS.Range("C" & r).Font.Italic = True
        wsS.Range("B" & r).Interior.Color = RGB(255, 242, 204)
        If r = 19 Or r = 20 Or r = 25 Then wsS.Range("B" & r).NumberFormat = "0.0%"
    Next r

    wsS.Range("A27").Value = "OPERACIÓN — ESCENARIO BASE"
    wsS.Range("A27:C27").Interior.Color = RGB(31, 78, 121)
    wsS.Range("A27:C27").Font.Bold = True
    wsS.Range("A27:C27").Font.Color = RGB(255, 255, 255)

    Dim ops As Variant
    ops = Array( _
        Array("Agentes activos iniciales", 45, "Situacion actual"), _
        Array("Meta de agentes — Año 1 (4 sup x 25)", 100, "Amplia a 6 supervisores en Año 2"), _
        Array("Churn mensual", 0.09, "Baja de 15-20% actual con el nuevo modelo"), _
        Array("Onboarding maximo / mes (M1-M6)", 20, "Capacidad de reclutamiento"), _
        Array("Onboarding maximo / mes (M7+)", 20, "Capacidad de reclutamiento"), _
        Array("Horas por agente — mes 1", 40, "Onboarding + aprendizaje QC"), _
        Array("Horas por agente — mes 2", 70, "Rampa de productividad"), _
        Array("Horas por agente — mes 3+", 100, "Meta 25 h/semana"), _
        Array("Mes del piloto Cliente 2", 4, "1.000 h a $5/h"), _
        Array("Horas totales del piloto", 1000, "Condicion para tarifa $7/h"), _
        Array("Mes de inicio produccion Cliente 2", 5, "Tras piloto exitoso"), _
        Array("Horas C2 en regimen — Año 1", 3000, "Rampa de 4 meses"), _
        Array("Rampa de produccion (meses)", 4, "Lineal hasta regimen"), _
        Array("Tope de horas C1 (contrato)", 10000, "Capacidad contratada EmpowerLink"), _
        Array("Max % de produccion asignado a C2", 0.4, "Prioriza C1; C2 es el margen alto"), _
        Array("Horas C2 en regimen — Año 2", 5000, "Escala con 6 supervisores"), _
        Array("Horas C2 en regimen — Año 3", 7000, "Escala con 8-10 supervisores"), _
        Array("Tarifa Cliente 3 (nuevo)", 6.5, "Tercer cliente de datos (Año 2)"), _
        Array("Horas Cliente 3 — Año 2", 2000, "Diversificacion"), _
        Array("Horas Cliente 3 — Año 3", 4000, "Diversificacion"), _
        Array("Pago agente Cliente 3 ($/h)", 4.5, "Agentes certificados"), _
        Array("Meta de agentes — Año 2", 150, "6 supervisores x 25"), _
        Array("Meta de agentes — Año 3", 200, "8 supervisores x 25") _
    )
    For r = 28 To 50
        wsS.Range("A" & r).Value = ops(r - 28)(0)
        wsS.Range("B" & r).Value = ops(r - 28)(1)
        wsS.Range("C" & r).Value = ops(r - 28)(2)
        wsS.Range("C" & r).Font.Italic = True
        wsS.Range("B" & r).Interior.Color = RGB(255, 242, 204)
        If r = 30 Then wsS.Range("B" & r).NumberFormat = "0.0%"
        If r = 42 Then wsS.Range("B" & r).NumberFormat = "0%"
    Next r

    wsS.Range("A52").Value = "FLUJO: Academia (C1, Tier 1 a $3/h) -> graduacion (100h + 4 rachas) -> Certificado (C2, $4.50 + bono)."
    wsS.Range("A52").Font.Bold = True
    wsS.Range("A53").Value = "El piloto de 1.000 h (mes 4) corre con agentes Tier 1. Produccion ($7/h) arranca mes 5 con rampa de 4 meses."
    wsS.Range("A53").Font.Italic = True
    wsS.Columns("A").ColumnWidth = 46
    wsS.Columns("B").ColumnWidth = 12
    wsS.Columns("C").ColumnWidth = 52

    ' ================= PROYECCION =================
    wsP.Range("A1").Value = "PROYECCIÓN MENSUAL — 36 MESES"
    wsP.Range("A1").Font.Bold = True
    wsP.Range("A1").Font.Size = 14

    For c = 2 To 37
        wsP.Cells(2, c).Value = c - 1
        wsP.Cells(2, c).NumberFormat = """MES ""0"
        wsP.Cells(2, c).Font.Bold = True
        wsP.Cells(2, c).Interior.Color = RGB(31, 78, 121)
        wsP.Cells(2, c).Font.Color = RGB(255, 255, 255)
        wsP.Cells(2, c).HorizontalAlignment = xlCenter
    Next c

    Dim etiquetas As Variant
    etiquetas = Array( _
        "AGENTES ACTIVOS (fin de mes)", "Nuevos onboarded", "Horas por agente", _
        "Horas totales producidas", "Horas Cliente 2 (piloto/produccion)", _
        "Horas Cliente 3 (nuevo)", "Horas Cliente 1 (Academia)", _
        "% Tier 2 graduados en C2", "Tarifa efectiva agente C2 ($/h)", "", _
        "INGRESOS Cliente 1 (EmpowerLink)", "INGRESOS Cliente 2 (TrainThemAI)", _
        "INGRESOS Cliente 3 (nuevo)", "INGRESOS TOTALES", "", _
        "Costo agentes C1", "Costo agentes C2", "Costo agentes C3", _
        "Supervisión (base + bono retencion)", "Override Team Leader — Nivel 1", _
        "Override Team Leader — Nivel 2", "Headmounts (nuevos agentes)", _
        "Publicidad", "Community manager", "Beneficios y premios", "OVERHEAD TOTAL", _
        "% overhead asignado a C1", "% overhead asignado a C2", _
        "Costo total C1", "Costo total C2", "Costo total C3", "", _
        "MARGEN NETO C1", "MARGEN NETO C2 (antes de split)", "MARGEN NETO C3", _
        "Split inversionista (45%)", "UTILIDAD NETA USUARIO (mes)", _
        "UTILIDAD NETA PROYECTO (mes)", "Acumulado usuario", _
        "Margen por hora — proyecto", "Margen por hora — usuario" _
    )
    For r = 4 To 44
        wsP.Cells(r, 1).Value = etiquetas(r - 4)
        If Len(wsP.Cells(r, 1).Value) > 0 Then
            Select Case r
                Case 4, 7, 14, 15, 16, 17, 29, 36, 37, 38, 39, 40, 41
                    wsP.Cells(r, 1).Font.Bold = True
            End Select
        End If
    Next r

    For c = 2 To 37
        If c = 2 Then
            pa = "SUPUESTOS!$B$28"
        Else
            pa = wsP.Cells(4, c - 1).Address(False, False)
        End If
        meta = "IF(COLUMN()-1<=12,SUPUESTOS!$B$29,IF(COLUMN()-1<=24,SUPUESTOS!$B$49,SUPUESTOS!$B$50))"
        steadyC2 = "IF(COLUMN()-1<=12,SUPUESTOS!$B$39,IF(COLUMN()-1<=24,SUPUESTOS!$B$43,SUPUESTOS!$B$44))"

        wsP.Cells(5, c).Formula = "=MAX(0,MIN(" & meta & "-" & pa & ",(" & meta & "-" & pa & ")*0.3+" & pa & "*SUPUESTOS!$B$30,IF(COLUMN()-1<=6,SUPUESTOS!$B$31,SUPUESTOS!$B$32)))"

        If c = 2 Then
            wsP.Cells(4, c).Formula = "=SUPUESTOS!$B$28+" & wsP.Cells(5, c).Address(False, False)
        Else
            wsP.Cells(4, c).Formula = "=" & pa & "*(1-SUPUESTOS!$B$30)+" & wsP.Cells(5, c).Address(False, False)
        End If

        wsP.Cells(6, c).Formula = "=IF(COLUMN()-1<=1,SUPUESTOS!$B$33,IF(COLUMN()-1=2,SUPUESTOS!$B$34,SUPUESTOS!$B$35))"
        wsP.Cells(7, c).Formula = "=" & wsP.Cells(4, c).Address(False, False) & "*" & wsP.Cells(6, c).Address(False, False)

        wsP.Cells(8, c).Formula = "=IF(COLUMN()-1=SUPUESTOS!$B$36,MIN(SUPUESTOS!$B$37," & wsP.Cells(7, c).Address(False, False) & "*SUPUESTOS!$B$42),IF(COLUMN()-1>=SUPUESTOS!$B$38,MIN(" & steadyC2 & "," & steadyC2 & "*(COLUMN()-1-SUPUESTOS!$B$38+1)/SUPUESTOS!$B$40," & wsP.Cells(7, c).Address(False, False) & "*SUPUESTOS!$B$42),0))"

        wsP.Cells(9, c).Formula = "=IF(COLUMN()-1>=13,MIN(IF(COLUMN()-1<=24,SUPUESTOS!$B$46,SUPUESTOS!$B$47),(" & wsP.Cells(7, c).Address(False, False) & "-" & wsP.Cells(8, c).Address(False, False) & ")*0.35),0)"

        wsP.Cells(10, c).Formula = "=MIN(" & wsP.Cells(7, c).Address(False, False) & "-" & wsP.Cells(8, c).Address(False, False) & "-" & wsP.Cells(9, c).Address(False, False) & ",SUPUESTOS!$B$41)"

        wsP.Cells(11, c).Formula = "=IF(" & wsP.Cells(8, c).Address(False, False) & ">0,MIN(1,MAX(0,(COLUMN()-1-SUPUESTOS!$B$38)/6)),0)"

        wsP.Cells(12, c).Formula = "=SUPUESTOS!$B$8*(1-" & wsP.Cells(11, c).Address(False, False) & ")+(SUPUESTOS!$B$9+SUPUESTOS!$B$10*SUPUESTOS!$B$11)*" & wsP.Cells(11, c).Address(False, False)

        wsP.Cells(14, c).Formula = "=" & wsP.Cells(10, c).Address(False, False) & "*SUPUESTOS!$B$5"
        wsP.Cells(15, c).Formula = "=" & wsP.Cells(8, c).Address(False, False) & "*IF(COLUMN()-1=SUPUESTOS!$B$36,SUPUESTOS!$B$6,SUPUESTOS!$B$7)"
        wsP.Cells(16, c).Formula = "=" & wsP.Cells(9, c).Address(False, False) & "*SUPUESTOS!$B$45"
        wsP.Cells(17, c).Formula = "=SUM(" & wsP.Cells(14, c).Address(False, False) & ":" & wsP.Cells(16, c).Address(False, False) & ")"

        wsP.Cells(19, c).Formula = "=" & wsP.Cells(10, c).Address(False, False) & "*SUPUESTOS!$B$8"
        wsP.Cells(20, c).Formula = "=" & wsP.Cells(8, c).Address(False, False) & "*" & wsP.Cells(12, c).Address(False, False)
        wsP.Cells(21, c).Formula = "=" & wsP.Cells(9, c).Address(False, False) & "*SUPUESTOS!$B$48"

        wsP.Cells(22, c).Formula = "=" & wsP.Cells(7, c).Address(False, False) & "*(SUPUESTOS!$B$12+SUPUESTOS!$B$13)"
        wsP.Cells(23, c).Formula = "=" & wsP.Cells(7, c).Address(False, False) & "*SUPUESTOS!$B$19*SUPUESTOS!$B$14"
        wsP.Cells(24, c).Formula = "=" & wsP.Cells(7, c).Address(False, False) & "*SUPUESTOS!$B$20*SUPUESTOS!$B$15"
        wsP.Cells(25, c).Formula = "=" & wsP.Cells(5, c).Address(False, False) & "*SUPUESTOS!$B$18"
        wsP.Cells(26, c).Formula = "=SUPUESTOS!$B$21+" & wsP.Cells(4, c).Address(False, False) & "*SUPUESTOS!$B$22"
        wsP.Cells(27, c).Formula = "=SUPUESTOS!$B$23"
        wsP.Cells(28, c).Formula = "=" & wsP.Cells(4, c).Address(False, False) & "*SUPUESTOS!$B$24"
        wsP.Cells(29, c).Formula = "=SUM(" & wsP.Cells(22, c).Address(False, False) & ":" & wsP.Cells(28, c).Address(False, False) & ")"

        wsP.Cells(30, c).Formula = "=IF(" & wsP.Cells(7, c).Address(False, False) & ">0," & wsP.Cells(10, c).Address(False, False) & "/" & wsP.Cells(7, c).Address(False, False) & ",0)"
        wsP.Cells(31, c).Formula = "=IF(" & wsP.Cells(7, c).Address(False, False) & ">0," & wsP.Cells(8, c).Address(False, False) & "/" & wsP.Cells(7, c).Address(False, False) & ",0)"

        wsP.Cells(32, c).Formula = "=" & wsP.Cells(19, c).Address(False, False) & "+" & wsP.Cells(29, c).Address(False, False) & "*" & wsP.Cells(30, c).Address(False, False)
        wsP.Cells(33, c).Formula = "=" & wsP.Cells(20, c).Address(False, False) & "+" & wsP.Cells(29, c).Address(False, False) & "*" & wsP.Cells(31, c).Address(False, False)
        wsP.Cells(34, c).Formula = "=" & wsP.Cells(21, c).Address(False, False) & "+" & wsP.Cells(29, c).Address(False, False) & "*(1-" & wsP.Cells(30, c).Address(False, False) & "-" & wsP.Cells(31, c).Address(False, False) & ")"

        wsP.Cells(36, c).Formula = "=" & wsP.Cells(14, c).Address(False, False) & "-" & wsP.Cells(32, c).Address(False, False)
        wsP.Cells(37, c).Formula = "=" & wsP.Cells(15, c).Address(False, False) & "-" & wsP.Cells(33, c).Address(False, False)
        wsP.Cells(38, c).Formula = "=" & wsP.Cells(16, c).Address(False, False) & "-" & wsP.Cells(34, c).Address(False, False)

        wsP.Cells(39, c).Formula = "=" & wsP.Cells(37, c).Address(False, False) & "*SUPUESTOS!$B$25"
        wsP.Cells(40, c).Formula = "=" & wsP.Cells(36, c).Address(False, False) & "+" & wsP.Cells(37, c).Address(False, False) & "*(1-SUPUESTOS!$B$25)+" & wsP.Cells(38, c).Address(False, False)
        wsP.Cells(41, c).Formula = "=SUM(" & wsP.Cells(36, c).Address(False, False) & ":" & wsP.Cells(38, c).Address(False, False) & ")"

        If c = 2 Then
            wsP.Cells(42, c).Formula = "=" & wsP.Cells(40, c).Address(False, False)
        Else
            wsP.Cells(42, c).Formula = "=" & wsP.Cells(42, c - 1).Address(False, False) & "+" & wsP.Cells(40, c).Address(False, False)
        End If

        wsP.Cells(43, c).Formula = "=IF(" & wsP.Cells(7, c).Address(False, False) & ">0," & wsP.Cells(41, c).Address(False, False) & "/" & wsP.Cells(7, c).Address(False, False) & ",0)"
        wsP.Cells(44, c).Formula = "=IF(" & wsP.Cells(7, c).Address(False, False) & ">0," & wsP.Cells(40, c).Address(False, False) & "/" & wsP.Cells(7, c).Address(False, False) & ",0)"

        wsP.Cells(4, c).NumberFormat = "0"
        wsP.Cells(5, c).NumberFormat = "0"
        wsP.Cells(6, c).NumberFormat = "0"
        wsP.Cells(7, c).NumberFormat = "#,##0"
        wsP.Cells(8, c).NumberFormat = "#,##0"
        wsP.Cells(9, c).NumberFormat = "#,##0"
        wsP.Cells(10, c).NumberFormat = "#,##0"
        wsP.Cells(11, c).NumberFormat = "0%"
        wsP.Cells(12, c).NumberFormat = "$0.00"
        For r = 14 To 17
            wsP.Cells(r, c).NumberFormat = "$#,##0"
        Next r
        For r = 19 To 29
            wsP.Cells(r, c).NumberFormat = "$#,##0"
        Next r
        wsP.Cells(30, c).NumberFormat = "0%"
        wsP.Cells(31, c).NumberFormat = "0%"
        For r = 32 To 42
            wsP.Cells(r, c).NumberFormat = "$#,##0"
        Next r
        wsP.Cells(43, c).NumberFormat = "$0.000"
        wsP.Cells(44, c).NumberFormat = "$0.000"
    Next c

    wsP.Columns("A").ColumnWidth = 40
    wsP.Range("B:AK").ColumnWidth = 11

    ' ================= RESUMEN =================
    wsR.Range("A1").Value = "RESUMEN ANUAL — 3 AÑOS"
    wsR.Range("A1").Font.Bold = True
    wsR.Range("A1").Font.Size = 14

    wsR.Range("A3").Value = "RESULTADOS ANUALES (según SUPUESTOS actuales)"
    wsR.Range("A3").Font.Bold = True

    wsR.Range("A4").Value = "Métrica"
    wsR.Range("B4").Value = "Año 1"
    wsR.Range("C4").Value = "Año 2"
    wsR.Range("D4").Value = "Año 3"
    wsR.Range("A4:D4").Font.Bold = True
    wsR.Range("A4:D4").Interior.Color = RGB(31, 78, 121)
    wsR.Range("A4:D4").Font.Color = RGB(255, 255, 255)

    Dim filasResumen As Variant
    filasResumen = Array( _
        Array("Horas producidas", "7", "#,##0"), _
        Array("Ingresos totales", "17", "$#,##0"), _
        Array("Costo agentes", "AGENTES", "$#,##0"), _
        Array("Overhead total", "29", "$#,##0"), _
        Array("Utilidad proyecto", "41", "$#,##0"), _
        Array("Utilidad USUARIO", "40", "$#,##0"), _
        Array("Utilidad inversionista", "39", "$#,##0"), _
        Array("Margen por hora — usuario", "MH", "$0.000"), _
        Array("Agentes promedio", "4", "0"), _
        Array("Agentes fin de año", "FIN", "0"), _
        Array("Utilidad usuario — ultimo mes", "UM", "$#,##0"), _
        Array("Anualizado (ultimo mes x 12)", "AN", "$#,##0") _
    )
    For r = 5 To 16
        wsR.Range("A" & r).Value = filasResumen(r - 5)(0)
        wsR.Range("A" & r).Font.Bold = (r = 10)
        Select Case filasResumen(r - 5)(1)
            Case "AGENTES"
                wsR.Range("B" & r).Formula = "=SUM(PROYECCION!B19:M19)+SUM(PROYECCION!B20:M20)+SUM(PROYECCION!B21:M21)"
                wsR.Range("C" & r).Formula = "=SUM(PROYECCION!N19:Y19)+SUM(PROYECCION!N20:Y20)+SUM(PROYECCION!N21:Y21)"
                wsR.Range("D" & r).Formula = "=SUM(PROYECCION!Z19:AK19)+SUM(PROYECCION!Z20:AK20)+SUM(PROYECCION!Z21:AK21)"
            Case "MH"
                wsR.Range("B" & r).Formula = "=B10/B5"
                wsR.Range("C" & r).Formula = "=C10/C5"
                wsR.Range("D" & r).Formula = "=D10/D5"
            Case "FIN"
                wsR.Range("B" & r).Formula = "=PROYECCION!M4"
                wsR.Range("C" & r).Formula = "=PROYECCION!Y4"
                wsR.Range("D" & r).Formula = "=PROYECCION!AK4"
            Case "UM"
                wsR.Range("B" & r).Formula = "=PROYECCION!M40"
                wsR.Range("C" & r).Formula = "=PROYECCION!Y40"
                wsR.Range("D" & r).Formula = "=PROYECCION!AK40"
            Case "AN"
                wsR.Range("B" & r).Formula = "=B15*12"
                wsR.Range("C" & r).Formula = "=C15*12"
                wsR.Range("D" & r).Formula = "=D15*12"
            Case Else
                wsR.Range("B" & r).Formula = "=SUM(PROYECCION!B" & filasResumen(r - 5)(1) & ":M" & filasResumen(r - 5)(1) & ")"
                wsR.Range("C" & r).Formula = "=SUM(PROYECCION!N" & filasResumen(r - 5)(1) & ":Y" & filasResumen(r - 5)(1) & ")"
                wsR.Range("D" & r).Formula = "=SUM(PROYECCION!Z" & filasResumen(r - 5)(1) & ":AK" & filasResumen(r - 5)(1) & ")"
        End Select
        wsR.Range("B" & r).NumberFormat = filasResumen(r - 5)(2)
        wsR.Range("C" & r).NumberFormat = filasResumen(r - 5)(2)
        wsR.Range("D" & r).NumberFormat = filasResumen(r - 5)(2)
    Next r

    wsR.Range("A18").Value = "KPIs CLAVE"
    wsR.Range("A18").Font.Bold = True
    wsR.Range("A19").Value = "Ingresos por hora (blended)"
    wsR.Range("A20").Value = "Costo agentes por hora"
    wsR.Range("A21").Value = "Overhead por hora"
    wsR.Range("A22").Value = "Utilidad usuario por hora"
    wsR.Range("A23").Value = "Horas por agente al año"
    wsR.Range("B19").Formula = "=B6/B5"
    wsR.Range("C19").Formula = "=C6/C5"
    wsR.Range("D19").Formula = "=D6/D5"
    wsR.Range("B20").Formula = "=B7/B5"
    wsR.Range("C20").Formula = "=C7/C5"
    wsR.Range("D20").Formula = "=D7/D5"
    wsR.Range("B21").Formula = "=B8/B5"
    wsR.Range("C21").Formula = "=C8/C5"
    wsR.Range("D21").Formula = "=D8/D5"
    wsR.Range("B22").Formula = "=B10/B5"
    wsR.Range("C22").Formula = "=C10/C5"
    wsR.Range("D22").Formula = "=D10/D5"
    wsR.Range("B23").Formula = "=B5/B13"
    wsR.Range("C23").Formula = "=C5/C13"
    wsR.Range("D23").Formula = "=D5/D13"
    For r = 19 To 22
        wsR.Range("B" & r).NumberFormat = "$0.00"
        wsR.Range("C" & r).NumberFormat = "$0.00"
        wsR.Range("D" & r).NumberFormat = "$0.00"
    Next r
    wsR.Range("B23").NumberFormat = "#,##0"
    wsR.Range("C23").NumberFormat = "#,##0"
    wsR.Range("D23").NumberFormat = "#,##0"

    wsR.Range("A26").Value = "Auxiliar — overhead por hora (regimen, mes 36)"
    wsR.Range("B26").Formula = "=PROYECCION!$AK$29/PROYECCION!$AK$7"
    wsR.Range("B26").NumberFormat = "$0.000"
    wsR.Range("A27").Value = "Auxiliar — margen bruto C2 por hora (regimen)"
    wsR.Range("B27").Formula = "=(SUPUESTOS!$B$7-(SUPUESTOS!$B$9+SUPUESTOS!$B$10*SUPUESTOS!$B$11)-(SUPUESTOS!$B$12+SUPUESTOS!$B$13)-$B$26)"
    wsR.Range("B27").NumberFormat = "$0.000"

    wsR.Range("A30").Value = "SENSIBILIDAD 1 — Utilidad USUARIO por hora en Cliente 2 (tarifa x pago de agente)"
    wsR.Range("A30").Font.Bold = True
    wsR.Range("A31").Value = "Tarifa C2 (abajo) / Pago agente (derecha) ->"
    wsR.Range("B31").Value = 4.5
    wsR.Range("C31").Value = 5
    wsR.Range("D31").Value = 5.5
    wsR.Range("A31:D31").Font.Bold = True
    wsR.Range("A32").Value = 6.5
    wsR.Range("A33").Value = 7
    wsR.Range("A34").Value = 7.5
    wsR.Range("A32:A34").Font.Bold = True
    For r = 32 To 34
        For c = 2 To 4
            wsR.Cells(r, c).Formula = "=($A" & r & "-" & Chr(64 + c) & "$31-(SUPUESTOS!$B$12+SUPUESTOS!$B$13)-$B$26)*(1-SUPUESTOS!$B$25)"
            wsR.Cells(r, c).NumberFormat = "$0.000"
        Next c
    Next r

    wsR.Range("A37").Value = "SENSIBILIDAD 2 — Utilidad USUARIO mensual en regimen segun horas de Cliente 2"
    wsR.Range("A37").Font.Bold = True
    wsR.Range("A38").Value = "Horas C2 / mes"
    wsR.Range("B38").Value = "Utilidad usuario / mes"
    wsR.Range("C38").Value = "Anualizado"
    wsR.Range("A38:C38").Font.Bold = True
    wsR.Range("A39").Value = 2000
    wsR.Range("A40").Value = 3000
    wsR.Range("A41").Value = 4000
    wsR.Range("A42").Value = 5000
    For r = 39 To 42
        wsR.Range("B" & r).Formula = "=$B$27*A" & r & "*(1-SUPUESTOS!$B$25)+PROYECCION!$AK$36+PROYECCION!$AK$38"
        wsR.Range("C" & r).Formula = "=B" & r & "*12"
        wsR.Range("B" & r).NumberFormat = "$#,##0"
        wsR.Range("C" & r).NumberFormat = "$#,##0"
    Next r

    wsR.Range("A44").Value = "NOTA: las sensibilidades usan el regimen del mes 36 (overhead por hora y margenes de C1/C3 de ese mes)."
    wsR.Range("A44").Font.Italic = True
    wsR.Range("A45").Value = "El split 55/45 aplica SOLO a Cliente 2. C1 y C3 son 100% del usuario."
    wsR.Range("A45").Font.Italic = True

    wsR.Columns("A").ColumnWidth = 44
    wsR.Columns("B").ColumnWidth = 16
    wsR.Columns("C").ColumnWidth = 16
    wsR.Columns("D").ColumnWidth = 16

    wsP.Activate
    wsP.Range("B4").Select
    ActiveWindow.FreezePanes = False
    ActiveWindow.FreezePanes = True

    Application.ScreenUpdating = True
    MsgBox "Modelo creado: SUPUESTOS + PROYECCION (36 meses) + RESUMEN." & vbCrLf & _
           "Edita las celdas amarillas de SUPUESTOS para probar escenarios.", vbInformation, "ByP Solutions BPO"

End Sub
```

---

*Fin del plan. Próximo paso recomendado: ejecuta el VBA, valida el escenario base contra tus cifras reales de nómina, y agenda la conversación de los $1.500 con el inversionista usando el guion de la sección 10.3.*
