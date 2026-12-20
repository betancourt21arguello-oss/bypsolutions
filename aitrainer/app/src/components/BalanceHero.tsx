import { useState } from "react";
import { CheckCircle2, Clock3, Eye, EyeOff, RefreshCw, WifiOff } from "lucide-react";
import type { DashboardData } from "../types";
import { formatHours, formatMonthLabel, formatUsd } from "../format";

interface BalanceHeroProps {
  data: DashboardData;
}

function validationBadge(status: DashboardData["validation"]["status"]) {
  switch (status) {
    case "matched":
      return { cls: "green", label: "Validado", Icon: CheckCircle2 };
    case "pending_sync":
      return { cls: "amber", label: "Por sincronizar", Icon: RefreshCw };
    case "reviewing":
      return { cls: "amber", label: "En revisión", Icon: Clock3 };
    case "minute_offline":
      return { cls: "amber", label: "Sin conexión", Icon: WifiOff };
    case "ttai_ahead":
      return { cls: "blue", label: "Diferencia por revisar", Icon: CheckCircle2 };
    default:
      return { cls: "", label: "Sin cobros aún", Icon: Clock3 };
  }
}

export function BalanceHero({ data }: BalanceHeroProps) {
  const [hidden, setHidden] = useState(false);
  const { finance, validation, user, month } = data;
  const payoutUnavailable = finance.payout_status === "podio_unavailable";
  const badge = payoutUnavailable
    ? { cls: "amber", label: "Sin conciliar", Icon: WifiOff }
    : validationBadge(validation.status);
  const BadgeIcon = badge.Icon;

  const mask = (v: string) => (hidden ? "$ ••••" : v);

  return (
    <section className="hero-wallet rise p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="overline">Monto a cobrar · {formatMonthLabel(month)}</p>
          <div className="mt-2 flex items-baseline gap-2.5">
            <span
              className="tabular-nums text-[44px] font-extrabold leading-none sm:text-[50px]"
              style={{ color: "var(--text)", letterSpacing: "-0.035em" }}
            >
              {payoutUnavailable ? "—" : mask(formatUsd(finance.total_usd))}
            </span>
            <span className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--text-3)" }}>
              {finance.currency}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <span className={`chip ${badge.cls}`}>
            <BadgeIcon className="h-3 w-3" />
            {badge.label}
          </span>
          <button
            type="button"
            onClick={() => setHidden((v) => !v)}
            className="flex h-7 w-7 items-center justify-center rounded-full border-0 bg-transparent transition hover:opacity-80"
            style={{ color: "var(--text-3)" }}
            aria-label={hidden ? "Mostrar monto" : "Ocultar monto"}
          >
            {hidden ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          </button>
        </div>
      </div>

      {payoutUnavailable ? (
        <p className="mt-4 text-xs" style={{ color: "var(--amber)" }}>
          No se pudo confirmar el cálculo de Podio. Se ocultó el monto para no mostrar una estimación distinta.
        </p>
      ) : (
      <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium tabular-nums"
          style={{ background: "var(--surface-2)", color: "var(--text)" }}
        >
          <span style={{ color: "var(--text-2)" }}>Total pagable:</span>
          <strong>{formatHours(finance.payable_hours)}</strong>
        </span>
        <span
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium tabular-nums"
          style={{ background: "var(--surface-2)", color: "var(--text-2)" }}
        >
          Tarifa principal · <strong style={{ color: "var(--text)" }}>{user.primary_rate_label === "Tarifa no disponible" ? "—" : `${formatUsd(user.primary_rate_usd)}/h`}</strong>
        </span>
      </div>
      )}

      {!payoutUnavailable && (finance.breakdown.length > 0 || finance.ttai_pending_hours > 0) && (
        <div
          className="mt-4 space-y-2 border-t pt-3.5 text-[13px]"
          style={{ borderColor: "var(--border)" }}
        >
          {finance.breakdown.map((line) => (
            <div key={line.key} className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="font-medium" style={{ color: "var(--text)" }}>
                  {line.kind === "manual" ? "Ajuste manual" : "Horas aprobadas"}
                </span>
                <span className="ml-1.5 text-xs tabular-nums" style={{ color: "var(--text-2)" }}>
                  {formatHours(line.hours)} × {formatUsd(line.rate_usd)}
                </span>
              </div>
              <span className="shrink-0 font-semibold tabular-nums" style={{ color: "var(--green)" }}>
                {mask(formatUsd(line.amount_usd))}
              </span>
            </div>
          ))}

          {finance.ttai_pending_hours > 0 && (
            <div className="flex items-center justify-between gap-3 text-xs">
              <span style={{ color: "var(--amber)" }}>
                En revisión · {formatHours(finance.ttai_pending_hours)}
              </span>
              <span className="tabular-nums font-medium" style={{ color: "var(--text-3)" }}>
                ~{mask(formatUsd(finance.ttai_pending_amount_usd))}
              </span>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
