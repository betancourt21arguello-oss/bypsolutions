import { motion } from "framer-motion";
import { Unlock, TrendingUp, Rocket } from "lucide-react";
import { EquipoMember } from "../types";
import { getNeonLevel, getNextUnlock, getPago, fmt } from "../utils/neon";
import {
  calcPago,
  getTarifaTier2,
  TARIFA_BASE,
  TARIFA_EXCEDENTE,
  TARIFA_RACHA,
  UMBRAL_T2_PRO,
} from "../utils/tarifas";
import { getTierMeta } from "../utils/tiers";

interface NextUnlockModuleProps {
  member: EquipoMember;
}

/** Horizonte del comparador de potencial: 140h del mes. */
const HORIZONTE_HORAS = 140;

/**
 * Próximo desbloqueo.
 *
 * Tier 1: menos de 100h faltan N para la meta ($2.50/h) y luego el tramo extra
 *   de $3.33/h; con 100h o más solo queda el tramo extra.
 * Tier 2: tramos planos 51h ($2.50/h), 81h ($3.00/h) y 101h ($3.50/h); al
 *   cambiar de tramo se recalcula TODO el mes, así que la ganancia extra no es
 *   "una hora" sino la diferencia de valorizar el mes completo a la tarifa nueva.
 */
export default function NextUnlockModule({ member }: NextUnlockModuleProps) {
  const tier = member.tier ?? 1;
  const rango = member.tierRango ?? "base";
  const meta = getTierMeta(tier);
  const pago = getPago(member);
  const enRacha = pago.enRacha;
  const lvl = getNeonLevel(pago.horas, enRacha, tier);
  const unlock = getNextUnlock(pago.horas, enRacha, tier, undefined, member.pagoOverride);
  // Potencial a 140h. Con pago especial el techo manda (misma matemática
  // clamp que getPago): un techo $2.50 no puede prometer 140 × $3.50.
  const potencial = member.pagoOverride
    ? (() => {
        const o = member.pagoOverride;
        const tope = getTarifaTier2(HORIZONTE_HORAS);
        if (o.tramo1_tarifa === o.tramo2_tarifa) {
          return HORIZONTE_HORAS * Math.min(o.tramo1_tarifa, tope);
        }
        const base = Math.min(HORIZONTE_HORAS, o.tramo1_horas);
        return (
          base * Math.min(o.tramo1_tarifa, tope) +
          (HORIZONTE_HORAS - base) * Math.min(o.tramo2_tarifa, tope)
        );
      })()
    : calcPago(HORIZONTE_HORAS, enRacha, tier).pagoTotal;
  const pct = Math.min(100, (pago.horas / meta.metaHoras) * 100);

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.45 }}
      className="rounded-3xl bg-white border border-blue-100 p-5 shadow-[0_4px_24px_-10px_rgba(2,132,199,0.1)] space-y-4"
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="p-2.5 rounded-2xl bg-blue-50 border border-blue-100 text-blue-600">
            <Unlock className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-black text-slate-900">Mi Próximo Desbloqueo</h3>
            <p className="text-[11px] text-slate-500 font-medium">
              {tier === 2
                ? "Tramos Tier 2: 51h, 81h y 101h del mes"
                : tier === 0
                ? "Tier 0: tarifa plana, sin tramos"
                : "Meta del mes de 100h y tramo de horas extra"}
            </p>
          </div>
        </div>
        <span className={`text-[10px] font-black px-2.5 py-1 rounded-full ${lvl.badge}`}>
          {lvl.name}
        </span>
      </div>

      <div>
        <div className="h-2.5 rounded-full bg-slate-100 border border-slate-200 overflow-hidden">
          <motion.div
            initial={{ width: 0 }}
            whileInView={{ width: `${pct}%` }}
            viewport={{ once: true }}
            transition={{ duration: 1.2, ease: "easeOut" }}
            className={`h-full rounded-full bg-gradient-to-r ${lvl.barGradient}`}
          />
        </div>
        <div className="flex justify-between mt-1 text-[10px] font-mono font-bold text-slate-400">
          <span>0h</span>
          <span>{meta.metaHoras}h · {tier === 2 ? "nivel máximo" : "robot iluminado"}</span>
        </div>
      </div>

      {unlock.nextAt ? (
        <div className="rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-50 via-sky-50 to-blue-50 px-4 py-3 flex items-center gap-3">
          <Rocket className="w-5 h-5 shrink-0 text-blue-600" />
          <p className="text-xs font-bold text-slate-800 leading-snug">
            ¡Te faltan{" "}
            <span className="text-blue-700 font-extrabold">{unlock.faltan.toFixed(1)}h</span> para{" "}
            {tier === 2 ? "subir a" : "encender la meta:"}{" "}
            <span className="text-slate-500 font-semibold">${unlock.nextRate?.toFixed(2)}/h</span>
            {tier === 2 ? (
              <>
                {" "}y ganas{" "}
                <span className="text-emerald-600 font-extrabold">+{fmt(unlock.extraGain)}</span>{" "}
                porque todo el mes se recalcula con la tarifa nueva.
              </>
            ) : (
              <>
                {" "}y ganas{" "}
                <span className="text-emerald-600 font-extrabold">+{fmt(unlock.extraGain)}</span>{" "}
                entre la subida y la primera hora extra a ${TARIFA_EXCEDENTE.toFixed(2)}/h!
              </>
            )}
          </p>
        </div>
      ) : tier === 2 && !pago.metaAlcanzada && member.pagoOverride ? (
        <div className="rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 flex items-center gap-3">
          <span className="text-lg">💳</span>
          <p className="text-xs font-bold text-blue-900">
            Pago especial: techo de $
            {Math.max(
              member.pagoOverride.tramo1_tarifa,
              member.pagoOverride.tramo2_tarifa
            ).toFixed(2)}
            /h este mes — sin más tramos que desbloquear.{" "}
            {member.pagoOverride.concepto}.
          </p>
        </div>
      ) : tier === 2 ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 flex items-center gap-3">
          <span className="text-lg">👑</span>
          <p className="text-xs font-bold text-amber-900">
            {rango === "elite"
              ? `Tier 2 Elite: cierra el mes con ${meta.metaHoras}h o más para conservar el rango. Cada hora se paga a $${pago.tarifaBase.toFixed(2)}/h.`
              : rango === "pro"
              ? `Tier 2 Pro: meta de ${meta.metaHoras}h cubierta. Con ${UMBRAL_T2_PRO}h del mes cierras y asciendes a Tier 2 Elite.`
              : `Nivel máximo Tier 2 alcanzado: cada hora del mes se paga a $${pago.tarifaBase.toFixed(
                  2
                )}/h. Con ${UMBRAL_T2_PRO}h del mes cierras como Tier 2 Pro.`}
          </p>
        </div>
      ) : tier === 0 ? (
        <div className="rounded-2xl border border-sky-300 bg-sky-50 px-4 py-3 flex items-center gap-3">
          <span className="text-lg">🤖</span>
          <p className="text-xs font-bold text-sky-900">
            Tier 0: todas las horas del mes se pagan a ${TARIFA_BASE.toFixed(2)}/h.
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 flex items-center gap-3">
          <span className="text-lg">👑</span>
          <p className="text-xs font-bold text-amber-900">
            Meta de 100h alcanzada: ${TARIFA_RACHA.toFixed(2)}/h y cada hora por encima de 100h a $
            {TARIFA_EXCEDENTE.toFixed(2)}/h.
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 text-center">
          <span className="block text-[9px] font-black uppercase tracking-widest text-slate-400">
            Lo que llevas hoy
          </span>
          <span className="block text-lg font-black font-mono text-slate-900 mt-1">
            {fmt(pago.pagoTotal)}
          </span>
          <span className="text-[10px] text-slate-500 font-mono">
            {pago.horas.toFixed(1)}h del mes
          </span>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-amber-50 to-orange-50 border border-amber-200 p-3.5 text-center shadow-xs">
          <span className="block text-[9px] font-black uppercase tracking-widest text-amber-700 flex items-center justify-center gap-1">
            <TrendingUp className="w-3 h-3" /> Potencial {HORIZONTE_HORAS}h
          </span>
          <span className="block text-lg font-black font-mono text-amber-800 mt-1">
            {fmt(potencial)}
          </span>
          <span className="text-[10px] text-amber-600 font-medium">
            {tier === 2
              ? member.pagoOverride
                ? `${HORIZONTE_HORAS}h a $${(potencial / HORIZONTE_HORAS).toFixed(2)}/h`
                : `${meta.metaHoras}h a $${pago.tarifaBase.toFixed(2)}/h`
              : tier === 0
              ? `${HORIZONTE_HORAS}h a $${TARIFA_BASE.toFixed(2)}/h (tarifa plana)`
              : `100h a $${pago.tarifaBase.toFixed(2)}/h + 40h extra`}
          </span>
        </div>
      </div>
    </motion.div>
  );
}
