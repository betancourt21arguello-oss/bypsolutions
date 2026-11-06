import { db } from "@/db";
import { leads } from "@/db/schema";
import { desc } from "drizzle-orm";
import Link from "next/link";

export const dynamic = "force-static";
export const revalidate = 0;

interface LeadRow {
  id: number;
  name: string;
  whatsapp: string;
  email: string | null;
  phoneChoice: string | null;
  delivery: string | null;
  dailyHours: number | null;
  monthlyHours: number | null;
  rate: string | null;
  salary: string | null;
  score: number | null;
  status: string;
  supabaseId: string | null;
  createdAt: Date;
}

const DELIVERY_LABEL: Record<string, string> = {
  zoom: "Oficina Zoom (cobro destino)",
  presencial: "Retiro Caracas / Maracay",
  gratis: "Envío sin costo + recogida",
};

export default async function AdminPage() {
  let rows: LeadRow[] = [];
  let error: string | null = null;

  if (!db) {
    error = "DATABASE_URL no está configurada. Configura la variable de entorno para ver los leads.";
  } else {
    try {
      rows = (await db
        .select({
          id: leads.id,
          name: leads.name,
          whatsapp: leads.whatsapp,
          email: leads.email,
          phoneChoice: leads.phoneChoice,
          delivery: leads.delivery,
          dailyHours: leads.dailyHours,
          monthlyHours: leads.monthlyHours,
          rate: leads.rate,
          salary: leads.salary,
          score: leads.score,
          status: leads.status,
          supabaseId: leads.supabaseId,
          createdAt: leads.createdAt,
        })
        .from(leads)
        .orderBy(desc(leads.createdAt))) as unknown as LeadRow[];
    } catch (e) {
      error = e instanceof Error ? e.message : "Error al cargar leads";
    }
  }

  const total = rows.length;
  const avgScore =
    total > 0 ? Math.round(rows.reduce((acc, r) => acc + (r.score ?? 0), 0) / total) : 0;
  const potentialUsdt = rows.reduce((acc, r) => acc + Number(r.salary ?? 0), 0);

  return (
    <div className="min-h-screen bg-[#F5F9FE] px-4 py-10 text-slate-800">
      <div className="mx-auto max-w-6xl">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <img
              src="https://bypsolutionsbpo.com/img/logo.png"
              alt="ByP Solutions"
              className="h-9 w-auto object-contain"
            />
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-sky-600">
                Panel interno
              </p>
              <h1 className="text-2xl font-bold text-slate-900">
                Preselección de leads · Minute Data
              </h1>
            </div>
          </div>
          <Link
            href="/"
            className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50"
          >
            ← Volver al quiz
          </Link>
        </div>

        {error ? (
          <p className="mt-10 rounded-2xl border border-rose-200 bg-rose-50 p-6 text-rose-600">
            {error} — la tabla <code>leads</code> aún no existe (ejecuta{" "}
            <code>npx drizzle-kit push</code>).
          </p>
        ) : (
          <>
            <div className="mt-8 grid grid-cols-2 gap-3 md:grid-cols-4">
              <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-sm">
                <p className="text-2xl font-bold text-sky-600">{total}</p>
                <p className="text-xs text-slate-500">Leads capturados</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-sm">
                <p className="text-2xl font-bold text-slate-900">{avgScore || "—"}</p>
                <p className="text-xs text-slate-500">Score promedio</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-sm">
                <p className="text-2xl font-bold text-slate-900">${potentialUsdt.toFixed(0)}</p>
                <p className="text-xs text-slate-500">Ingreso potencial USDT/mes</p>
              </div>
              <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-sm">
                <p className="text-2xl font-bold text-slate-900">
                  {rows.filter((r) => r.supabaseId).length}
                  <span className="text-base font-semibold text-slate-400"> / {total}</span>
                </p>
                <p className="text-xs text-slate-500">Sincronizados con Supabase</p>
              </div>
            </div>

            <div className="mt-8 overflow-x-auto rounded-3xl border border-slate-200 bg-white shadow-sm">
              <table className="w-full min-w-[900px] text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-400">
                    <th className="px-5 py-3">Fecha</th>
                    <th className="px-5 py-3">Nombre</th>
                    <th className="px-5 py-3">WhatsApp</th>
                    <th className="px-5 py-3">Email</th>
                    <th className="px-5 py-3">Equipo</th>
                    <th className="px-5 py-3">Entrega</th>
                    <th className="px-5 py-3 text-right">h/mes</th>
                    <th className="px-5 py-3 text-right">USDT/mes</th>
                    <th className="px-5 py-3 text-right">Score</th>
                    <th className="px-5 py-3 text-center">Sync</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 && (
                    <tr>
                      <td colSpan={10} className="px-5 py-10 text-center text-slate-400">
                        Aún no hay leads. Comparte el quiz 🚀
                      </td>
                    </tr>
                  )}
                  {rows.map((r) => (
                    <tr key={r.id} className="border-b border-slate-100 last:border-0">
                      <td className="whitespace-nowrap px-5 py-3 text-slate-400">
                        {new Date(r.createdAt).toLocaleDateString("es-VE", {
                          day: "2-digit",
                          month: "short",
                        })}
                      </td>
                      <td className="px-5 py-3 font-semibold text-slate-900">{r.name}</td>
                      <td className="px-5 py-3">
                        <a
                          href={`https://wa.me/${r.whatsapp.replace(/^\+/, "")}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sky-600 hover:underline"
                        >
                          {r.whatsapp}
                        </a>
                      </td>
                      <td className="px-5 py-3">
                        {r.email ? (
                          <a href={`mailto:${r.email}`} className="text-slate-600 hover:underline">
                            {r.email}
                          </a>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-5 py-3 capitalize text-slate-500">
                        {r.phoneChoice ?? "—"}
                      </td>
                      <td className="px-5 py-3 text-slate-500">
                        {r.delivery ? (DELIVERY_LABEL[r.delivery] ?? r.delivery) : "—"}
                      </td>
                      <td className="px-5 py-3 text-right text-slate-700">{r.monthlyHours ?? "—"}</td>
                      <td className="px-5 py-3 text-right font-bold text-sky-600">
                        ${Number(r.salary ?? 0).toFixed(0)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                            (r.score ?? 0) >= 85
                              ? "bg-sky-100 text-sky-700"
                              : (r.score ?? 0) >= 70
                                ? "bg-blue-100 text-blue-700"
                                : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {r.score ?? "—"}
                        </span>
                      </td>
                      <td className="px-5 py-3 text-center">
                        {r.supabaseId ? (
                          <span title={r.supabaseId} className="text-sky-600">
                            ✓
                          </span>
                        ) : r.status === "sync_error" ? (
                          <span title="Error al sincronizar con Supabase" className="text-rose-500">
                            ⚠
                          </span>
                        ) : (
                          <span title="Supabase no configurado" className="text-slate-300">
                            —
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
