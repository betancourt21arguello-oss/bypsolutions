import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X, Clock3, Gift, Wrench, Info, Sparkles, Layers } from "lucide-react";
import { AjusteManual, HorasFuentesMes, MemberTier, PagoInfo } from "../types";
import { fmt } from "../utils/neon";

interface IngresoBreakdownProps {
  open: boolean;
  onClose: () => void;
  pago: PagoInfo;
  ingresoTotal: number;
  refInfo: { bonus: number; count: number };
  ajusteManual: AjusteManual | null;
  tier: MemberTier;
  nombre: string;
  horasFuentes?: HorasFuentesMes | null;
}

function Row({
  icon,
  label,
  sub,
  value,
  tone = "default",
}: {
  icon: ReactNode;
  label: string;
  sub?: string;
  value: string;
  tone?: "default" | "bonus" | "muted";
}) {
  const valueClass =
    tone === "bonus"
      ? "text-emerald-600"
      : tone === "muted"
      ? "text-slate-400"
      : "text-slate-900";
  return (
    <div className="flex items-start justify-between gap-3 py-3 border-b border-slate-100 last:border-0">
      <div className="flex items-start gap-2.5 min-w-0">
        <span className="mt-0.5 text-slate-400 shrink-0">{icon}</span>
        <div className="min-w-0">
          <p className="text-[12px] font-bold text-slate-700 leading-snug">{label}</p>
          {sub && <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">{sub}</p>}
        </div>
      </div>
      <span className={`text-[13px] font-mono font-black whitespace-nowrap ${valueClass}`}>
        {value}
      </span>
    </div>
  );
}

export default function IngresoBreakdown({
  open,
  onClose,
  pago,
  ingresoTotal,
  refInfo,
  ajusteManual,
  tier,
  nombre,
  horasFuentes,
}: IngresoBreakdownProps) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;

  const esT2 = tier === 2;
  const ajusteHoras = ajusteManual?.ajuste_manual_monto ?? 0;
  const ajusteDolares = ajusteManual?.ajuste_manual_dolares ?? 0;
  const ajusteEsDolares = ajusteDolares > 0;
  const ajusteDinero = ajusteHoras > 0 ? ajusteHoras * pago.tarifaBase : 0;
  const tieneExcedente = pago.horasExcedente > 0;
  const primerNombre = nombre.split(" ")[0] || nombre;

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-3 sm:p-5 bg-slate-900/25 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="ingreso-breakdown-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md max-h-[92vh] overflow-auto rounded-3xl bg-white border border-blue-100 shadow-[0_30px_80px_-30px_rgba(2,86,160,0.45)]">
        <div className="relative px-5 pt-5 pb-4 bg-gradient-to-b from-sky-50/80 to-white border-b border-blue-100">
          <button
            onClick={onClose}
            className="absolute top-4 right-4 p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-white transition-colors"
            aria-label="Cerrar desglose"
          >
            <X className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2">
            <span className="p-2 rounded-2xl bg-white border border-sky-100 text-sky-600">
              <Sparkles className="w-4 h-4" />
            </span>
            <div>
              <h3 id="ingreso-breakdown-title" className="text-sm font-black text-slate-900">
                Desglose del ingreso
              </h3>
              <p className="text-[10px] font-semibold text-slate-500">
                {primerNombre} · estimado del mes corriente
              </p>
            </div>
          </div>
          <p className="mt-4 text-[34px] leading-none font-black font-mono text-slate-900 tracking-tight">
            {fmt(ingresoTotal)}
          </p>
          <p className="mt-1 text-[10px] font-semibold text-slate-400">
            Pago por horas + bono por referidos
          </p>
        </div>

        <div className="px-5 py-1">
          <Row
            icon={<Clock3 className="w-3.5 h-3.5" />}
            label={`Horas base del mes`}
            sub={
              esT2
                ? `${pago.horasBase.toFixed(1)} h a ${fmt(pago.tarifaBase)}/h (tarifa única Tier 2)`
                : `${pago.horasBase.toFixed(1)} h a ${fmt(pago.tarifaBase)}/h`
            }
            value={fmt(pago.pagoBase)}
          />

          {horasFuentes && (
            <Row
              icon={<Layers className="w-3.5 h-3.5" />}
              label="Detalle por fuente (aprobadas)"
              sub={[
                `EmpowerLink ${horasFuentes.empowerlink.toFixed(1)} h`,
                `TTAI ${horasFuentes.ttai.aprobadas.toFixed(1)} h${
                  horasFuentes.ttai.pendientes > 0.0001
                    ? ` (+${horasFuentes.ttai.pendientes.toFixed(1)} h pend.)`
                    : ""
                }`,
                `FieldMotion ${horasFuentes.fieldmotion.aprobadas.toFixed(1)} h${
                  horasFuentes.fieldmotion.pendientes > 0.0001
                    ? ` (+${horasFuentes.fieldmotion.pendientes.toFixed(1)} h pend.)`
                    : ""
                }`,
                ...(Math.abs(horasFuentes.tier2Api) > 0.0001
                  ? [`TTAI Tier 2 ${horasFuentes.tier2Api.toFixed(1)} h`]
                  : []),
              ].join(" · ")}
              value={`${(
                horasFuentes.empowerlink +
                horasFuentes.ttai.aprobadas +
                horasFuentes.fieldmotion.aprobadas +
                horasFuentes.tier2Api
              ).toFixed(1)} h`}
              tone="muted"
            />
          )}

          {tieneExcedente && (
            <Row
              icon={<Clock3 className="w-3.5 h-3.5" />}
              label="Horas excedentes"
              sub={`${pago.horasExcedente.toFixed(1)} h a ${fmt(pago.tarifaExcedente)}/h`}
              value={fmt(pago.pagoExcedente)}
            />
          )}

          {ajusteManual && (ajusteHoras > 0 || ajusteDolares > 0) && (
            <>
              {ajusteEsDolares && (
                <Row
                  icon={<Wrench className="w-3.5 h-3.5" />}
                  label={`Ajuste manual · ${fmt(ajusteDolares)}`}
                  sub={
                    ajusteManual.ajuste_manual_concepto ||
                    "Ajuste manual (se suma al pago del mes)"
                  }
                  value={`+${fmt(ajusteDolares)}`}
                  tone="bonus"
                />
              )}
              {ajusteHoras > 0 && !ajusteEsDolares && (
                <Row
                  icon={<Wrench className="w-3.5 h-3.5" />}
                  label={`Ajuste manual · +${ajusteHoras.toFixed(1)} h`}
                  sub={`${ajusteManual.ajuste_manual_concepto || "Ajuste"} · ya incluido en las horas del mes (${fmt(ajusteDinero)} aprox.)`}
                  value="incluido"
                  tone="muted"
                />
              )}
            </>
          )}

          {refInfo.count > 0 && (
            <Row
              icon={<Gift className="w-3.5 h-3.5" />}
              label={`Bono por referidos (${refInfo.count})`}
              sub="Referidos con 51 h o más en el mes"
              value={`+${fmt(refInfo.bonus)}`}
              tone="bonus"
            />
          )}

          <div className="flex items-center justify-between gap-3 py-3.5">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-xl bg-sky-50 border border-sky-100 text-sky-600">
                <Sparkles className="w-3.5 h-3.5" />
              </span>
              <span className="text-[12px] font-black text-slate-900">Total estimado</span>
            </div>
            <span className="text-[16px] font-mono font-black text-slate-900">
              {fmt(ingresoTotal)}
            </span>
          </div>

          {pago.metaAlcanzada && (
            <p className="mb-3 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-100 rounded-xl px-2.5 py-1.5">
              Meta del mes alcanzada: tu tarifa por hora ya está en el tramo máximo.
            </p>
          )}

          <div className="flex items-start gap-1.5 pb-4 text-[9.5px] text-slate-400 font-medium leading-snug">
            <Info className="w-3 h-3 shrink-0 mt-px" />
            <span>
              {esT2
                ? "El pago se calcula con una tarifa única según el total de horas del mes."
                : tier === 0
                ? "Tier 0: todas las horas se pagan a la tarifa plana base."
                : "La racha semanal no cambia la tarifa. El ajuste manual se suma al pago del mes (en horas o en dolares segun lo configurado)."}
            </span>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
