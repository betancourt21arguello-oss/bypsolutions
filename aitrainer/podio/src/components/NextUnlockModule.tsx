import { motion } from "framer-motion";
import { Unlock, TrendingUp, Rocket } from "lucide-react";
import { EquipoMember } from "../types";
import { getNeonLevel, getNextUnlock, getPago, fmt } from "../utils/neon";
import { calcPago, META_MENSUAL_HORAS, TARIFA_EXCEDENTE, TARIFA_RACHA } from "../utils/tarifas";

interface NextUnlockModuleProps {
  member: EquipoMember;
}

/** Horizonte del comparador de potencial: 140h del mes. */
const HORIZONTE_HORAS = 140;

/**
 * Próximo desbloqueo con el sistema de rachas:
 *  - Menos de 100h: faltan N horas para encender la meta ($2.50/h) y, en
 *    adelante, cada hora extra se paga a $3.3344/h.
 *  - 100h o más: meta alcanzada, sólo queda el tramo extra de $3.3344/h.
 */
export default function NextUnlockModule({ member }: NextUnlockModuleProps) {
  const pago = getPago(member);
  const enRacha = pago.enRacha;
  const lvl = getNeonLevel(pago.horas, enRacha);
  const unlock = getNextUnlock(pago.horas, enRacha);
  const potencial = calcPago(HORIZONTE_HORAS, enRacha).pagoTotal;
  const pct = Math.min(100, (pago.horas / META_MENSUAL_HORAS) * 100);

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
              Meta del mes de 100h y tramo de horas extra
            </p>
          </div>
        </div>
        <span className={`text-[10px] font-black px-2.5 py-1 rounded-full ${lvl.badge}`}>
          {lvl.name}
        </span>
      </div>

      {/* Barra limpia 0-100h */}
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
          <span>{META_MENSUAL_HORAS}h · robot iluminado</span>
        </div>
      </div>

      {/* Banner motivacional dinámico */}
      {unlock.nextAt ? (
        <div className="rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-50 via-sky-50 to-blue-50 px-4 py-3 flex items-center gap-3">
          <Rocket className="w-5 h-5 shrink-0 text-blue-600" />
          <p className="text-xs font-bold text-slate-800 leading-snug">
            ¡Te faltan{" "}
            <span className="text-blue-700 font-extrabold">{unlock.faltan.toFixed(1)}h</span> para
            encender la meta: ganas{" "}
            <span className="text-emerald-600 font-extrabold">+{fmt(unlock.extraGain)}</span> entre
            la subida a{" "}
            <span className="text-slate-500 font-semibold">${unlock.nextRate?.toFixed(2)}/h</span> y
            la primera hora extra a ${TARIFA_EXCEDENTE.toFixed(4)}/h!
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 flex items-center gap-3">
          <span className="text-lg">👑</span>
          <p className="text-xs font-bold text-amber-900">
            Meta de 100h alcanzada: ${TARIFA_RACHA.toFixed(2)}/h y cada hora por encima de 100h a $
            {TARIFA_EXCEDENTE.toFixed(4)}/h.
          </p>
        </div>
      )}

      {/* Comparador: hoy vs potencial */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 text-center">
          <span className="block text-[9px] font-black uppercase tracking-widest text-slate-400">
            Lo que llevas hoy
          </span>
          <span className="block text-lg font-black font-mono text-slate-900 mt-1">
            {fmt(pago.pagoTotal)}
          </span>
          <span className="text-[10px] text-slate-500 font-mono">
            {pago.horas.toFixed(1)}h aprobadas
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
            100h a ${pago.tarifaBase.toFixed(2)}/h + 40h extra
          </span>
        </div>
      </div>
    </motion.div>
  );
}
