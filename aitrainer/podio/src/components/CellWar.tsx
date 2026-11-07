import { motion } from "framer-motion";
import { Swords, Zap } from "lucide-react";
import { EquipoMember } from "../types";
import { getHorasMes } from "../utils/neon";
import { getTierMeta } from "../utils/tiers";
import { nombreVisible } from "../utils/nombre";

interface CellWarProps {
  members: EquipoMember[];
}

interface CellStat {
  nombre: string;
  total: number;
  qualified: number; // 100h+ (meta del mes)
  pctQualified: number;
  enRacha: number; // miembros con racha semanal activa
  volumen: number;
}

export default function CellWar({ members }: CellWarProps) {
  // Filtrar miembros sin supervisor asignado
  const filteredMembers = members.filter((m) => {
    const sup = (m.supervisor || "").trim().toLowerCase();
    return sup && !sup.includes("sin supervisor");
  });

  const groups: Record<string, EquipoMember[]> = {};
  filteredMembers.forEach((m) => {
    const sup = (m.supervisor || "Comunidad ByP").trim();
    (groups[sup] = groups[sup] || []).push(m);
  });

  const cells: CellStat[] = Object.entries(groups).map(([nombre, team]) => {
    // La guerra de células mide la producción DEL MES: horas_aprobadas −
    // prev_month, con el umbral de la meta (100h, misma referencia que el
    // tramo $2.50/h) y el volumen total de la célula.
    const qualified = team.filter((m) => getHorasMes(m) >= getTierMeta(m.tier ?? 1).metaHoras).length;
    const enRacha = team.filter((m) => m.racha?.enRacha).length;
    const volumen = team.reduce((s, m) => s + getHorasMes(m), 0);
    return {
      nombre,
      total: team.length,
      qualified,
      pctQualified: team.length > 0 ? (qualified / team.length) * 100 : 0,
      enRacha,
      volumen,
    };
  });

  // Orden: % calificados desc, luego volumen
  cells.sort((a, b) => b.pctQualified - a.pctQualified || b.volumen - a.volumen);
  const maxVol = Math.max(...cells.map((c) => c.volumen), 1);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between px-1">
        <h3 className="text-xs font-black uppercase tracking-widest text-slate-500 flex items-center gap-1.5">
          <Swords className="w-3.5 h-3.5 text-blue-600" /> Guerra de Células · Supervisores
        </h3>
        <span className="text-[11px] font-mono font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-0.5 rounded-full">
          {cells.length} células
        </span>
      </div>

      <motion.div
        initial="hidden"
        whileInView="show"
        viewport={{ once: true }}
        variants={{ hidden: {}, show: { transition: { staggerChildren: 0.06 } } }}
        className="flex flex-col gap-2.5"
      >
        {cells.map((cell, idx) => {
          const isTop = idx === 0;
          return (
            <motion.div
              key={cell.nombre}
              variants={{
                hidden: { opacity: 0, x: -14 },
                show: { opacity: 1, x: 0, transition: { duration: 0.38 } },
              }}
              className={`rounded-3xl border p-4 transition-all ${
                isTop
                  ? "bg-gradient-to-r from-blue-50/90 via-white to-sky-50/70 border-blue-300 shadow-[0_8px_25px_-10px_rgba(2,132,199,0.18)]"
                  : "bg-white border-slate-100 shadow-xs"
              }`}
            >
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2.5">
                  <span
                    className={`w-7 h-7 rounded-xl flex items-center justify-center text-xs font-black ${
                      isTop
                        ? "bg-blue-600 text-white shadow-xs"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    #{idx + 1}
                  </span>
                  <div>
                    <span className="text-sm font-black text-slate-900">
                      Célula {nombreVisible(cell.nombre).split(" ")[0]}
                    </span>
                    {isTop && (
                      <span className="ml-1.5 text-[9.5px] font-black text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full">
                        🔥 LÍDER
                      </span>
                    )}
                    <div className="text-[10px] text-slate-400 font-medium">
                      {cell.total} agentes activos · {cell.enRacha} en racha
                    </div>
                  </div>
                </div>

                <div className="text-right">
                  <span className="text-base font-black font-mono text-slate-900">
                    {Math.round(cell.pctQualified)}%
                  </span>
                  <div className="text-[9px] text-slate-400 uppercase font-bold">
                    calificados meta
                  </div>
                </div>
              </div>

              {/* Barra 1: % calificados meta */}
              <div className="mb-2.5">
                <div className="flex justify-between text-[9.5px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  <span>Agentes con la meta cumplida</span>
                  <span className="text-slate-800 font-mono">
                    {cell.qualified}/{cell.total}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 border border-slate-200 overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    whileInView={{ width: `${cell.pctQualified}%` }}
                    viewport={{ once: true }}
                    transition={{ duration: 1, ease: "easeOut" }}
                    className={`h-full rounded-full ${
                      isTop
                        ? "bg-gradient-to-r from-blue-500 via-sky-400 to-blue-600"
                        : "bg-gradient-to-r from-blue-400 to-sky-400"
                    }`}
                  />
                </div>
              </div>

              {/* Barra 2: volumen total de horas */}
              <div>
                <div className="flex justify-between text-[9.5px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  <span className="flex items-center gap-1">
                    <Zap className="w-3 h-3 text-violet-500" /> Volumen de producción
                  </span>
                  <span className="font-mono text-slate-800">
                    {cell.volumen.toFixed(0)}h totales
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-100 border border-slate-200 overflow-hidden">
                  <motion.div
                    initial={{ width: 0 }}
                    whileInView={{ width: `${(cell.volumen / maxVol) * 100}%` }}
                    viewport={{ once: true }}
                    transition={{ duration: 1.2, ease: "easeOut", delay: 0.15 }}
                    className="h-full rounded-full bg-gradient-to-r from-violet-500 to-indigo-500"
                  />
                </div>
              </div>
            </motion.div>
          );
        })}
      </motion.div>
    </div>
  );
}
