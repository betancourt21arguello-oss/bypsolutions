/**
 * Micro-dashboard de referidos del supervisor.
 *
 * Muestra, por cada empresa referida: nombre del referido, horas acumuladas del
 * MES y el estado del bono ($0.70/h una vez superadas 51 h). No calcula el
 * dinero: lo recibe ya resuelto de `get_bonus_referidos`, que es la unica
 * fuente de verdad (el mismo numero que usa la planilla).
 */
import { AlertTriangle, ArrowUpRight, DollarSign, Users } from "lucide-react";
import type { BonusReferido } from "../hooks/useBonusReferidos";

const nf = new Intl.NumberFormat("es-VE", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const usd = (v: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(v);

export default function ReferralBonusDashboard({ rows }: { rows: BonusReferido[] }) {
  if (rows.length === 0) return null;

  const total = rows.reduce((s, r) => s + r.bonoUsd, 0);
  const califican = rows.filter((r) => r.califica).length;
  const conProblema = rows.filter((r) => r.aviso === "referrer_no_resuelve");

  return (
    <div className="panel glass">
      <div className="panel-head">
        <h3>Referidos · bono por empresa</h3>
        <span className="text-xs font-medium px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-100">
          {usd(total)} acumulado
        </span>
        <span className="text-xs font-medium px-3 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-100">
          {califican}/{rows.length} sobre el umbral
        </span>
      </div>

      {conProblema.length > 0 && (
        <div className="mb-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <p className="text-[12px] font-medium text-amber-800">
            {conProblema.length} referido(s) no se pueden pagar: el código{" "}
            <code>{conProblema.map((r) => `"${r.referrer}"`).join(", ")}</code> no corresponde a
            ningún supervisor ni asesor. Corrígelo antes del cierre de mes.
          </p>
        </div>
      )}

      <div className="space-y-2">
        {rows.map((r) => {
          const clave = r.leadId ?? r.empresaId ?? r.businessName ?? Math.random();
          const pct =
            r.umbralHoras > 0 ? Math.min(100, (r.horasMes / r.umbralHoras) * 100) : 0;
          return (
            <div
              key={String(clave)}
              className={`flex items-center gap-3 rounded-2xl border px-3.5 py-3 ${
                r.califica
                  ? "border-emerald-200 bg-emerald-50/60"
                  : "border-slate-100 bg-white"
              }`}
            >
              <span
                className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl ${
                  r.califica ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-500"
                }`}
              >
                <Users className="h-4 w-4" />
              </span>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[13px] font-bold text-slate-900">
                    {r.businessName ?? r.empresa ?? "Sin nombre"}
                  </span>
                  <ArrowUpRight className="h-3 w-3 shrink-0 text-slate-300" />
                </div>
                <div className="truncate text-[11px] text-slate-400">
                  {r.ownerName ?? "—"} · {r.agentes} {r.agentes === 1 ? "asesor" : "asesores"}
                </div>
                <div className="mt-1.5 h-1 w-full max-w-[220px] overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full rounded-full ${
                      r.califica ? "bg-emerald-500" : "bg-blue-400"
                    }`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>

              <div className="shrink-0 text-right">
                <div className="text-[13px] font-black tabular-nums text-slate-900">
                  {nf.format(r.horasMes)} h
                </div>
                <div
                  className={`text-[11px] font-semibold tabular-nums ${
                    r.bonoUsd > 0
                      ? "text-emerald-600"
                      : r.aviso === "referrer_no_resuelve"
                      ? "text-amber-600"
                      : "text-slate-400"
                  }`}
                >
                  {r.bonoUsd > 0
                    ? usd(r.bonoUsd)
                    : r.aviso === "referrer_no_resuelve"
                    ? "sin resolver"
                    : r.faltanUmbral > 0
                    ? `faltan ${nf.format(r.faltanUmbral)} h`
                    : "—"}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <p className="mt-3 flex items-center gap-1 text-[11px] text-slate-400">
        <DollarSign className="h-3 w-3" />
        Bono: $0.70 por hora de la empresa referida una vez superadas 51 h del mes.
      </p>
    </div>
  );
}
