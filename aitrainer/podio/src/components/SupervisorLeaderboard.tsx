import { useState } from "react";
import { Users, Shield, ChevronDown, ChevronUp, Star } from "lucide-react";
import { EquipoMember, SupervisorStat } from "../types";
import { getCompensationInfo, formatCurrency } from "../utils/compensation";
import { nombreCorto, getHorasMes } from "../utils/neon";

interface SupervisorLeaderboardProps {
  members: EquipoMember[];
}

export default function SupervisorLeaderboard({ members }: SupervisorLeaderboardProps) {
  const [expandedSupervisor, setExpandedSupervisor] = useState<string | null>(null);
  const parseHours = (val: string | null) => parseFloat(val || "0") || 0;

  const getSupervisorStats = (): SupervisorStat[] => {
    const groups: { [key: string]: EquipoMember[] } = {};
    members.forEach((m) => {
      const supName = (m.supervisor || "Sin Supervisor").trim();
      if (!groups[supName]) groups[supName] = [];
      groups[supName].push(m);
    });

    const stats: SupervisorStat[] = Object.keys(groups).map((name) => {
      const teamMembers = groups[name];
      let totalApproved = 0; // horas del MES CORRIENTE (horas_aprobadas − prev_month)
      let totalApprovedRaw = 0; // acumuladas, solo para el ratio de eficacia
      let totalNoApproved = 0;
      teamMembers.forEach((m) => {
        totalApproved += getHorasMes(m);
        totalApprovedRaw += parseHours(m.horas_aprobadas);
        totalNoApproved += parseHours(m.no_aprobadas);
      });
      const avgApproved = teamMembers.length > 0 ? totalApproved / teamMembers.length : 0;
      // La eficacia se mantiene sobre los acumulados (las horas desaprobadas no
      // tienen prev_month con el que netearse).
      const total = totalApprovedRaw + totalNoApproved;
      const ratio = total > 0 ? (totalApprovedRaw / total) * 100 : 100;
      const sortedTeam = [...teamMembers].sort((a, b) => getHorasMes(b) - getHorasMes(a));
      return {
        nombre: name,
        total_aprobadas: totalApproved,
        total_no_aprobadas: totalNoApproved,
        avg_aprobadas: avgApproved,
        total_miembros: teamMembers.length,
        ratio_aprobacion: Math.round(ratio),
        miembros: sortedTeam
      };
    });
    return stats.sort((a, b) => b.total_aprobadas - a.total_aprobadas);
  };

  const supervisorStats = getSupervisorStats();
  const toggleExpand = (name: string) => setExpandedSupervisor(expandedSupervisor === name ? null : name);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-blue-50 border border-blue-100 rounded-xl text-blue-600"><Shield className="w-4 h-4" /></div>
          <div>
            <h3 className="text-[15px] font-bold tracking-tight text-slate-800">Rendimiento por Supervisor</h3>
            <p className="text-[11px] text-slate-500">Equipos ordenados por volumen total de horas aprobadas</p>
          </div>
        </div>
        <div className="px-3 py-1 rounded-full bg-blue-50 border border-blue-100 text-blue-700 text-[11px] font-bold">{supervisorStats.length} Divisiones</div>
      </div>

      <div className="grid grid-cols-1 gap-3">
        {supervisorStats.map((sup, idx) => {
          const isTop = idx === 0 && sup.total_aprobadas > 0;
          const isExpanded = expandedSupervisor === sup.nombre;
          const totalPayment = sup.miembros.reduce(
            (sum, m) => sum + getCompensationInfo(parseHours(m.horas_aprobadas), m.prev_month).payment,
            0
          );
          return (
            <div key={sup.nombre} className={`overflow-hidden rounded-[18px] border-2 transition-all duration-300 bg-white ${isTop ? "border-amber-200 shadow-[0_8px_30px_-10px_rgba(251,191,36,0.3)]" : "border-slate-200 shadow-sm hover:border-blue-200"}`}>
              <div onClick={() => toggleExpand(sup.nombre)} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer select-none">
                <div className="flex items-center gap-3">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center font-bold text-xs border-2 ${isTop ? "bg-amber-100 border-amber-200 text-amber-800" : "bg-slate-50 border-slate-200 text-slate-600"}`}>{idx + 1}</div>
                  <div>
                    <div className="flex items-center gap-2"><span className="text-[13px] font-bold text-slate-800">{sup.nombre}</span>{isTop && <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 border border-amber-200 text-amber-800 text-[9px] font-bold uppercase"><Star className="w-3 h-3 fill-amber-500" /> Líder</span>}</div>
                    <span className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5"><Users className="w-3 h-3" /> {sup.total_miembros} miembros • Pago equipo: {formatCurrency(totalPayment)}</span>
                  </div>
                </div>
                <div className="flex items-center justify-between sm:justify-end gap-6 sm:gap-8 border-t sm:border-t-0 border-slate-100 pt-2 sm:pt-0">
                  <div className="text-left sm:text-right"><span className="block text-[10px] uppercase font-bold text-slate-400">Horas Aprobadas</span><span className="text-[14px] font-black font-mono text-slate-800">{sup.total_aprobadas.toFixed(1)}h</span></div>
                  <div className="text-left sm:text-right"><span className="block text-[10px] uppercase font-bold text-slate-400">Promedio</span><span className="text-[14px] font-bold font-mono text-blue-600">{sup.avg_aprobadas.toFixed(1)}h</span></div>
                  <div className="text-left sm:text-right"><span className="block text-[10px] uppercase font-bold text-slate-400">Eficacia</span><span className="text-[14px] font-bold font-mono text-emerald-600">{sup.ratio_aprobacion}%</span></div>
                  <div className="text-slate-400 pl-2">{isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}</div>
                </div>
              </div>
              {isExpanded && (
                <div className="border-t border-slate-100 bg-slate-50/50 p-4 space-y-2.5 animate-fade-in">
                  <div className="text-[10px] uppercase font-bold text-slate-500 tracking-wider mb-2">Desglose de Productividad</div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {sup.miembros.map((member, mIdx) => {
                      const appHoursTotales = parseHours(member.horas_aprobadas);
                      // Se muestra el mes corriente, pero el pago se calcula con
                      // el acumulado + prev_month (como en el resto del podio).
                      const appHours = getHorasMes(member);
                      const comp = getCompensationInfo(appHoursTotales, member.prev_month);
                      return (
                        <div key={member.nombre} className="p-3 rounded-xl border border-slate-200 bg-white hover:border-blue-200 transition-all flex items-center justify-between">
                          <div className="flex items-center gap-2.5">
                            <span className="text-[10px] font-mono text-slate-400 font-bold">#{mIdx + 1}</span>
                            <div>
                              <span className="text-[12px] font-semibold text-slate-800 flex items-center gap-1">{nombreCorto(member.nombre)}</span>
                              <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border mt-0.5 inline-block ${comp.color.badgeBg} ${comp.color.border} ${comp.color.text}`}>{comp.emoji} {comp.label} • {formatCurrency(comp.payment)}</span>
                            </div>
                          </div>
                          <div className="text-right"><span className="text-[12px] font-bold font-mono text-slate-800">{appHours.toFixed(1)}h</span><span className="block text-[9px] font-mono text-slate-500">${comp.rate.toFixed(2)}/h</span></div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
