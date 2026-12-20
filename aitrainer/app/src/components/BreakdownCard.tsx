import { Briefcase, FilePlus2, Home } from "lucide-react";
import type { DashboardData } from "../types";
import { formatHours, formatUsd, formatYmd } from "../format";

interface BreakdownCardProps {
  finance: DashboardData["finance"];
}

export function BreakdownCard({ finance }: BreakdownCardProps) {
  return (
    <section className="glass rise p-4 sm:p-5">
      <div className="flex items-center justify-between gap-2">
        <div>
          <p className="overline">Desglose de ingresos</p>
          <h2 className="mt-0.5 text-[15px] font-bold" style={{ color: "var(--text)" }}>
            Cómo se calcula tu cobro
          </h2>
        </div>
        <span className="chip green tabular-nums">{finance.payout_status === "podio_unavailable" ? "—" : formatHours(finance.payable_hours)}</span>
      </div>

      {finance.payout_status === "podio_unavailable" ? (
        <p className="py-7 text-center text-xs" style={{ color: "var(--amber)" }}>
          No se pudo confirmar el cálculo. Se ocultó el monto para no mostrar una cifra distinta.
        </p>
      ) : finance.breakdown.length === 0 ? (
        <p className="py-7 text-center text-xs" style={{ color: "var(--text-3)" }}>
          Aún no tienes horas aprobadas ni ajustes manuales en este mes.
        </p>
      ) : (
        <ul className="mt-4 divide-y divide-[var(--border)]">
          {finance.breakdown.map((item) => {
            const isManual = item.kind === "manual";
            const isCommercial = item.organization === "commercial";
            const Icon = isManual ? FilePlus2 : isCommercial ? Briefcase : Home;
            const iconStyle = isManual
              ? { background: "rgba(96,165,250,0.14)", color: "var(--blue)" }
              : isCommercial
              ? { background: "rgba(244,63,94,0.14)", color: "var(--accent-2)" }
              : { background: "rgba(52,211,153,0.12)", color: "var(--green)" };

            return (
              <li
                key={item.key}
                className="flex items-start justify-between gap-3 py-3 first:pt-1 last:pb-1"
                style={{ borderColor: "var(--border)" }}
              >
                <div className="flex min-w-0 items-start gap-3">
                  <div
                    className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                    style={iconStyle}
                  >
                    <Icon className="h-[17px] w-[17px]" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold" style={{ color: "var(--text)" }}>
                      {isManual ? "Ajuste manual" : "Horas aprobadas"}
                    </p>
                    <p className="text-xs" style={{ color: "var(--text-2)" }}>
                      {isManual && item.fecha ? `Registro manual · ${formatYmd(item.fecha)}` : item.sublabel}
                    </p>
                    <p className="mt-0.5 text-[11px] tabular-nums" style={{ color: "var(--text-3)" }}>
                      {formatHours(item.hours)} × {formatUsd(item.rate_usd)}/h
                    </p>
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-sm font-bold tabular-nums" style={{ color: "var(--text)" }}>
                    {formatUsd(item.amount_usd)}
                  </p>
                  <span className={`chip mt-1 ${isManual ? "blue" : "green"}`}>
                    {isManual ? "Manual" : "Aprobado"}
                  </span>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <div
        className="mt-4 flex items-center justify-between border-t pt-3.5"
        style={{ borderColor: "var(--border)" }}
      >
        <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--text-2)" }}>
          Monto a cobrar
        </span>
        <span className="text-lg font-extrabold tabular-nums" style={{ color: "var(--text)" }}>
          {finance.payout_status === "podio_unavailable" ? "—" : formatUsd(finance.total_usd)}{" "}
          <span className="text-xs font-semibold" style={{ color: "var(--text-3)" }}>
            USD
          </span>
        </span>
      </div>
    </section>
  );
}
