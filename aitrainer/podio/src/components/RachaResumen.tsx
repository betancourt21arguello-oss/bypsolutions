import { motion } from "framer-motion";
import { Flame, Timer, CheckCircle2, AlertTriangle, Users } from "lucide-react";
import { EquipoMember } from "../types";
import { META_SEMANAL_HORAS, VERDES_META_MES, fechaCorta } from "../utils/racha";
import { nombreCorto } from "../utils/neon";

interface RachaResumenProps {
  members: EquipoMember[];
}

/**
 * Panorama de la racha semanal de toda la comunidad:
 *  - Cuándo cierra la semana (domingo 8:00 pm hora Venezuela).
 *  - Cuántos agentes ya aseguraron las 25h, cuántos están a punto y cuántos
 *    todavía pueden cerrar la racha.
 *  - Cuántos llevan 4 verdes (meta del mes).
 */
export default function RachaResumen({ members }: RachaResumenProps) {
  const withRacha = members.filter((m) => m.racha?.enRacha);
  const evaluando = members.filter((m) => m.racha?.estadoSemana === "sin-datos");
  const aPunto = members
    .filter((m) => {
      const r = m.racha;
      return (
        !!r && !r.enRacha && r.estadoSemana !== "sin-datos" && r.faltanSemana > 0 && r.faltanSemana <= 5
      );
    })
    .sort((a, b) => (a.racha?.faltanSemana ?? 0) - (b.racha?.faltanSemana ?? 0));
  const enJuego = members.filter((m) => {
    const r = m.racha;
    return !!r && !r.enRacha && r.estadoSemana !== "sin-datos" && r.faltanSemana > 5;
  });

  const verdesMes = members.filter((m) => (m.racha?.verdes ?? 0) >= VERDES_META_MES).length;
  const horasSemana = members.reduce((s, m) => s + (m.racha?.horasSemana ?? 0), 0);
  // Anillo radial: avance promedio del equipo hacia las 25h de la semana.
  const pctEquipo = Math.round(
    members.reduce((s, m) => s + (m.racha?.pctSemana ?? 0), 0) / Math.max(1, members.length)
  );

  const primera = members[0]?.racha ?? null;
  const cierraMs = primera?.semana.cierraMs ?? 0;
  const restante = Math.max(0, cierraMs - Date.now());
  const dias = Math.floor(restante / 86_400_000);
  const horas = Math.floor((restante % 86_400_000) / 3_600_000);
  const cierreTxt = primera
    ? `${fechaCorta(primera.semana.fin)} · 8:00 pm (Venezuela)`
    : "domingo · 8:00 pm (Venezuela)";

  if (members.length === 0) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true }}
      transition={{ duration: 0.45 }}
      className="relative overflow-hidden rounded-3xl border border-emerald-100 bg-gradient-to-br from-emerald-50/80 via-white to-teal-50/60 p-5 shadow-[0_8px_30px_-14px_rgba(16,185,129,0.25)]"
    >
      <div className="pointer-events-none absolute -top-16 -right-16 w-48 h-48 rounded-full bg-emerald-200/30 blur-3xl" />

      <div className="relative flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="p-2.5 rounded-2xl bg-white border border-emerald-200 text-emerald-600 shadow-xs">
            <Flame className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-black text-slate-900">Racha semanal · reto de 25h</h3>
            <p className="text-[11px] text-slate-500 font-medium">
              Cierra el {cierreTxt} · 4 verdes = meta del mes (100h)
            </p>
          </div>
        </div>
        <span className="shrink-0 inline-flex items-center gap-2">
          {/* Anillo radial de avance promedio hacia las 25h */}
          <span
            className="relative w-12 h-12 rounded-full grid place-items-center shadow-xs"
            style={{
              background: `conic-gradient(#10b981 ${pctEquipo * 3.6}deg, #e2e8f0 0deg)`,
            }}
            title={`Avance promedio del equipo hacia las 25h: ${pctEquipo}%`}
          >
            <span className="absolute inset-[5px] rounded-full bg-white flex items-center justify-center">
              <span className="text-[10px] font-black font-mono text-emerald-700">{pctEquipo}%</span>
            </span>
          </span>
          <span className="inline-flex items-center gap-1 text-[10px] font-black text-emerald-800 bg-white border border-emerald-200 rounded-full px-2.5 py-1.5 shadow-xs">
            <Timer className="w-3.5 h-3.5" />
            {dias > 0 ? `${dias}d ` : ""}
            {horas}h
          </span>
        </span>
      </div>

      {/* KPIs */}
      <div className="relative grid grid-cols-3 gap-2 mt-4">
        <div className="rounded-2xl bg-white border border-emerald-200 p-3 text-center shadow-xs">
          <span className="flex items-center justify-center gap-1 text-[8.5px] font-black uppercase tracking-wider text-emerald-600">
            <CheckCircle2 className="w-3 h-3" /> En racha
          </span>
          <span className="block text-lg font-black font-mono text-emerald-700 mt-0.5">
            {withRacha.length}
          </span>
          <span className="text-[9px] text-slate-500 font-mono">cobran $2.50/h</span>
        </div>

        <div className="rounded-2xl bg-white border border-amber-200 p-3 text-center shadow-xs">
          <span className="flex items-center justify-center gap-1 text-[8.5px] font-black uppercase tracking-wider text-amber-600">
            <AlertTriangle className="w-3 h-3" /> A punto
          </span>
          <span className="block text-lg font-black font-mono text-amber-700 mt-0.5">
            {aPunto.length}
          </span>
          <span className="text-[9px] text-slate-500 font-mono">les faltan ≤5h</span>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200 p-3 text-center shadow-xs">
          <span className="flex items-center justify-center gap-1 text-[8.5px] font-black uppercase tracking-wider text-slate-500">
            <Users className="w-3 h-3" /> En juego
          </span>
          <span className="block text-lg font-black font-mono text-slate-700 mt-0.5">
            {enJuego.length}
          </span>
          <span className="text-[9px] text-slate-500 font-mono">
            {horasSemana.toFixed(0)}h esta semana
          </span>
        </div>
      </div>

      {/* A punto de cerrar la racha */}
      {aPunto.length > 0 && (
        <div className="relative mt-3.5">
          <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">
            A punto de cerrar la racha ({META_SEMANAL_HORAS}h)
          </span>
          <div className="flex flex-wrap gap-1.5 mt-2">
            {aPunto.slice(0, 8).map((m) => (
              <span
                key={m.nombre}
                className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-full px-2 py-1"
              >
                {nombreCorto(m.nombre)}
                <span className="font-mono text-amber-600">
                  −{(m.racha?.faltanSemana ?? 0).toFixed(1)}h
                </span>
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="relative mt-3.5 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono font-bold text-slate-500">
        <span>
          {verdesMes} agente{verdesMes === 1 ? "" : "s"} con las {VERDES_META_MES} semanas verdes del
          mes
        </span>
        {evaluando.length > 0 && (
          <span className="text-slate-400">{evaluando.length} en evaluación (sin historial)</span>
        )}
      </div>
    </motion.div>
  );
}

