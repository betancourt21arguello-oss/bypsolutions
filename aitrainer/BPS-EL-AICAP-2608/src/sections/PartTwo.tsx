import { Fragment } from "react";
import {
  Body,
  BypLogo,
  Callout,
  CheckIcon,
  EmpowerLinkLogo,
  Eyebrow,
  Pill,
  Prose,
  SectionHeader,
  Sheet,
  SubTitle,
  TableWrap,
  Td,
  Th,
  type Tone,
} from "../components/primitives";
import {
  gateChecklist,
  incentiveTiers,
  kpiB2B,
  kpiB2C,
  meta,
  raciColumns,
  raciGroups,
  ragDimensions,
  risks,
  type RaciValue,
} from "../data/report";

/* ================================================================== */
/* 3. REGISTRO DE RIESGOS                                              */
/* ================================================================== */

function severityTone(score: number): { tone: Tone; label: string; dot: string } {
  if (score >= 6) return { tone: "rose", label: "Crítico", dot: "bg-rose-soft-600" };
  if (score >= 4) return { tone: "gold", label: "Moderado", dot: "bg-amber-soft-600" };
  return { tone: "mint", label: "Bajo", dot: "bg-mint-600" };
}

function HeatMap() {
  const cells: { p: number; i: number; ids: string[] }[] = [];
  for (let p = 3; p >= 1; p--) {
    for (let i = 1; i <= 3; i++) {
      cells.push({ p, i, ids: risks.filter((r) => r.p === p && r.i === i).map((r) => r.id) });
    }
  }
  const bg = (score: number) =>
    score >= 6 ? "bg-rose-soft-100 border-rose-soft-200" : score >= 3 ? "bg-amber-soft-100 border-amber-soft-200" : "bg-mint-100 border-mint-200";

  return (
    <div className="avoid-break rounded-xl border border-brand-200 bg-white p-5">
      <p className="mb-4 text-[11.5px] font-semibold uppercase tracking-[0.12em] text-brand-600">
        Matriz de exposición P × I
      </p>
      <div className="flex gap-3">
        <div className="flex flex-col justify-between py-1 text-[9.5px] font-semibold tracking-widest text-brand-400">
          <span>P3</span>
          <span>P2</span>
          <span>P1</span>
        </div>
        <div className="grid flex-1 grid-cols-3 gap-1.5">
          {cells.map((c) => {
            const score = c.p * c.i;
            return (
              <div
                key={`${c.p}-${c.i}`}
                className={`flex h-14 flex-col items-center justify-center gap-1 rounded-lg border ${bg(score)}`}
              >
                <span className="text-[10px] font-semibold text-ink-400">{score}</span>
                <span className="flex flex-wrap justify-center gap-1">
                  {c.ids.map((id) => (
                    <span
                      key={id}
                      className="rounded bg-white/80 px-1 text-[9.5px] font-semibold text-brand-800"
                    >
                      {id}
                    </span>
                  ))}
                </span>
              </div>
            );
          })}
        </div>
      </div>
      <div className="mt-2 flex justify-end gap-8 pr-1 text-[9.5px] font-semibold tracking-widest text-brand-400">
        <span>I1</span>
        <span>I2</span>
        <span>I3</span>
      </div>
    </div>
  );
}

export function SectionRisks() {
  const critical = risks.filter((r) => r.p * r.i >= 6).length;
  const moderate = risks.length - critical;

  return (
    <Sheet id="risks" breakBefore>
      <SectionHeader
        num="3"
        title="Registro Integrado de Riesgos"
        subtitle="Escala de evaluación — Probabilidad (P): 1 baja a 3 alta · Impacto (I): 1 bajo a 3 muy alto · Severity Score = P × I."
      />
      <Body className="space-y-8">
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          <div className="grid grid-cols-3 gap-3 self-start">
            {[
              { k: "Riesgos registrados", v: String(risks.length), t: "brand" as Tone },
              { k: "Nivel crítico", v: String(critical), t: "rose" as Tone },
              { k: "Nivel moderado", v: String(moderate), t: "gold" as Tone },
            ].map((c) => (
              <div key={c.k} className="rounded-xl border border-brand-200 bg-white px-4 py-4 text-center">
                <p className="font-display text-[30px] leading-none font-medium text-brand-800">{c.v}</p>
                <p className="mt-2 text-[10.5px] leading-tight font-semibold uppercase tracking-[0.1em] text-brand-500">
                  {c.k}
                </p>
                <span
                  className={`mx-auto mt-2 block h-1 w-8 rounded-full ${
                    c.t === "rose" ? "bg-rose-soft-600" : c.t === "gold" ? "bg-amber-soft-600" : "bg-brand-400"
                  }`}
                />
              </div>
            ))}
          </div>
          <HeatMap />
        </div>

        <div className="space-y-3">
          {risks.map((r) => {
            const score = r.p * r.i;
            const sev = severityTone(score);
            return (
              <article
                key={r.id}
                className="avoid-break overflow-hidden rounded-xl border border-brand-200 bg-white"
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-brand-100 bg-brand-50/60 px-4 py-3">
                  <span className="flex h-7 min-w-[2.6rem] items-center justify-center rounded-lg bg-brand-800 px-2 text-[11.5px] font-semibold text-white">
                    {r.id}
                  </span>
                  <h4 className="flex-1 text-[13.4px] font-semibold tracking-tight text-brand-900">
                    {r.risk}
                  </h4>
                  <Pill tone="slate">{r.category}</Pill>
                  <div className="flex items-center gap-1.5 tabular">
                    <span className="rounded-md border border-brand-200 bg-white px-2 py-0.5 text-[11px] font-medium text-ink-500">
                      P {r.p}
                    </span>
                    <span className="rounded-md border border-brand-200 bg-white px-2 py-0.5 text-[11px] font-medium text-ink-500">
                      I {r.i}
                    </span>
                    <span
                      className={`flex h-6 w-7 items-center justify-center rounded-md text-[12px] font-bold text-white ${sev.dot}`}
                    >
                      {score}
                    </span>
                  </div>
                  <Pill tone={sev.tone}>{sev.label}</Pill>
                </div>

                <div className="grid gap-x-6 gap-y-3 px-4 py-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
                  <div>
                    <p className="mb-1 flex items-center gap-2 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-brand-500">
                      Plan de respuesta
                      <Pill tone="brand">{r.strategy}</Pill>
                    </p>
                    <p className="text-[12.7px] leading-relaxed text-ink-700">{r.response}</p>
                  </div>
                  <div className="space-y-3 lg:border-l lg:border-brand-100 lg:pl-6">
                    <div>
                      <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-brand-500">
                        Trigger / disparador
                      </p>
                      <p className="mt-1 text-[12.4px] leading-relaxed text-ink-700">{r.trigger}</p>
                    </div>
                    <div>
                      <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-brand-500">
                        Responsable
                      </p>
                      <p className="mt-1 text-[12.4px] font-medium text-brand-800">{r.owner}</p>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </Body>
    </Sheet>
  );
}

/* ================================================================== */
/* 4. MATRIZ RACI                                                      */
/* ================================================================== */

const raciStyle: Record<string, string> = {
  R: "bg-brand-600 text-white",
  A: "bg-brand-900 text-white",
  "A/R": "bg-gradient-to-br from-brand-900 to-brand-600 text-white",
  C: "bg-mint-100 text-mint-700 border border-mint-200",
  I: "bg-brand-50 text-brand-400 border border-brand-150",
};

function RaciChip({ v }: { v: RaciValue }) {
  if (!v) return <span className="text-ink-400">—</span>;
  return (
    <span
      className={`inline-flex h-6 min-w-[2rem] items-center justify-center rounded-md px-1.5 text-[10.5px] font-bold tracking-tight ${raciStyle[v]}`}
    >
      {v}
    </span>
  );
}

export function SectionRaci() {
  return (
    <Sheet id="raci" breakBefore>
      <SectionHeader
        num="4"
        title="Matriz RACI de Asignación de Responsabilidades"
        subtitle="Distribución formal de responsabilidad, autoridad, consulta e información por entregable y fase del ciclo de vida."
      />
      <Body className="space-y-6">
        <div className="avoid-break flex flex-wrap items-center gap-2.5">
          {[
            { k: "R", d: "Responsable de ejecutar" },
            { k: "A", d: "Autoridad / aprueba" },
            { k: "A/R", d: "Aprueba y ejecuta" },
            { k: "C", d: "Consultado" },
            { k: "I", d: "Informado" },
          ].map((l) => (
            <span
              key={l.k}
              className="inline-flex items-center gap-2 rounded-lg border border-brand-150 bg-brand-50/60 py-1 pr-3 pl-1"
            >
              <RaciChip v={l.k as RaciValue} />
              <span className="text-[11.5px] text-ink-500">{l.d}</span>
            </span>
          ))}
        </div>

        <TableWrap>
          <table className="w-full min-w-[720px] border-collapse">
            <thead>
              <tr>
                <Th className="w-[31%]">Entregable / actividad</Th>
                {raciColumns.map((c) => (
                  <Th key={c} align="center" className="w-[11.5%]">
                    {c.split("\n").map((line, i) => (
                      <span key={line} className={i === 1 ? "block font-normal normal-case tracking-normal text-brand-500" : "block"}>
                        {line}
                      </span>
                    ))}
                  </Th>
                ))}
              </tr>
            </thead>
            <tbody>
              {raciGroups.map((g) => (
                <Fragment key={g.phase}>
                  <tr>
                    <td
                      colSpan={7}
                      className="border-b border-brand-200 bg-brand-50 px-3.5 py-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-brand-700"
                    >
                      {g.phase}
                    </td>
                  </tr>
                  {g.rows.map((row) => (
                    <tr key={row.activity} className="bg-white">
                      <Td className="font-medium text-ink-700">{row.activity}</Td>
                      {row.values.map((v, i) => (
                        <Td key={`${row.activity}-${i}`} align="center">
                          <RaciChip v={v} />
                        </Td>
                      ))}
                     </tr>
                   ))}
                 </Fragment>
               ))}
             </tbody>
          </table>
        </TableWrap>

        <Callout tone="brand" title="Nota de gobernanza">
          La decisión de transición entre Stage-Gates es <strong>aprobada por EmpowerLink</strong> sobre la
          recomendación formal del Project Manager de ByP Solutions. Ninguna cohorte avanza sin evidencia
          documental de calidad, conformidad legal y trazabilidad de pagos. El canal B2B crece
          orgánicamente; no existen cuotas mensuales de adquisición ni fuerza comercial masiva.
        </Callout>
      </Body>
    </Sheet>
  );
}

/* ================================================================== */
/* 5. INCENTIVOS                                                       */
/* ================================================================== */

export function SectionIncentives() {
  return (
    <Sheet id="incentives" breakBefore>
      <SectionHeader
        num="5"
        title="Plan de Incentivos Voluntarios · Canal B2C"
        subtitle="Esquema de bonificación 100 % voluntario y no coercitivo, orientado a maximizar el retorno del hardware asignado sin incurrir en subordinación laboral."
      />
      <Body className="space-y-7">
        <TableWrap>
          <table className="w-full min-w-[620px] border-collapse">
            <thead>
              <tr>
                <Th className="w-[20%]">Tramo de rendimiento</Th>
                <Th className="w-[16%]">Horas aprobadas</Th>
                <Th className="w-[20%]">Pago de EmpowerLink</Th>
                <Th className="w-[24%]">Bono de ByP Solutions</Th>
                <Th className="w-[20%]" align="center">Pago total estimado</Th>
              </tr>
            </thead>
            <tbody>
              {incentiveTiers.map((t) => (
                <tr key={t.level} className="bg-white">
                  <Td>
                    <span className="flex items-center gap-2">
                      <span
                        className={`h-2 w-2 rounded-full ${
                          t.accent === "gold"
                            ? "bg-amber-soft-600"
                            : t.accent === "mint"
                              ? "bg-mint-600"
                              : "bg-brand-400"
                        }`}
                      />
                      <span className="font-semibold text-brand-900">{t.level}</span>
                    </span>
                  </Td>
                  <Td className="tabular font-medium">{t.hours}</Td>
                  <Td className="font-medium text-brand-800">{t.empowerRate}</Td>
                  <Td>{t.bypBonus}</Td>
                  <Td align="center">
                    <span className="rounded-md border border-brand-150 bg-brand-50 px-2.5 py-1 text-[11.5px] font-semibold tabular text-brand-700">
                      {t.calc}
                    </span>
                  </Td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>

        <div className="grid gap-4 lg:grid-cols-2">
          <Callout tone="mint" title="1 · No coercitividad">
            Entre 0 y 99 horas, EmpowerLink paga USD 2.00 por hora aprobada. Desde las 100 horas,
            EmpowerLink paga USD 2.50 por hora aprobada. En ambos casos el agente recibe la liquidación
            exacta de sus horas
            aprobadas <strong>sin penalizaciones, llamados de atención ni desvinculación forzada</strong>.
            El incentivo es una oferta abierta, nunca una obligación contractual.
          </Callout>
          <Callout tone="brand" title="2 · Financiamiento">
            El Nivel Cumplimiento no recibe bono de ByP. Los montos voluntarios
            <span className="tabular font-semibold"> [X], [Y], [Z] y [W]</span> aplican desde el Nivel
            Destacado y son asumidos contractualmente por ByP Solutions como costo operacional de
            retención y optimización del uso de activos en comodato.
          </Callout>
        </div>
      </Body>
    </Sheet>
  );
}

/* ================================================================== */
/* 6. REPORTE DE ESTADO MENSUAL (PLANTILLA)                            */
/* ================================================================== */

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-dashed border-brand-300 bg-brand-50/50 px-3 py-2">
      <p className="text-[9.5px] font-semibold uppercase tracking-[0.14em] text-brand-500">{label}</p>
      <p className="mt-0.5 text-[12.5px] font-medium tabular text-brand-800">{value}</p>
    </div>
  );
}

function KpiList({ title, items, tone }: { title: string; items: typeof kpiB2C; tone: Tone }) {
  return (
    <div className="avoid-break overflow-hidden rounded-xl border border-brand-200 bg-white">
      <div
        className={`border-b border-brand-150 px-4 py-2.5 ${
          tone === "mint" ? "bg-mint-100" : "bg-brand-100"
        }`}
      >
        <p className="text-[11.5px] font-semibold uppercase tracking-[0.12em] text-brand-800">{title}</p>
      </div>
      <ul className="divide-y divide-brand-100">
        {items.map((k) => (
          <li key={k.label} className="flex items-center justify-between gap-4 px-4 py-2.5">
            <div>
              <p className="text-[12.5px] font-medium text-ink-700">{k.label}</p>
              <p className="text-[11px] text-ink-400">{k.hint}</p>
            </div>
            <span className="rounded-md border border-brand-150 bg-brand-50 px-2.5 py-1 text-[12px] font-semibold tabular whitespace-nowrap text-brand-700">
              {k.value}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function SectionStatus() {
  return (
    <Sheet id="status" breakBefore>
      <SectionHeader
        num="6"
        title="Reporte de Estado Mensual"
        subtitle="Plantilla oficial de control del proyecto. Los campos entre corchetes se completan en cada periodo de reporte."
      />
      <Body className="space-y-8">
        <div className="rounded-2xl border-2 border-dashed border-brand-300 bg-brand-50/40 p-5 sm:p-7">
          <div className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-brand-200 pb-5">
            <div>
              <Eyebrow>Plantilla · Monthly Status Report</Eyebrow>
              <h3 className="mt-3 font-display text-[24px] leading-tight font-medium text-brand-900">
                Reporte de Estado del Proyecto
              </h3>
              <p className="mt-1 text-[12.5px] text-ink-500">
                {meta.project} · ID {meta.id}
              </p>
            </div>
            <div className="grid w-full max-w-sm grid-cols-2 gap-2">
              <Field label="Periodo" value="[ Mes / Año ]" />
              <Field label="Fecha de corte" value="[ DD/MM/AAAA ]" />
              <Field label="Project Manager" value="[ Nombre PM ]" />
              <Field label="Sponsor" value="EmpowerLink BPO" />
            </div>
          </div>

          {/* 1. RAG */}
          <div className="mb-7">
            <SubTitle n="1">Estado de salud del proyecto (RAG Status)</SubTitle>
            <TableWrap>
              <table className="w-full min-w-[620px] border-collapse">
                <thead>
                  <tr>
                    <Th className="w-[20%]">Dimensión</Th>
                    <Th className="w-[16%]" align="center">Estado</Th>
                    <Th className="w-[14%]" align="center">Tendencia</Th>
                    <Th>Observación ejecutiva</Th>
                  </tr>
                </thead>
                <tbody>
                  {ragDimensions.map((d) => (
                    <tr key={d.dim} className="bg-white">
                      <Td className="font-semibold text-brand-900">{d.dim}</Td>
                      <Td align="center">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="h-3 w-3 rounded-full bg-mint-600" />
                          <span className="h-3 w-3 rounded-full bg-amber-soft-600" />
                          <span className="h-3 w-3 rounded-full bg-rose-soft-600" />
                        </span>
                      </Td>
                      <Td align="center" className="text-[13px] font-semibold text-brand-500">
                        ↗ &nbsp;→&nbsp; ↘
                      </Td>
                      <Td className="text-ink-400">[ {d.note} ]</Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          </div>

          {/* 2. KPIs */}
          <div className="mb-7">
            <SubTitle n="2">Métricas clave de rendimiento (KPIs)</SubTitle>
            <div className="grid gap-4 lg:grid-cols-2">
              <KpiList title="Canal B2C · agentes individuales" items={kpiB2C} tone="brand" />
              <KpiList title="Canal B2B · sitios comerciales" items={kpiB2B} tone="mint" />
            </div>
          </div>

          {/* 3. Gate */}
          <div className="mb-7">
            <SubTitle n="3">Evaluación de Stage-Gate de la fase</SubTitle>
            <div className="avoid-break rounded-xl border border-brand-200 bg-white p-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[12px] font-semibold text-brand-900">Gate actual:</span>
                {["Gate 0", "Gate 1", "Gate 2", "Gate 3"].map((g) => (
                  <span
                    key={g}
                    className="rounded-md border border-dashed border-brand-300 px-2.5 py-1 text-[11.5px] font-medium text-brand-500"
                  >
                    {g}
                  </span>
                ))}
              </div>
              <ul className="mt-4 space-y-2">
                {gateChecklist.map((c) => (
                  <li key={c} className="flex items-center gap-2.5">
                    <span className="flex h-4.5 w-4.5 items-center justify-center rounded border border-brand-300 bg-brand-50 text-brand-600">
                      <CheckIcon className="h-3 w-3" />
                    </span>
                    <span className="text-[12.6px] text-ink-700">{c}</span>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-brand-100 pt-4">
                <span className="text-[12px] font-semibold text-brand-900">Recomendación del PM:</span>
                <Pill tone="mint">Aprobar avance de cohorte</Pill>
                <span className="text-[11.5px] text-ink-400">o</span>
                <Pill tone="gold">Pausar en fase actual</Pill>
              </div>
            </div>
          </div>

          {/* 4. Riesgos */}
          <div className="mb-7">
            <SubTitle n="4">Principales riesgos y acciones de mitigación</SubTitle>
            <TableWrap>
              <table className="w-full min-w-[600px] border-collapse">
                <thead>
                  <tr>
                    <Th className="w-[12%]">Risk ID</Th>
                    <Th className="w-[30%]">Riesgo</Th>
                    <Th className="w-[38%]">Estado de la acción</Th>
                    <Th className="w-[20%]">Responsable</Th>
                  </tr>
                </thead>
                <tbody>
                  {[1, 2, 3].map((i) => (
                    <tr key={i} className="bg-white">
                      <Td className="font-semibold text-brand-500">R[ # ]</Td>
                      <Td className="text-ink-400">[ Descripción del riesgo ]</Td>
                      <Td className="text-ink-400">[ Acción preventiva ejecutada en el periodo ]</Td>
                      <Td className="text-ink-400">[ Owner ]</Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          </div>

          {/* 5. Próximos pasos */}
          <div>
            <SubTitle n="5">Próximos pasos (siguiente periodo)</SubTitle>
            <ol className="space-y-2">
              {[1, 2, 3].map((i) => (
                <li
                  key={i}
                  className="flex items-center gap-3 rounded-lg border border-dashed border-brand-300 bg-white px-4 py-2.5"
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-brand-100 text-[11px] font-semibold text-brand-700">
                    {i}
                  </span>
                  <span className="text-[12.5px] text-ink-400">[ Acción clave {i} ]</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </Body>
    </Sheet>
  );
}

/* ================================================================== */
/* CIERRE                                                              */
/* ================================================================== */

export function ClosingSheet() {
  return (
    <Sheet className="avoid-break">
      <div className="grid-paper bg-gradient-to-br from-white via-brand-50 to-brand-100 px-7 py-10 text-center sm:px-12">
        <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-brand-500">
          Fin del documento
        </p>
        <h3 className="mt-3 font-display text-[24px] leading-tight font-medium text-brand-900 sm:text-[28px]">
          Informe Final de Planificación y Línea Base
        </h3>
        <p className="mx-auto mt-3 max-w-xl text-[13px] leading-relaxed text-ink-500">
          Documento preparado bajo estándares PMI por la PMO de ByP Solutions para EmpowerLink BPO.
          Cualquier modificación al alcance, tarifas o estructura legal aquí descrita deberá tramitarse
          mediante control integrado de cambios.
        </p>

        <div className="mx-auto mt-8 flex max-w-lg items-center justify-center gap-8 border-t border-brand-200 pt-7">
          <div className="text-center">
            <BypLogo className="mx-auto h-9" />
            <p className="mt-2 text-[9.5px] font-semibold uppercase tracking-[0.16em] text-brand-500">
              Ejecutor · PMO
            </p>
          </div>
          <span className="h-10 w-px bg-brand-200" />
          <div className="text-center">
            <EmpowerLinkLogo className="mx-auto h-8" />
            <p className="mt-2 text-[9.5px] font-semibold uppercase tracking-[0.16em] text-brand-500">
              Sponsor
            </p>
          </div>
        </div>

        <p className="mt-7 text-[11px] text-ink-400">
          {meta.id} · Versión {meta.version} · {meta.date} · {meta.classification}
        </p>
      </div>
    </Sheet>
  );
}

export function InlineProse() {
  return <Prose>—</Prose>;
}
