import { db } from "@/db";
import { leads } from "@/db/schema";
import { getSector } from "@/lib/catalog";
import { formatNumber } from "@/lib/scoring";
import { desc } from "drizzle-orm";
import Link from "next/link";

export const dynamic = "force-dynamic";

const SITUATION_LABEL: Record<string, string> = {
  idle: "Tiempos muertos",
  saturated: "Saturados",
  unsure: "Intrigado",
};

const REASON_LABEL: Record<string, string> = {
  voluntary: "Sin compromiso voluntario",
  auth: "Sin garantía de autenticidad",
  volume: "Volumen < 100 h",
  activities: "Sin actividades compatibles",
};

const DAY_LABEL: Record<string, string> = {
  lunes: "Lunes",
  martes: "Martes",
  miercoles: "Miércoles",
  jueves: "Jueves",
  viernes: "Viernes",
};

const WINDOW_LABEL: Record<string, string> = {
  manana: "9:00–12:00",
  tarde: "14:00–18:00",
};

export default async function AdminPage() {
  const rows = await db.select().from(leads).orderBy(desc(leads.createdAt));

  const qualified = rows.filter((row) => row.qualified);
  const waitlist = rows.length - qualified.length;
  const withCall = qualified.filter((row) => row.callDay).length;
  const pipelineUsd = qualified.reduce((sum, row) => sum + row.estimatedMonthlyUsd, 0);

  return (
    <main className="min-h-screen bg-[#e7f4f9] px-4 py-8 text-[#14313e]">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img src="/brand/logo.png" alt="ByP Solutions" className="h-10 w-auto" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4f9dbb]">
                Panel interno
              </p>
              <h1 className="text-2xl font-semibold">Leads del quiz de compatibilidad</h1>
            </div>
          </div>
          <div className="flex gap-2">
            <Link
              href="/catalogo"
              className="rounded-full bg-white px-4 py-2 text-sm font-medium text-[#1a4254] ring-1 ring-[#cfe6ef]"
            >
              Catálogo
            </Link>
            <Link
              href="/"
              className="rounded-full bg-[#1a4254] px-4 py-2 text-sm font-medium text-white"
            >
              Ver quiz
            </Link>
          </div>
        </header>

        <section className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Leads capturados", value: String(rows.length) },
            { label: "Empresas compatibles", value: String(qualified.length) },
            { label: "Llamadas solicitadas", value: `${withCall} / ${qualified.length}` },
            { label: "Pipeline estimado (bruto)", value: `$${formatNumber(pipelineUsd)} USD/mes` },
          ].map((card) => (
            <div key={card.label} className="rounded-2xl bg-white/80 p-5 ring-1 ring-[#cfe6ef]">
              <p className="text-sm text-[#5a7c8c]">{card.label}</p>
              <p className="mt-1 text-2xl font-semibold">{card.value}</p>
            </div>
          ))}
        </section>

        <p className="mt-4 text-xs text-[#5a7c8c]">
          {waitlist} en lista de espera o no compatibles. El índice es transparente: actividades (20) +
          volumen (30) + voluntariedad (25) + autenticidad (25). Califica con los cuatro criterios.
        </p>

        <section className="mt-4 overflow-x-auto rounded-2xl bg-white/80 ring-1 ring-[#cfe6ef]">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-[#d7e7ee] text-xs uppercase tracking-wide text-[#5a7c8c]">
              <tr>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Propietario</th>
                <th className="px-4 py-3">Sector</th>
                <th className="px-4 py-3">Situación</th>
                <th className="px-4 py-3">Volumen</th>
                <th className="px-4 py-3">Estimado</th>
                <th className="px-4 py-3">Compromisos</th>
                <th className="px-4 py-3">Índice</th>
                <th className="px-4 py-3">Estado</th>
                <th className="px-4 py-3">Llamada</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-[#5a7c8c]">
                    Aún no hay leads. El quiz está listo para capturar el primero.
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const sector = getSector(row.sector);
                  return (
                    <tr key={row.id} className="border-t border-[#e7f1f5] align-top">
                      <td className="whitespace-nowrap px-4 py-3 text-[#5a7c8c]">
                        {row.createdAt.toLocaleString("es-MX", {
                          dateStyle: "short",
                          timeStyle: "short",
                        })}
                      </td>
                      <td className="px-4 py-3">
                        <p className="font-medium">{row.ownerName}</p>
                        <p className="text-xs text-[#5a7c8c]">{row.email}</p>
                        {row.phone ? <p className="text-xs text-[#5a7c8c]">{row.phone}</p> : null}
                      </td>
                      <td className="px-4 py-3">
                        <p>
                          {sector?.emoji} {sector?.name ?? row.sector}
                        </p>
                        <p className="text-xs text-[#5a7c8c]">
                          {row.activities.length}{" "}
                          {row.activities.length === 1 ? "actividad" : "actividades"}
                        </p>
                      </td>
                      <td className="px-4 py-3">{SITUATION_LABEL[row.situation] ?? row.situation}</td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <p className="font-medium">{formatNumber(row.totalHours)} h/mes</p>
                        <p className="text-xs text-[#5a7c8c]">
                          {row.workers} × {row.hoursPerWorker} h
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 font-medium">
                        ${formatNumber(row.estimatedMonthlyUsd)}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-col gap-1 text-xs">
                          <Flag ok={row.voluntaryCommitment} label="Voluntariedad" />
                          <Flag ok={row.guaranteesAuthenticity} label="Autenticidad" />
                        </div>
                      </td>
                      <td className="px-4 py-3 font-semibold">{row.fitScore}%</td>
                      <td className="px-4 py-3">
                        <span
                          className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${
                            row.qualified
                              ? "bg-[#e1f6ee] text-[#1f7a5c]"
                              : "bg-[#fff6ee] text-[#9a5b2c]"
                          }`}
                        >
                          {row.qualified ? "Compatible" : "Espera"}
                        </span>
                        {!row.qualified && row.failReason ? (
                          <p className="mt-1 text-[11px] text-[#9a5b2c]">
                            {REASON_LABEL[row.failReason] ?? row.failReason}
                          </p>
                        ) : null}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs">
                        {row.callDay && row.callWindow ? (
                          <>
                            <p className="font-medium text-[#1a4254]">{DAY_LABEL[row.callDay]}</p>
                            <p className="text-[#5a7c8c]">{WINDOW_LABEL[row.callWindow]}</p>
                          </>
                        ) : row.qualified ? (
                          <span className="text-[#9a5b2c]">Pendiente</span>
                        ) : (
                          <span className="text-[#9fb8c3]">—</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </section>
      </div>
    </main>
  );
}

function Flag({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className={`inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 ${
        ok ? "bg-[#e1f6ee] text-[#1f7a5c]" : "bg-[#fff1e8] text-[#9a5b2c]"
      }`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${ok ? "bg-[#2f9b78]" : "bg-[#e4a06f]"}`} />
      {label}
    </span>
  );
}
