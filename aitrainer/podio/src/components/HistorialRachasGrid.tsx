import { motion } from "framer-motion";
import { CalendarDays, Flame } from "lucide-react";
import { EquipoMember } from "../types";
import HistorialRachas from "./HistorialRachas";

interface HistorialRachasGridProps {
  members: EquipoMember[];
}

/**
 * Historial de rachas pasadas para todos los agentes con datos disponibles.
 * Se muestra solo cuando se activa el toggle "Ver historial de rachas".
 * Cada tarjeta muestra la trayectoria semanal cerrada de un agente,
 * con verdes, rojo y pendientes de QC.
 */
export default function HistorialRachasGrid({
  members,
}: HistorialRachasGridProps) {
  const conHistorial = members.filter(
    (m) => m.racha?.historial && m.racha.historial.length > 1
  );

  if (conHistorial.length === 0) {
    return (
      <div className="mt-3 rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-3 py-2.5">
        <p className="text-[10px] font-bold text-slate-500 leading-snug">
          <CalendarDays className="w-3.5 h-3.5" />
          Todavía no hay semanas cerradas para ningún agente. El historial
          aparece cuando cierra el primer domingo.
        </p>
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.1 }}
      className="mt-3 rounded-2xl border border-slate-200 bg-white p-3 shadow-xs"
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-slate-500">
          <CalendarDays className="w-3.5 h-3.5" />
          Historial de rachas pasadas
        </span>
        <span className="inline-flex items-center gap-1 text-[9.5px] font-black text-amber-700 bg-amber-50 border border-amber-200 rounded-full px-2 py-0.5">
          <Flame className="w-3 h-3" />
          {conHistorial.length} agente{conHistorial.length === 1 ? "" : "s"}
          con historial
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {conHistorial.map((m) => (
          <HistorialRachas key={m.nombre} racha={m.racha ?? undefined} />
        ))}
      </div>

      {conHistorial.length < members.length && (
        <p className="mt-2 text-[9px] font-mono text-slate-400 text-center">
          {members.length - conHistorial.length} agente{" "}
          {members.length - conHistorial.length === 1 ? "" : "s"} sin datos
          de historial aún.
        </p>
      )}
    </motion.div>
  );
}
