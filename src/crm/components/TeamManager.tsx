import { motion } from 'framer-motion';
import { AlertTriangle, RotateCcw, Monitor, Activity } from 'lucide-react';
import { useTeamManager } from '../hooks/useTeamManager';
import { cn } from '../lib/utils';

const TABS: { key: 'active' | 'at_risk' | 'inactive'; label: string; activeClasses: string; inactiveClasses: string }[] = [
  { key: 'active',  label: 'Activos',    activeClasses: 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30', inactiveClasses: 'text-slate-400 hover:text-slate-300' },
  { key: 'at_risk', label: 'En Riesgo',  activeClasses: 'bg-amber-500/20 text-amber-300 border border-amber-500/30',    inactiveClasses: 'text-slate-400 hover:text-slate-300' },
  { key: 'inactive',label: 'Inactivos',  activeClasses: 'bg-rose-500/20 text-rose-300 border border-rose-500/30',       inactiveClasses: 'text-slate-400 hover:text-slate-300' },
];

export default function TeamManager() {
  const { filtered, loading, filter, setFilter, spotsRemaining, getUrgencyBadge, reactivateAgent } = useTeamManager();

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold text-white">Gestión de Célula</h2>

      <div className="flex items-center gap-2 bg-slate-800/50 p-1 rounded-xl w-fit">
        {TABS.map(tab => {
          const isActive = filter === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setFilter(tab.key)}
              className={cn(
                'px-4 py-2 rounded-lg text-sm font-bold transition-all',
                isActive ? tab.activeClasses : tab.inactiveClasses
              )}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <div className="w-10 h-10 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="text-center py-16 text-slate-500">
          <Activity size={48} className="mx-auto mb-3 opacity-30" />
          <p className="text-sm">No hay agentes en esta categoría</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filtered.map(agent => {
            const urgency = getUrgencyBadge(agent);
            const isGrayscale = agent.status === 'inactive';
            const progress = Math.min((agent.active_hours / 100) * 100, 100);

            return (
              <motion.div
                key={agent.id}
                whileHover={{ y: -4 }}
                className={cn(
                  'rounded-2xl border p-5 transition-all',
                  urgency ? 'border-rose-500/50 bg-rose-500/5' : 'border-slate-700/50 bg-slate-800/40',
                  isGrayscale && 'opacity-60 grayscale'
                )}
              >
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-full bg-gradient-to-br from-indigo-500 to-violet-600 flex items-center justify-center text-white font-black text-sm">
                      {agent.recruits?.full_name?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() ?? '??'}
                    </div>
                    <div>
                      <h4 className="text-white font-bold text-sm">{agent.recruits?.full_name ?? 'Desconocido'}</h4>
                      <p className="text-slate-500 text-xs">{agent.recruits?.phone_model ?? '—'}</p>
                    </div>
                  </div>
                  {agent.has_headmount ? (
                    <span className="text-emerald-400" title="Headmount OK"><Monitor size={16} /></span>
                  ) : (
                    <span className="text-rose-400" title="Sin headmount"><Monitor size={16} /></span>
                  )}
                </div>

                {urgency && (
                  <div className="flex items-center gap-1 bg-rose-500/20 text-rose-300 text-xs font-bold px-3 py-2 rounded-lg mb-3">
                    <AlertTriangle size={14} />
                    {urgency}
                  </div>
                )}

                <div className="space-y-2 mb-4">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400">Progreso horas</span>
                    <span className="text-white font-bold">{agent.active_hours.toFixed(1)}/100h</span>
                  </div>
                  <div className="w-full h-2.5 bg-slate-700 rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${progress}%` }}
                      className={cn(
                        'h-full rounded-full',
                        progress >= 100 ? 'bg-emerald-500' : progress >= 70 ? 'bg-amber-500' : 'bg-rose-500'
                      )}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between">
                  <span className={cn(
                    'text-[10px] font-bold px-2 py-0.5 rounded-full uppercase',
                    agent.status === 'active' ? 'bg-emerald-500/20 text-emerald-300' :
                    agent.status === 'at_risk' ? 'bg-amber-500/20 text-amber-300' :
                    'bg-rose-500/20 text-rose-300'
                  )}>
                    {agent.status === 'active' ? 'Activo' : agent.status === 'at_risk' ? 'En Riesgo' : 'Inactivo'}
                  </span>

                  {agent.status === 'inactive' && spotsRemaining > 0 && (
                    <button
                      onClick={() => reactivateAgent(agent.id)}
                      className="flex items-center gap-1 px-3 py-1.5 bg-emerald-500 hover:bg-emerald-400 text-slate-900 rounded-lg text-xs font-bold transition-all"
                    >
                      <RotateCcw size={12} />
                      Reactivar
                    </button>
                  )}
                </div>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}
