import { motion } from 'framer-motion';
import { Flame, TrendingUp, Users, Crown, DollarSign } from 'lucide-react';
import { useDashboard } from '../hooks/useDashboard';
import { cn } from '../lib/utils';

export default function DashboardPanel() {
  const { publicMetrics, myMetrics, loading, refetch } = useDashboard();

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="w-10 h-10 border-4 border-indigo-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  const spotsRemaining = publicMetrics?.spots_remaining ?? 0;
  const totalSpots = publicMetrics?.total_spots ?? 100;
  const spotsUrgency = spotsRemaining <= 10 ? 'text-rose-400' : spotsRemaining <= 25 ? 'text-amber-400' : 'text-emerald-400';
  const spotsPercent = ((totalSpots - spotsRemaining) / totalSpots) * 100;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-bold text-white">Dashboard Competitivo</h2>
        <button onClick={refetch} className="text-xs text-slate-400 hover:text-white transition-colors">
          Actualizar
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <motion.div
          whileHover={{ scale: 1.02 }}
          className="lg:col-span-1 bg-gradient-to-br from-indigo-600 to-violet-700 rounded-3xl p-6 shadow-2xl shadow-indigo-500/20 relative overflow-hidden"
        >
          <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full -mr-10 -mt-10" />
          <Crown className="text-amber-300 mb-4" size={28} />
          <h3 className="text-indigo-200 text-xs font-bold uppercase tracking-wider mb-2">Plazas Globales</h3>
          <div className={cn('text-5xl font-black tracking-tighter mb-2', spotsUrgency)}>
            {spotsRemaining}
          </div>
          <p className="text-indigo-200 text-sm mb-4">de {totalSpots} disponibles</p>
          <div className="w-full h-3 bg-white/10 rounded-full overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${spotsPercent}%` }}
              transition={{ duration: 1, ease: 'easeOut' }}
              className={cn(
                'h-full rounded-full',
                spotsRemaining <= 10 ? 'bg-rose-400' : spotsRemaining <= 25 ? 'bg-amber-400' : 'bg-emerald-400'
              )}
            />
          </div>
          {spotsRemaining <= 10 && (
            <motion.div
              animate={{ opacity: [1, 0.5, 1] }}
              transition={{ repeat: Infinity, duration: 1.5 }}
              className="flex items-center gap-1 mt-3 text-amber-300 text-xs font-bold"
            >
              <Flame size={14} />
              ¡Plazas casi agotadas!
            </motion.div>
          )}
        </motion.div>

        <motion.div
          whileHover={{ scale: 1.02 }}
          className="bg-slate-800/60 border border-slate-700/50 rounded-3xl p-6"
        >
          <div className="flex items-center gap-3 mb-4">
            <div className="w-10 h-10 rounded-xl bg-emerald-500/20 flex items-center justify-center">
              <DollarSign className="text-emerald-400" size={20} />
            </div>
            <div>
              <h3 className="text-white font-bold text-sm">Mis Ingresos Estimados</h3>
              <p className="text-slate-500 text-xs">Base + Bonos + Horas extra</p>
            </div>
          </div>
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-slate-400 text-xs">Base</span>
              <span className="text-white font-bold text-sm">${myMetrics?.base_income?.toFixed(2) ?? '0.00'}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-400 text-xs">Bonos ({myMetrics?.active_count ?? 0} agentes ≥100h)</span>
              <span className="text-emerald-300 font-bold text-sm">+${myMetrics?.bonus_income?.toFixed(2) ?? '0.00'}</span>
            </div>
            <div className="flex justify-between items-center">
              <span className="text-slate-400 text-xs">Horas extra (×$0.15)</span>
              <span className="text-amber-300 font-bold text-sm">+${myMetrics?.extra_income?.toFixed(2) ?? '0.00'}</span>
            </div>
            <div className="border-t border-slate-700 pt-2 flex justify-between items-center">
              <span className="text-white font-bold text-sm">Total Estimado</span>
              <span className="text-white font-black text-lg">
                ${myMetrics?.total_income?.toFixed(2) ?? '0.00'}
              </span>
            </div>
          </div>
        </motion.div>

        <motion.div
          whileHover={{ scale: 1.02 }}
          className="bg-slate-800/60 border border-slate-700/50 rounded-3xl p-6"
        >
          <h3 className="text-white font-bold text-sm mb-4 flex items-center gap-2">
            <TrendingUp size={16} className="text-indigo-400" />
            Mi Equipo
          </h3>
          <div className="space-y-3">
            <div className="flex justify-between items-center">
              <span className="text-slate-400 text-xs">Capacidad</span>
              <span className="text-white font-bold text-sm">
                {myMetrics?.capacity_used ?? 0}/{myMetrics?.capacity_total ?? 20}
              </span>
            </div>
            <div className="w-full h-3 bg-slate-700 rounded-full overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                animate={{ width: `${((myMetrics?.capacity_used ?? 0) / (myMetrics?.capacity_total ?? 20)) * 100}%` }}
                className={cn(
                  'h-full rounded-full transition-all',
                  (myMetrics?.capacity_used ?? 0) >= (myMetrics?.capacity_total ?? 20)
                    ? 'bg-rose-500'
                    : (myMetrics?.capacity_used ?? 0) >= (myMetrics?.capacity_total ?? 20) * 0.8
                    ? 'bg-amber-500'
                    : 'bg-emerald-500'
                )}
              />
            </div>
            <div className="grid grid-cols-3 gap-2 pt-2">
              <div className="text-center">
                <div className="text-emerald-400 font-black text-lg">{myMetrics?.active_count ?? 0}</div>
                <div className="text-slate-500 text-[10px]">Activos</div>
              </div>
              <div className="text-center">
                <div className="text-amber-400 font-black text-lg">{myMetrics?.at_risk_count ?? 0}</div>
                <div className="text-slate-500 text-[10px]">En Riesgo</div>
              </div>
              <div className="text-center">
                <div className="text-rose-400 font-black text-lg">{myMetrics?.inactive_count ?? 0}</div>
                <div className="text-slate-500 text-[10px]">Inactivos</div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="bg-slate-800/40 border border-slate-700/50 rounded-3xl p-6"
      >
        <h3 className="text-white font-bold text-sm mb-4 flex items-center gap-2">
          <Users size={16} className="text-slate-400" />
          Métricas Globales de la Agencia
        </h3>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="bg-slate-900/50 rounded-xl p-4 text-center">
            <div className="text-rose-400 font-black text-2xl">{publicMetrics?.rejected_candidates ?? 0}</div>
            <div className="text-slate-500 text-xs mt-1">Candidatos Rechazados</div>
          </div>
          <div className="bg-slate-900/50 rounded-xl p-4 text-center">
            <div className="text-slate-400 font-black text-2xl">{publicMetrics?.inactive_agents ?? 0}</div>
            <div className="text-slate-500 text-xs mt-1">Agentes Inactivos</div>
          </div>
          <div className="bg-slate-900/50 rounded-xl p-4 text-center">
            <div className="text-emerald-400 font-black text-2xl">{publicMetrics?.active_agents ?? 0}</div>
            <div className="text-slate-500 text-xs mt-1">Agentes Activos</div>
          </div>
          <div className="bg-slate-900/50 rounded-xl p-4 text-center">
            <div className="text-amber-400 font-black text-2xl">{publicMetrics?.at_risk_agents ?? 0}</div>
            <div className="text-slate-500 text-xs mt-1">Agentes En Riesgo</div>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
