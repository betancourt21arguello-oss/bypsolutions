import {
  ArrowDown,
  Body,
  BypLogo,
  Callout,
  CheckIcon,
  CrossIcon,
  EmpowerLinkLogo,
  Eyebrow,
  FlowNode,
  Pill,
  Prose,
  Sheet,
  SectionHeader,
  SubTitle,
  TableWrap,
  Td,
  Th,
} from "../components/primitives";
import {
  bypControls,
  bypNoControls,
  docControl,
  gates,
  hardwareCapacity,
  hardwareRows,
  meta,
  objectives,
  paymentSteps,
  procurementOptions,
  scopeIn,
  scopeOut,
  toc,
  trainingModules,
} from "../data/report";

/* ================================================================== */
/* PORTADA                                                             */
/* ================================================================== */

export function Cover() {
  return (
    <Sheet id="portada" className="mb-8">
      <div className="grid-paper relative bg-gradient-to-br from-brand-100 via-brand-50 to-white px-7 pt-8 pb-10 sm:px-12 sm:pt-10">
        <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-brand-200/40 blur-3xl" />

        {/* Cabecera de marcas */}
        <div className="relative flex flex-wrap items-center justify-between gap-6 border-b border-brand-200/70 pb-6">
          <div>
            <BypLogo className="h-11 sm:h-12" />
            <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-brand-600">
              Ejecutor · PMO
            </p>
          </div>

          <div className="hidden flex-col items-center gap-1 sm:flex">
            <span className="h-8 w-px bg-brand-200" />
            <span className="text-[9.5px] font-semibold uppercase tracking-[0.2em] text-brand-400">
              En alianza con
            </span>
            <span className="h-8 w-px bg-brand-200" />
          </div>

          <div className="text-right">
            <EmpowerLinkLogo className="ml-auto h-10 sm:h-11" />
            <p className="mt-2 text-[10px] font-semibold uppercase tracking-[0.18em] text-brand-600">
              Sponsor
            </p>
          </div>
        </div>

        {/* Título */}
        <div className="relative mt-9 max-w-3xl">
          <div className="flex flex-wrap items-center gap-2">
            <Eyebrow>Informe Final</Eyebrow>
            <Eyebrow className="border-mint-200 bg-mint-100 text-mint-700">{meta.standard}</Eyebrow>
          </div>

          <h1 className="mt-5 font-display text-[38px] leading-[1.08] font-medium tracking-tight text-brand-900 sm:text-[52px]">
            {meta.docTitle}
          </h1>

          <p className="mt-5 text-[15px] leading-relaxed text-ink-700">
            Propuesta de dirección de proyecto para el despliegue, gobernanza y escalamiento
            controlado de la operación BPO en Venezuela bajo un modelo de canal dual.
          </p>
        </div>

        {/* Proyecto */}
        <div className="relative mt-8 rounded-2xl border border-brand-200 bg-white/80 p-6 backdrop-blur-sm">
          <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-brand-500">
            Proyecto
          </p>
          <p className="mt-1.5 font-display text-[24px] leading-tight font-medium text-brand-900 sm:text-[28px]">
            {meta.project}
          </p>
          <p className="mt-1 text-[13.5px] text-ink-500">{meta.projectSub}</p>

          <div className="mt-5 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-brand-150 pt-5 sm:grid-cols-4">
            {[
              { k: "ID de proyecto", v: meta.id },
              { k: "Sponsor", v: meta.sponsor },
              { k: "Ejecutor y PMO", v: meta.executor },
              { k: "Fecha de emisión", v: meta.date },
            ].map((item) => (
              <div key={item.k}>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-brand-500">
                  {item.k}
                </p>
                <p className="mt-1 text-[13px] font-medium text-brand-900">{item.v}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Banda de clasificación */}
        <div className="relative mt-5 flex flex-wrap items-center gap-3 rounded-xl border border-amber-soft-200 bg-amber-soft-100/70 px-4 py-3">
          <span className="flex h-6 w-6 items-center justify-center rounded-md bg-amber-soft-200 text-amber-soft-600">
            <svg viewBox="0 0 20 20" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth={1.9}>
              <rect x="4" y="8.5" width="12" height="8" rx="2" />
              <path d="M7 8.5V6a3 3 0 0 1 6 0v2.5" />
            </svg>
          </span>
          <p className="text-[12px] font-semibold tracking-tight text-amber-soft-600">
            {meta.classification}
          </p>
          <span className="hidden h-3.5 w-px bg-amber-soft-200 sm:block" />
          <p className="text-[12px] text-ink-500">
            Versión {meta.version} · {meta.status}
          </p>
        </div>
      </div>

      {/* Control documental + índice */}
      <div className="grid gap-0 border-t border-brand-150 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
        <div className="border-b border-brand-150 px-7 py-8 sm:px-10 lg:border-r lg:border-b-0">
          <SubTitle n="A">Control del documento</SubTitle>
          <dl className="divide-y divide-brand-100 overflow-hidden rounded-xl border border-brand-200">
            {docControl.map((row) => (
              <div key={row.label} className="flex items-baseline justify-between gap-4 bg-white px-4 py-2.5">
                <dt className="text-[11.5px] font-medium tracking-tight text-ink-500">{row.label}</dt>
                <dd className="text-right text-[12.5px] font-medium text-brand-900">{row.value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-[11.5px] leading-relaxed text-ink-400">
            Documento de propuesta emitido para lectura y decisión del Sponsor. No incorpora bloques de
            firma; la formalización se realizará mediante los instrumentos contractuales del proyecto.
          </p>
        </div>

        <div className="px-7 py-8 sm:px-10">
          <SubTitle n="B">Contenido del informe</SubTitle>
          <ol className="space-y-1">
            {toc.map((item) => (
              <li key={item.id}>
                <a
                  href={`#${item.id}`}
                  className="group flex items-center gap-3 rounded-lg px-3 py-2.5 transition-colors hover:bg-brand-50"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-brand-200 bg-brand-50 text-[11px] font-semibold text-brand-600 transition-colors group-hover:border-brand-300 group-hover:bg-white">
                    {item.num}
                  </span>
                  <span className="text-[13px] font-medium text-ink-700 transition-colors group-hover:text-brand-800">
                    {item.title}
                  </span>
                  <span className="ml-auto hidden h-px flex-1 bg-brand-150 sm:block" />
                </a>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </Sheet>
  );
}

/* ================================================================== */
/* 1. PROJECT CHARTER                                                  */
/* ================================================================== */

export function SectionCharter() {
  return (
    <Sheet id="charter" breakBefore>
      <SectionHeader
        num="1"
        title="Project Charter"
        subtitle="Acta de constitución del proyecto: propósito, justificación estratégica, objetivos SMART, límites de alcance y enfoque de dirección."
      />
      <Body className="space-y-10">
        {/* 1.1 */}
        <div>
          <SubTitle n="1.1">Propósito y justificación estratégica (Business Case)</SubTitle>
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
            <div className="space-y-4">
              <Prose>
                El proyecto establece y escala una infraestructura operativa BPO dual en Venezuela:{" "}
                <strong className="font-semibold text-brand-800">B2C</strong> para agentes individuales
                en hogares y <strong className="font-semibold text-brand-800">B2B</strong> para comercios
                en sectores informales o semi-informales (construcción, agricultura y sector automotriz).
              </Prose>
              <Prose>
                El modelo de gestión opera bajo un enfoque{" "}
                <strong className="font-semibold text-brand-800">100 % orientado a resultados
                (Managed Outcomes)</strong>, eliminando el control de jornada y la microgestión diaria
                para proteger jurídicamente a las partes frente a riesgos de reclasificación laboral en
                Venezuela, salvaguardando la inversión en hardware (CapEx) de EmpowerLink y garantizando
                la trazabilidad, privacidad y calidad técnica del dato capturado.
              </Prose>
            </div>

            <div className="grid grid-cols-2 gap-3 self-start">
              {[
                { k: "Canal dual", v: "B2C + B2B", t: "brand" as const },
                { k: "Modelo", v: "Managed Outcomes", t: "mint" as const },
                { k: "Horizonte", v: "120 días", t: "brand" as const },
                { k: "Gobernanza", v: "4 Stage-Gates", t: "gold" as const },
              ].map((c) => (
                <div
                  key={c.k}
                  className="rounded-xl border border-brand-200 bg-gradient-to-br from-brand-50 to-white px-4 py-3.5"
                >
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-brand-500">
                    {c.k}
                  </p>
                  <p className="mt-1 text-[14.5px] font-semibold tracking-tight text-brand-900">{c.v}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 1.2 */}
        <div>
          <SubTitle n="1.2" hint="objetivos SMART">
            Objetivos estratégicos
          </SubTitle>
          <div className="grid gap-3 sm:grid-cols-2">
            {objectives.map((o, idx) => (
              <div
                key={o.n}
                className={`avoid-break rounded-xl border border-brand-200 bg-white p-5 transition-shadow hover:shadow-[0_10px_30px_-20px_rgba(18,41,63,0.4)] ${
                  idx === objectives.length - 1 ? "sm:col-span-2" : ""
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-100 text-[11px] font-semibold text-brand-700">
                      {o.n}
                    </span>
                    <h4 className="text-[13.5px] font-semibold tracking-tight text-brand-900">
                      {o.title}
                    </h4>
                  </div>
                  <Pill tone="mint">{o.tag}</Pill>
                </div>
                <p className="mt-2.5 text-[12.8px] leading-relaxed text-ink-700">{o.text}</p>
              </div>
            ))}
          </div>
        </div>

        {/* 1.3 */}
        <div>
          <SubTitle n="1.3" hint="scope boundaries">
            Alcance del proyecto
          </SubTitle>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="avoid-break overflow-hidden rounded-xl border border-mint-200">
              <div className="flex items-center gap-2 border-b border-mint-200 bg-mint-100 px-4 py-2.5">
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-mint-600 text-white">
                  <CheckIcon className="h-3 w-3" />
                </span>
                <p className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-mint-700">
                  Incluido · In scope
                </p>
              </div>
              <ul className="space-y-2.5 bg-white px-4 py-4">
                {scopeIn.map((s) => (
                  <li key={s} className="flex gap-2.5 text-[12.7px] leading-relaxed text-ink-700">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-mint-600" />
                    {s}
                  </li>
                ))}
              </ul>
            </div>

            <div className="avoid-break overflow-hidden rounded-xl border border-rose-soft-200">
              <div className="flex items-center gap-2 border-b border-rose-soft-200 bg-rose-soft-100 px-4 py-2.5">
                <span className="flex h-5 w-5 items-center justify-center rounded-md bg-rose-soft-600 text-white">
                  <CrossIcon className="h-3 w-3" />
                </span>
                <p className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-rose-soft-600">
                  Excluido · Out of scope
                </p>
              </div>
              <ul className="space-y-2.5 bg-white px-4 py-4">
                {scopeOut.map((s) => (
                  <li key={s} className="flex gap-2.5 text-[12.7px] leading-relaxed text-ink-700">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-rose-soft-600" />
                    {s}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* 1.3b · Control vs. No Control */}
        <div>
          <SubTitle n="1.3b" hint="marco de compromisos">
            Lo que ByP controla vs. lo que no controla
          </SubTitle>
          <Prose className="mb-4">
            La distinción entre lo que ByP Solutions controla directamente y lo que depende del entorno
            es fundamental para definir los compromisos contractuales. ByP gestiona y es responsable de la
            capacidad productiva dentro de los factores bajo su control; la velocidad de incorporación de
            comercios B2B queda fuera de su control directo.
          </Prose>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="avoid-break overflow-hidden rounded-xl border border-mint-200">
              <div className="flex items-center gap-2 border-b border-mint-200 bg-mint-100 px-4 py-2.5">
                <CheckIcon className="h-3.5 w-3.5 text-mint-700" />
                <p className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-mint-700">
                  Lo que ByP controla
                </p>
              </div>
              <ul className="space-y-2.5 bg-white px-4 py-4">
                {bypControls.map((s) => (
                  <li key={s} className="flex gap-2.5 text-[12.7px] leading-relaxed text-ink-700">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-mint-600" />
                    {s}
                  </li>
                ))}
              </ul>
            </div>
            <div className="avoid-break overflow-hidden rounded-xl border border-amber-soft-200">
              <div className="flex items-center gap-2 border-b border-amber-soft-200 bg-amber-soft-100 px-4 py-2.5">
                <CrossIcon className="h-3.5 w-3.5 text-amber-soft-600" />
                <p className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-amber-soft-600">
                  Lo que ByP NO controla
                </p>
              </div>
              <ul className="space-y-2.5 bg-white px-4 py-4">
                {bypNoControls.map((s) => (
                  <li key={s} className="flex gap-2.5 text-[12.7px] leading-relaxed text-ink-700">
                    <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-amber-soft-600" />
                    {s}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        {/* 1.3c · Hardware como unidad de capacidad */}
        <div>
          <SubTitle n="1.3c" hint="unidad de crecimiento">
            Hardware como unidad de capacidad productiva
          </SubTitle>
          <Prose className="mb-4">
            Cada unidad de captura desplegada (1 celular + 1 headmount) representa una capacidad
            productiva mensual orientativa de <strong className="font-semibold text-brand-800">~100 horas aprobadas</strong>,
            sujeto a disponibilidad de actividad elegible, continuidad operativa, calidad y aprobación
            del dato por EmpowerLink.
            Un sitio comercial podrá albergar múltiples unidades de captura, sujeto a aprobación
            y disponibilidad de hardware por parte del Sponsor, lo que permite escalar la producción
            sin necesidad de multiplicar establecimientos.
          </Prose>
          <TableWrap>
            <table className="w-full min-w-[320px] border-collapse">
              <thead>
                <tr>
                  <Th className="w-[50%]">Unidades de captura activas</Th>
                  <Th className="w-[50%]" align="center">Capacidad productiva orientativa</Th>
                </tr>
              </thead>
              <tbody>
                {hardwareCapacity.map((h) => (
                  <tr key={h.units} className="bg-white">
                    <Td className="tabular font-semibold text-brand-900 text-center">{h.units}</Td>
                    <Td align="center">
                      <Pill tone="mint">{h.hours}</Pill>
                    </Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
          <div className="avoid-break mt-5 overflow-hidden rounded-xl border border-brand-200">
            <div className="border-b border-brand-200 bg-brand-100/70 px-4 py-2.5">
              <p className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-brand-800">
                Protocolo de utilización por unidad de captura
              </p>
            </div>
            <table className="w-full border-collapse">
              <thead>
                <tr>
                  <Th className="w-[30%]">Nivel</Th>
                  <Th className="w-[25%]">Horas / mes</Th>
                  <Th className="w-[45%]">Acción</Th>
                </tr>
              </thead>
              <tbody>
                <tr className="bg-mint-100/40">
                  <Td><Pill tone="mint">🟢 Objetivo operativo</Pill></Td>
                  <Td className="tabular font-semibold text-mint-700">≥ 100 h/mes</Td>
                  <Td className="text-ink-700">Sin acción. Producción dentro de parámetros.</Td>
                </tr>
                <tr className="bg-amber-soft-100/40">
                  <Td><Pill tone="gold">🟡 Zona de revisión</Pill></Td>
                  <Td className="tabular font-semibold text-amber-soft-600">60 – 99 h/mes</Td>
                  <Td className="text-ink-700">Análisis de causa raíz y optimización operativa.</Td>
                </tr>
                <tr className="bg-rose-soft-100/40">
                  <Td><Pill tone="rose">🔴 Zona de reasignación</Pill></Td>
                  <Td className="tabular font-semibold text-rose-soft-600">&lt; 60 h/mes</Td>
                  <Td className="text-ink-700">Reubicación del hardware a otro agente o sitio con capacidad productiva demostrada.</Td>
                </tr>
              </tbody>
            </table>
          </div>

          <Callout tone="brand" title="Compromiso de ByP Solutions">
            No comprometemos un número fijo de nuevos sitios B2B por mes. ByP Solutions se compromete
            a gestionar la operación con un objetivo productivo orientativo de ~100 horas aprobadas
            mensuales por unidad de captura activa, sujeto a disponibilidad de actividad elegible,
            continuidad operativa, calidad y aprobación del dato por EmpowerLink. Adicionalmente:
            desarrollo progresivo del canal; activación únicamente de sitios que cumplan los requisitos;
            calidad y cumplimiento documental; administración del hardware entregado; reporte mensual
            de utilización; reemplazo/reasignación cuando un equipo permanezca subutilizado; y
            crecimiento progresivo conforme exista capacidad real de incorporación.
          </Callout>
        </div>

        {/* 1.4 */}
        <div>
          <SubTitle n="1.4">Enfoque de dirección y ciclo de vida</SubTitle>
          <Prose className="mb-5">
            Se adopta un <strong className="font-semibold text-brand-800">enfoque híbrido adaptativo</strong>{" "}
            estructurado en Stage-Gates (puertas de decisión). El avance entre fases está condicionado a
            métricas objetivas de calidad, estabilidad técnica y conformidad jurídica. El Project Manager
            posee la autoridad explícita de pausar o ralentizar el escalamiento si los umbrales de calidad
            o seguridad contractual no se satisfacen en un 100 %.
          </Prose>

          <div className="avoid-break relative rounded-2xl border border-brand-200 bg-gradient-to-b from-brand-50 to-white p-6">
            <div className="absolute top-[86px] right-10 left-10 hidden h-px bg-gradient-to-r from-brand-200 via-brand-300 to-brand-200 lg:block" />
            <div className="relative grid gap-5 lg:grid-cols-4">
              {gates.map((g) => (
                <div key={g.code} className="text-center lg:text-left">
                  <div className="flex items-center justify-center gap-2 lg:justify-start">
                    <Pill tone="brand">{g.code}</Pill>
                    <span className="text-[11px] font-semibold text-ink-400">{g.day}</span>
                  </div>
                  <div className="mt-4 flex justify-center lg:justify-start">
                    <span className="relative flex h-4 w-4 items-center justify-center rounded-full border-2 border-brand-400 bg-white">
                      <span className="h-1.5 w-1.5 rounded-full bg-brand-500" />
                    </span>
                  </div>
                  <p className="mt-3.5 text-[13.5px] font-semibold tracking-tight text-brand-900">
                    {g.title}
                  </p>
                  <ul className="mt-2 space-y-1">
                    {g.items.map((it) => (
                      <li key={it} className="text-[12px] leading-relaxed text-ink-500">
                        {it}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>
        </div>
      </Body>
    </Sheet>
  );
}

/* ================================================================== */
/* 2. PLAN DE ADQUISICIONES                                            */
/* ================================================================== */

export function SectionProcurement() {
  return (
    <Sheet id="procurement" breakBefore>
      <SectionHeader
        num="2"
        title="Plan de Adquisiciones y Estructura Legal de Pagos"
        subtitle="Resolución del conflicto jurídico-operativo entre el régimen de Hábeas Data colombiano y la práctica mercantil venezolana mediante el Modelo de Pago Escindido (Bifurcado)."
      />
      <Body className="space-y-10">
        {/* 2.1 */}
        <div>
          <SubTitle n="2.1">Conflicto jurídico-operativo y estrategia de resolución</SubTitle>

          <div className="grid gap-4 lg:grid-cols-2">
            <Callout tone="rose" title="El desafío">
              La Ley de Protección de Datos Personales de Colombia exige que la compensación por la captura
              de datos sea recibida de forma directa y trazable por el titular de la información (el
              trabajador). En contraste, el mercado venezolano presenta empresas con esquemas laborales
              informales donde el propietario exige centralizar el pago de su establecimiento. Un modelo
              donde el dueño intermediara el pago del trabajador creaba un riesgo inaceptable bajo Hábeas Data.
            </Callout>
            <Callout tone="mint" title="La solución PMI">
              <strong className="font-semibold text-mint-700">
                Modelo de Pago Escindido (Bifurcado):
              </strong>{" "}
              EmpowerLink paga directamente al propietario B2B (fee de locación) y a los agentes B2C.
              ByP Solutions paga directamente a cada capturador B2B en cuenta propia. El propietario
              <strong> nunca toca ni intermedia</strong> el dinero del trabajador, eliminando el riesgo
              de retención y garantizando trazabilidad individual bajo Hábeas Data.
            </Callout>
          </div>

          {/* Diagrama de flujo de pagos escindidos */}
          <div className="avoid-break mt-6 rounded-2xl border border-brand-200 bg-gradient-to-b from-brand-50/70 to-white px-5 py-7 sm:px-8">
            <p className="mb-5 text-center text-[10.5px] font-semibold uppercase tracking-[0.16em] text-brand-500">
              Flujo de pago escindido (bifurcado)
            </p>

            <div className="mx-auto max-w-md">
              <FlowNode title="EmpowerLink BPO" subtitle="Sponsor · Pago directo" tone="brand" />
            </div>

            <div className="mt-2 flex justify-center">
              <div className="flex w-full max-w-2xl items-start">
                <div className="flex-1"><ArrowDown /></div>
                <div className="flex-1"><ArrowDown /></div>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <p className="text-center text-[10.5px] font-semibold uppercase tracking-[0.12em] text-brand-500">
                  Canal B2C
                </p>
                <FlowNode title="Agentes B2C" subtitle="Pago directo · USD 2.00–2.50/h" tone="mint" />
              </div>
              <div className="space-y-2">
                <p className="text-center text-[10.5px] font-semibold uppercase tracking-[0.12em] text-brand-500">
                  Canal B2B · Fee de locación
                </p>
                <FlowNode title="Propietario del comercio" subtitle="Fee locación + custodia + supervisión" tone="gold" />
              </div>
            </div>

            <div className="mt-5 border-t border-brand-200 pt-5">
              <p className="mb-3 text-center text-[10.5px] font-semibold uppercase tracking-[0.16em] text-lilac-600">
                ByP Solutions · dispersión de compensación
              </p>
              <div className="mx-auto max-w-md">
                <FlowNode title="ByP Solutions" subtitle="PMO · Dispersión directa" tone="lilac" />
              </div>
              <ArrowDown />
              <div className="grid gap-4 sm:grid-cols-2">
                <FlowNode title="Capturadores B2B" subtitle="Compensación por datos · cuenta propia" tone="mint" />
                <FlowNode title="Agentes B2C" subtitle="Bonos voluntarios (≥ Nivel Destacado)" tone="mint" />
              </div>
            </div>
          </div>

          {/* Mecánica */}
          <div className="mt-6">
            <p className="mb-3 text-[12.5px] font-semibold tracking-tight text-brand-900">
              Mecánica operativa del modelo de pago escindido
            </p>
            <div className="space-y-3">
              {paymentSteps.map((s) => (
                <div
                  key={s.n}
                  className="avoid-break flex gap-4 rounded-xl border border-brand-200 bg-white p-4"
                >
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-brand-100 text-[12px] font-semibold text-brand-700">
                    {s.n}
                  </span>
                  <div>
                    <p className="text-[13px] font-semibold tracking-tight text-brand-900">{s.title}</p>
                    <p className="mt-1 text-[12.7px] leading-relaxed text-ink-700">{s.text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 2.2 */}
        <div>
          <SubTitle n="2.2">Cuadro comparativo de estrategias de procurement</SubTitle>
          <TableWrap>
            <table className="w-full min-w-[840px] border-collapse">
              <thead>
                <tr>
                  <Th className="w-[16%]">Opción evaluada</Th>
                  <Th className="w-[28%]">Mecanismo legal</Th>
                  <Th className="w-[12%]" align="center">Viabilidad técnica</Th>
                  <Th className="w-[26%]">Riesgo legal</Th>
                  <Th className="w-[18%]" align="center">Decisión PMI</Th>
                </tr>
              </thead>
              <tbody>
                {procurementOptions.map((o) => {
                  const approved = o.state === "approved";
                  return (
                    <tr key={o.code} className={approved ? "bg-mint-100/50" : "bg-white"}>
                      <Td>
                        <span className="block text-[10.5px] font-semibold uppercase tracking-[0.1em] text-brand-500">
                          {o.code}
                        </span>
                        <span className="mt-0.5 block text-[12.8px] font-semibold text-brand-900">
                          {o.name}
                        </span>
                      </Td>
                      <Td>{o.mechanism}</Td>
                      <Td align="center">{o.viability}</Td>
                      <Td>
                        <Pill
                          tone={o.riskLevel === "low" ? "mint" : o.riskLevel === "mid" ? "gold" : "rose"}
                        >
                          {o.risk}
                        </Pill>
                      </Td>
                      <Td align="center">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11.5px] font-semibold ${
                            approved
                              ? "bg-mint-600 text-white"
                              : o.state === "reserve"
                                ? "bg-amber-soft-100 text-amber-soft-600"
                                : "bg-rose-soft-100 text-rose-soft-600"
                          }`}
                        >
                          {approved ? <CheckIcon className="h-3 w-3" /> : null}
                          {o.decision}
                        </span>
                      </Td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </TableWrap>
        </div>

        {/* 2.3 */}
        <div>
          <SubTitle n="2.3">Modelo de hardware en comodato</SubTitle>
          <TableWrap>
            <table className="w-full min-w-[760px] border-collapse">
              <thead>
                <tr>
                  <Th className="w-[13%]">Elemento</Th>
                  <Th className="w-[15%]">Propiedad legal</Th>
                  <Th className="w-[23%]">Custodio responsable</Th>
                  <Th className="w-[22%]">Instrumento legal</Th>
                  <Th className="w-[27%]">Garantía / penalidad</Th>
                </tr>
              </thead>
              <tbody>
                {hardwareRows.map((h) => (
                  <tr key={h.element} className="bg-white">
                    <Td className="font-semibold text-brand-900">{h.element}</Td>
                    <Td>
                      <Pill tone="lilac">{h.owner}</Pill>
                    </Td>
                    <Td>{h.custodian}</Td>
                    <Td>{h.instrument}</Td>
                    <Td>{h.penalty}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableWrap>
        </div>

        {/* 2.4 */}
        <div>
          <SubTitle n="2.4" hint="Minute Data Baker Data">
            Programa de capacitación
          </SubTitle>
          <Prose className="mb-5">
            El proceso de activación B2B exige la certificación obligatoria de los seis módulos previa a
            la entrega del hardware en comodato. Ningún sitio entra en producción sin acta de activación
            emitida.
          </Prose>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {trainingModules.map((m) => (
              <div
                key={m.n}
                className="avoid-break relative overflow-hidden rounded-xl border border-brand-200 bg-white p-4"
              >
                <span className="absolute top-0 right-0 rounded-bl-lg bg-brand-100 px-2 py-1 text-[10px] font-semibold tracking-widest text-brand-600">
                  {m.n}
                </span>
                <p className="pr-8 text-[13px] font-semibold tracking-tight text-brand-900">{m.title}</p>
                <ul className="mt-2 space-y-1">
                  {m.items.map((i) => (
                    <li key={i} className="flex gap-2 text-[12.2px] leading-relaxed text-ink-500">
                      <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-brand-300" />
                      {i}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
      </Body>
    </Sheet>
  );
}
