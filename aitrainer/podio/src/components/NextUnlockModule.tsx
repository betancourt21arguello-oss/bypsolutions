import { motion } from "framer-motion";
import { Unlock, TrendingUp, Rocket } from "lucide-react";
import { EquipoMember } from "../types";
import { getNeonLevel, getNextUnlock, getPago, getHorasMes, fmt } from "../utils/neon";

interface NextUnlockModuleProps {
  member: EquipoMember;
}

export default function NextUnlockModule({ member }: NextUnlockModuleProps) {
  const parseHours = (v: string | null) => parseFloat(v || "0") || 0;
  const horasTotales = parseHours(member.horas_aprobadas);
  // Horas del mes corriente (ya sin prev_month) para barra, nivel y textos.
  // getNextUnlock()/getPago() siguen recibiendo el acumulado + prev_month.
  const horas = getHorasMes(member);
  const lvl = getNeonLevel(horas);
  const unlock = getNextUnlock(horasTotales, member.prev_month);
  const pagoHoy = getPago(horasTotales, member.prev_month);
  const potencial160 = 160 * 2.8;
  const pct = Math.min(100, (horas / 160) * 100);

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
            <p className="text-[11px] text-slate-500 font-medium">Tramo de tarifa por volumen mensual</p>
          </div>
        </div>
        <span className={`text-[10px] font-black px-2.5 py-1 rounded-full ${lvl.badge}`}>
          {lvl.name}
        </span>
      </div>

      {/* Barra limpia 0-160 */}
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
          <span>160h Élite</span>
        </div>
      </div>

      {/* Banner motivacional dinámico en tonos pastel */}
      {unlock.nextAt ? (
        <div className="rounded-2xl border border-blue-200 bg-gradient-to-r from-blue-50 via-sky-50 to-blue-50 px-4 py-3 flex items-center gap-3">
          <Rocket className="w-5 h-5 shrink-0 text-blue-600" />
          <p className="text-xs font-bold text-slate-800 leading-snug">
            ¡Te faltan{" "}
            <span className="text-blue-700 font-extrabold">{unlock.faltan.toFixed(1)}h</span> para
            ganar{" "}
            <span className="text-emerald-600 font-extrabold">+{fmt(unlock.extraGain)}</span>{" "}
            este mes!{" "}
            <span className="text-slate-500 font-semibold">
              (tarifa ${unlock.nextRate?.toFixed(2)}/h)
            </span>
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 flex items-center gap-3">
          <span className="text-lg">👑</span>
          <p className="text-xs font-bold text-amber-900">
            Tarifa máxima $2.80/h activa. ¡Eres Élite de la Comunidad ByP!
          </p>
        </div>
      )}

      {/* Comparador: hoy vs potencial 160h */}
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 text-center">
          <span className="block text-[9px] font-black uppercase tracking-widest text-slate-400">
            Lo que llevas hoy
          </span>
          <span className="block text-lg font-black font-mono text-slate-900 mt-1">
            {fmt(pagoHoy)}
          </span>
          <span className="text-[10px] text-slate-500 font-mono">
            {horas.toFixed(1)}h aprobadas
          </span>
        </div>

        <div className="rounded-2xl bg-gradient-to-br from-amber-50 to-orange-50 border border-amber-200 p-3.5 text-center shadow-xs">
          <span className="block text-[9px] font-black uppercase tracking-widest text-amber-700 flex items-center justify-center gap-1">
            <TrendingUp className="w-3 h-3" /> Potencial 160h
          </span>
          <span className="block text-lg font-black font-mono text-amber-800 mt-1">
            {fmt(potencial160)}
          </span>
          <span className="text-[10px] text-amber-600 font-medium">al llegar a 160h ($2.80/h)</span>
        </div>
      </div>
    </motion.div>
  );
}
