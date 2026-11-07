import { useMetrics } from "@/hooks/useMetrics";
import { usePoolManager } from "@/hooks/usePoolManager";

export default function Dashboard({ onNavigate }: { onNavigate: (section: string) => void }) {
  const { metrics, loading: metricsLoading } = useMetrics();
  const { pool, loading: poolLoading } = usePoolManager();

  const totalSpots = metrics?.total_spots ?? 100;
  const activeAgents = metrics?.active_agents ?? 0;
  const atRiskAgents = metrics?.at_risk_agents ?? 0;
  const inactiveAgents = metrics?.inactive_agents ?? 0;
  const totalRecruits = metrics?.total_recruits ?? 0;
  const spotsRemaining = metrics?.spots_remaining ?? 0;
  const rejectedCandidates = metrics?.rejected_candidates ?? 0;
  const spotsPercent = totalSpots > 0 ? ((totalSpots - spotsRemaining) / totalSpots) * 100 : 0;
  const poolCount = pool.length;

  if (metricsLoading || poolLoading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-10 h-10 border-4 border-pastel-blue border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const sections = [
    { id: "global-settings", label: "Configuración", desc: "Ajustar plazas globales", icon: "⚙️" },
    { id: "pool", label: "Pool de Leads", desc: `${poolCount} leads sin asignar`, icon: "📋" },
    { id: "recruits", label: "Todos los Recruits", desc: `${totalRecruits} registros`, icon: "👥" },
    { id: "recruiters", label: "Reclutadores", desc: "Gestionar equipo", icon: "🎯" },
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: "Plazas Disponibles", value: spotsRemaining, sub: `de ${totalSpots}`, color: "text-pastel-rose" },
          { label: "Agentes Activos", value: activeAgents, sub: `${atRiskAgents} en riesgo`, color: "text-pastel-green" },
          { label: "Leads en Pool", value: poolCount, sub: "sin asignar", color: "text-pastel-amber" },
          { label: "Total Recruits", value: totalRecruits, sub: `${rejectedCandidates} rechazados`, color: "text-pastel-blue" },
        ].map((card) => (
          <div key={card.label} className="bg-white/80 border border-pastel-blue/40 rounded-2xl p-5 shadow-sm">
            <p className="text-pastel-muted text-[10px] font-bold uppercase tracking-wider mb-2">{card.label}</p>
            <div className={`text-3xl font-black tracking-tighter ${card.color}`}>{card.value}</div>
            <p className="text-pastel-muted text-xs mt-1">{card.sub}</p>
          </div>
        ))}
      </div>

      <div className="bg-white/60 border border-pastel-blue/40 rounded-2xl p-5 shadow-sm">
        <div className="flex items-center justify-between mb-3">
          <p className="text-pastel-text font-bold text-sm">Ocupación de Plazas</p>
          <span className="text-pastel-muted text-xs">{Math.round(spotsPercent)}% usado</span>
        </div>
        <div className="w-full h-4 bg-pastel-blue/20 rounded-full overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${spotsRemaining <= 10 ? "bg-pastel-rose" : spotsRemaining <= 25 ? "bg-pastel-amber" : "bg-pastel-green"}`}
            style={{ width: `${spotsPercent}%` }}
          />
        </div>
        {spotsRemaining <= 10 && (
          <p className="text-pastel-rose text-xs font-bold mt-2">⚠️ Plazas casi agotadas</p>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {sections.map((s) => (
          <button
            key={s.id}
            onClick={() => onNavigate(s.id)}
            className="text-left p-5 rounded-2xl border border-pastel-blue/40 bg-white/80 hover:bg-pastel-sky/10 transition-all shadow-sm hover:shadow-md"
          >
            <div className="text-2xl mb-2">{s.icon}</div>
            <h3 className="text-pastel-text font-bold text-sm">{s.label}</h3>
            <p className="text-pastel-muted text-xs mt-1">{s.desc}</p>
          </button>
        ))}
      </div>
    </div>
  );
}
