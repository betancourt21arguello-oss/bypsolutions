import { db } from "@/db";
import { leads } from "@/db/schema";
import { getSector } from "@/lib/catalog";
import { formatUsd, MOTIVATIONS } from "@/lib/quiz-content";
import { desc } from "drizzle-orm";
import Link from "next/link";

export const dynamic = "force-dynamic";

const SITUATION_LABEL: Record<string, string> = {
  idle: "Tiempos muertos",
  saturated: "Saturados",
  unsure: "Intrigado",
};

function motivationLabel(id: string) {
  return MOTIVATIONS.find((item) => item.id === id)?.label ?? id;
}

export default async function AdminPage() {
  const rows = await db.select().from(leads).orderBy(desc(leads.createdAt));

  const qualified = rows.filter((row) => row.qualified).length;
  const waitlist = rows.length - qualified;

  return (
    <main className="min-h-screen bg-[#e7f4f9] px-4 py-8 text-[#14313e]">
      <div className="mx-auto max-w-6xl">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img src="/brand/logo.png" alt="ByP Solutions" className="h-10 w-auto" />
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#4f9dbb]">
                Panel interno
              </p>
              <h1 className="text-2xl font-semibold">Leads del programa de IA</h1>
            </div>
          </div>
          <Link
            href="/"
            className="rounded-full bg-white px-4 py-2 text-sm font-medium text-[#1a4254] ring-1 ring-[#cfe6ef]"
          >
            Ver quiz
          </Link>
        </header>

        <section className="mt-8 grid gap-3 sm:grid-cols-3">
          {[
            { label: "Empresas evaluadas", value: rows.length },
            { label: "Compatibles (Fit 90%+)", value: qualified },
            { label: "Lista de contacto", value: waitlist },
          ].map((card) => (
            <div key={card.label} className="rounded-2xl bg-white/80 p-5 ring-1 ring-[#cfe6ef]">
              <p className="text-sm text-[#5a7c8c]">{card.label}</p>
              <p className="mt-1 text-3xl font-semibold">{card.value}</p>
            </div>
          ))}
        </section>

        <section className="mt-6 overflow-x-auto rounded-2xl bg-white/80 ring-1 ring-[#cfe6ef]">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-[#d7e7ee] text-xs uppercase tracking-wide text-[#5a7c8c]">
              <tr>
                <th className="px-4 py-3">Fecha</th>
                <th className="px-4 py-3">Empresa</th>
                <th className="px-4 py-3">Sector</th>
                <th className="px-4 py-3">Volumen</th>
                <th className="px-4 py-3">Motivación</th>
                <th className="px-4 py-3">Fit</th>
                <th className="px-4 py-3">Estado</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-[#5a7c8c]">
                    Aún no hay empresas evaluadas. El quiz está listo para capturar la primera.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.id} className="border-t border-[#e7f1f5] align-top">
                    <td className="px-4 py-3 text-[#5a7c8c]">
                      {row.createdAt.toLocaleString("es-MX", {
                        dateStyle: "short",
                        timeStyle: "short",
                      })}
                    </td>
                    <td className="px-4 py-3">
                      <p className="font-medium">{row.businessName}</p>
                      <p className="text-xs text-[#5a7c8c]">{row.ownerName}</p>
                      <p className="text-xs text-[#5a7c8c]">{row.email}</p>
                      <p className="text-xs text-[#5a7c8c]">RIF {row.rif}</p>
                    </td>
                    <td className="px-4 py-3">
                      <p>{getSector(row.sector)?.name ?? row.sector}</p>
                      <p className="text-xs text-[#5a7c8c]">
                        {SITUATION_LABEL[row.situation] ?? row.situation}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <p>
                        {row.workerCount} × {row.hoursPerWorker}h = {row.estimatedHours}h
                      </p>
                      <p className="text-xs text-[#5a7c8c]">
                        {formatUsd(row.estimatedRevenue)}/mes
                      </p>
                    </td>
                    <td className="max-w-[220px] px-4 py-3 text-xs leading-relaxed text-[#3d5f6e]">
                      {motivationLabel(row.motivation)}
                    </td>
                    <td className="px-4 py-3 font-semibold">{row.fitScore}%</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                          row.qualified
                            ? "bg-[#e1f6ee] text-[#1f7a5c]"
                            : "bg-[#fff6ee] text-[#9a5b2c]"
                        }`}
                      >
                        {row.qualified ? "Compatible" : "Contacto"}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </section>
      </div>
    </main>
  );
}
