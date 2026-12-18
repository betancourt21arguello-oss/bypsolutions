import { Award, CheckCircle } from "lucide-react";
import { EquipoMember, SupervisorStat } from "../types";
import { getHorasMes } from "../utils/neon";
import { nombreVisible } from "../utils/nombre";

interface AchievementGridProps {
  members: EquipoMember[];
  supervisors: SupervisorStat[];
}

interface Achievement {
  id: string;
  titulo: string;
  descripcion: string;
  requisito: string;
  badgeEmoji: string;
  colorClass: string;
  unlockedBy: string[]; // Names of people who unlocked it
}

export default function AchievementGrid({ members, supervisors }: AchievementGridProps) {
  const parseHours = (val: string | null) => parseFloat(val || "0") || 0;

  // Compute unlockers dynamically!
  const achievements: Achievement[] = [
    {
      id: "centurion",
      titulo: "Centurión de Campo",
      descripcion: "Lograr 100+ horas individuales producidas",
      requisito: ">= 100 horas producidas",
      badgeEmoji: "🛡️",
      colorClass: "from-amber-500/10 to-amber-500/20 text-amber-400 border-amber-500/20",
      unlockedBy: members
        .filter((m) => getHorasMes(m) >= 100)
        .map((m) => nombreVisible(m.nombre))
    },
    {
      id: "elite-global",
      titulo: "Leyenda del Apex",
      descripcion: "Lograr 150+ horas individuales producidas",
      requisito: ">= 150 horas producidas",
      badgeEmoji: "👑",
      colorClass: "from-violet-500/10 to-violet-500/20 text-violet-400 border-violet-500/20",
      unlockedBy: members
        .filter((m) => getHorasMes(m) >= 150)
        .map((m) => nombreVisible(m.nombre))
    },
    {
      id: "inmaculado",
      titulo: "Impecable",
      descripcion: "0 horas desaprobadas con un mínimo de 50h producidas",
      requisito: "0h desaprobadas y >= 50h",
      badgeEmoji: "✨",
      colorClass: "from-emerald-500/10 to-emerald-500/20 text-emerald-400 border-emerald-500/20",
      unlockedBy: members
        .filter((m) => getHorasMes(m) >= 50 && parseHours(m.no_aprobadas) === 0)
        .map((m) => nombreVisible(m.nombre))
    },
    {
      id: "super-division",
      titulo: "División de Élite",
      descripcion: "Supervisores cuyo equipo supera las 400 horas aprobadas",
      requisito: ">= 400h totales de equipo",
      badgeEmoji: "🤝",
      colorClass: "from-blue-500/10 to-blue-500/20 text-blue-400 border-blue-500/20",
      unlockedBy: supervisors
        .filter((s) => s.total_aprobadas >= 400)
        .map((s) => `Supervisor: ${nombreVisible(s.nombre)}`)
    },
    {
      id: "sinergia",
      titulo: "Sinergia de Hierro",
      descripcion: "Supervisor con 3 o más integrantes activos bajo su mando",
      requisito: ">= 3 miembros en el equipo",
      badgeEmoji: "👥",
      colorClass: "from-cyan-500/10 to-cyan-500/20 text-cyan-400 border-cyan-500/20",
      unlockedBy: supervisors
        .filter((s) => s.total_miembros >= 3)
        .map((s) => `Supervisor: ${nombreVisible(s.nombre)}`)
    },
    {
      id: "efecto-empower",
      titulo: "Efecto de aprobación",
      descripcion: "Tener una eficiencia de aprobación de equipo mayor al 95%",
      requisito: ">= 95% ratio de aprobación",
      badgeEmoji: "🎯",
      colorClass: "from-rose-500/10 to-rose-500/20 text-rose-400 border-rose-500/20",
      unlockedBy: members
        .filter((m) => {
          // El logro mide eficiencia de aprobación, y las horas desaprobadas no
          // tienen un prev_month con el que netearse: se evalúa sobre los
          // acumulados de la fila (criterio histórico).
          const app = parseHours(m.horas_aprobadas);
          const noApp = parseHours(m.no_aprobadas);
          return app >= 40 && (app / (app + noApp)) * 100 >= 95;
        })
        .map((m) => nombreVisible(m.nombre))
    }
  ];

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <div className="p-1.5 bg-zinc-950 border border-zinc-900 rounded-lg text-violet-400">
          <Award className="w-4 h-4" />
        </div>
        <div>
          <h3 className="text-sm font-bold tracking-tight">Logros y Hitos del Equipo</h3>
          <p className="text-[11px] text-zinc-500">Logros gamificados desbloqueados automáticamente según productividad</p>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {achievements.map((ach) => {
          const isUnlocked = ach.unlockedBy.length > 0;

          return (
            <div 
              key={ach.id} 
              className={`relative overflow-hidden rounded-xl border p-4 transition-all duration-300 ${
                isUnlocked 
                  ? "bg-zinc-900/10 border-zinc-800/80 shadow-[0_2px_15px_-3px_rgba(0,0,0,0.4)]" 
                  : "bg-zinc-950/40 border-zinc-950 text-zinc-550 opacity-60"
              }`}
            >
              {/* Background gradient indicator */}
              {isUnlocked && (
                <div className={`absolute -right-12 -bottom-12 w-24 h-24 rounded-full bg-gradient-to-br opacity-5 blur-xl ${
                  ach.id === "centurion" ? "from-amber-500" : ach.id === "elite-global" ? "from-violet-500" : "from-emerald-500"
                }`} />
              )}

              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xl" role="img" aria-label={ach.titulo}>
                      {ach.badgeEmoji}
                    </span>
                    <h4 className={`text-xs font-bold ${isUnlocked ? "text-zinc-150" : "text-zinc-500"}`}>
                      {ach.titulo}
                    </h4>
                  </div>
                  <p className="text-[10px] text-zinc-500 leading-normal max-w-[200px]">
                    {ach.descripcion}
                  </p>
                </div>

                <div className={`px-2 py-0.5 rounded text-[8px] font-mono font-bold tracking-wider uppercase border ${
                  isUnlocked 
                    ? "bg-emerald-950/20 text-emerald-400 border-emerald-900/30" 
                    : "bg-zinc-900/40 text-zinc-600 border-zinc-900"
                }`}>
                  {isUnlocked ? "Desbloqueado" : "Bloqueado"}
                </div>
              </div>

              {/* Requirement & Unlocked list */}
              <div className="mt-3.5 pt-3.5 border-t border-zinc-900/60 flex flex-col gap-1.5">
                <span className="text-[9px] font-mono text-zinc-500">
                  REQUISITO: <span className="text-zinc-400 font-semibold">{ach.requisito}</span>
                </span>
                
                {isUnlocked ? (
                  <div className="flex flex-wrap gap-1 mt-1 max-h-[36px] overflow-y-auto">
                    {ach.unlockedBy.map((name) => (
                      <span 
                        key={name}
                        className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-850 text-[9px] text-zinc-300 font-medium"
                      >
                        <CheckCircle className="w-2.5 h-2.5 text-emerald-400 shrink-0" />
                        <span className="truncate max-w-[80px]">{name.replace("Supervisor: ", "")}</span>
                      </span>
                    ))}
                  </div>
                ) : (
                  <span className="text-[9px] text-zinc-600 italic">Nadie ha desbloqueado este logro todavía</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
