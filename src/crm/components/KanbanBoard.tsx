import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Users, UserPlus, ArrowRight } from 'lucide-react';
import { useKanban } from '../hooks/useKanban';
import { useGlobalPool } from '../hooks/useGlobalPool';
import type { Recruit } from '../hooks/useGlobalPool';
import { cn } from '../lib/utils';

const COLUMN_CONFIG = {
  new:      { label: 'Nuevos',       color: 'border-pastel-sky/40 bg-pastel-sky/10',  badge: 'bg-pastel-sky/20 text-pastel-sky' },
  in_review:{ label: 'En Revisión',  color: 'border-pastel-amber/40 bg-pastel-amber/10', badge: 'bg-pastel-amber/20 text-pastel-amber' },
  approved: { label: 'Aprobados',    color: 'border-pastel-green/40 bg-pastel-green/10', badge: 'bg-pastel-green/20 text-pastel-green' },
  rejected: { label: 'Rechazados',  color: 'border-pastel-rose/40 bg-pastel-rose/10', badge: 'bg-pastel-rose/20 text-pastel-rose' },
} as const;

function RecruitCard({ recruit }: { recruit: Recruit }) {
  const hardwareOk = ['Samsung S20+', 'Google Pixel 6', 'Google Pixel 7', 'iPhone 13+'].some(h =>
    recruit.phone_model.toLowerCase().includes(h.toLowerCase().replace('+', ''))
  );

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      className="bg-white/80 border border-pastel-blue/40 rounded-xl p-4 hover:border-pastel-blue/50 transition-all group shadow-sm"
    >
      <h4 className="text-pastel-text font-semibold text-sm mb-2">{recruit.full_name}</h4>
      <div className="flex flex-wrap items-center gap-2">
        <span className={cn(
          'text-[10px] font-bold px-2 py-0.5 rounded-full uppercase',
          hardwareOk ? 'bg-pastel-green/20 text-pastel-green' : 'bg-pastel-rose/20 text-pastel-rose'
        )}>
          {hardwareOk ? '✓ Hardware OK' : '✗ Hardware NO'}
        </span>
        {recruit.score_test !== null && (
          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-pastel-blue/20 text-pastel-blue">
            Score: {recruit.score_test}
          </span>
        )}
      </div>
      {recruit.notes && <p className="text-pastel-muted text-xs mt-2 line-clamp-1">{recruit.notes}</p>}
    </motion.div>
  );
}

export default function KanbanBoard() {
  const { data, canApprove, moveRecruit, approveRecruit } = useKanban();
  const { pool, claimRecruit } = useGlobalPool();
  const [activeTab, setActiveTab] = useState<'pool' | 'kanban'>('pool');

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <button
          onClick={() => setActiveTab('pool')}
          className={cn(
            'px-4 py-2 rounded-xl text-sm font-bold transition-all',
            activeTab === 'pool'
              ? 'bg-pastel-amber/20 text-pastel-amber border border-pastel-amber/40'
              : 'bg-white/60 text-pastel-muted border border-pastel-blue/40 hover:text-pastel-text'
          )}
        >
          <Users size={16} className="inline mr-2" />
          Pool General ({pool.length})
        </button>
        <button
          onClick={() => setActiveTab('kanban')}
          className={cn(
            'px-4 py-2 rounded-xl text-sm font-bold transition-all',
            activeTab === 'kanban'
              ? 'bg-pastel-blue/20 text-pastel-blue border border-pastel-blue/40'
              : 'bg-white/60 text-pastel-muted border border-pastel-blue/40 hover:text-pastel-text'
          )}
        >
          Mi Embudo
        </button>
      </div>

      <AnimatePresence mode="wait">
        {activeTab === 'pool' ? (
          <motion.div
            key="pool"
            initial={{ opacity: 0, x: -20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 20 }}
            className="space-y-3"
          >
            {pool.length === 0 ? (
              <div className="text-center py-16 text-pastel-muted">
                <Users size={48} className="mx-auto mb-3 opacity-30" />
                <p className="text-sm">No hay leads disponibles en el pool general</p>
              </div>
            ) : (
              pool.map(recruit => (
                <div key={recruit.id} className="bg-white/70 border border-pastel-blue/40 rounded-xl p-4 flex items-center justify-between shadow-sm">
                  <div>
                    <h4 className="text-pastel-text font-semibold text-sm">{recruit.full_name}</h4>
                    <div className="flex items-center gap-2 mt-1">
                      <span className="text-xs text-pastel-muted">{recruit.phone_model}</span>
                      {recruit.score_test !== null && (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-pastel-blue/20 text-pastel-blue">
                          Score: {recruit.score_test}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={() => claimRecruit(recruit.id)}
                    className="flex items-center gap-1 px-4 py-2 bg-pastel-amber hover:bg-pastel-amber/80 text-white rounded-xl text-xs font-bold transition-all hover:scale-105"
                  >
                    <UserPlus size={14} />
                    Tomar Candidato
                  </button>
                </div>
              ))
            )}
          </motion.div>
        ) : (
          <motion.div
            key="kanban"
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -20 }}
            className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4"
          >
            {(Object.keys(COLUMN_CONFIG) as Array<keyof typeof COLUMN_CONFIG>).map(col => {
              const config = COLUMN_CONFIG[col];
              const recruits = data[col] ?? [];
              return (
                <motion.div
                  key={col}
                  layout
                  className={cn('rounded-2xl border p-4 min-h-[200px]', config.color)}
                >
                  <div className="flex items-center justify-between mb-4">
                    <h3 className="text-sm font-bold text-pastel-text uppercase tracking-wider">{config.label}</h3>
                    <span className={cn('text-xs font-bold px-2 py-0.5 rounded-full', config.badge)}>
                      {recruits.length}
                    </span>
                  </div>
                  <div className="space-y-3">
                    {recruits.map(recruit => (
                      <div key={recruit.id} className="space-y-2">
                        <RecruitCard recruit={recruit} />
                        {col === 'in_review' && (
                          <div className="flex gap-2">
                            <button
                              onClick={() => moveRecruit(recruit.id, 'new')}
                              className="flex-1 text-xs py-1.5 rounded-lg bg-pastel-blue/20 text-pastel-text hover:bg-pastel-blue/30 transition-all"
                            >
                              ← Volver
                            </button>
                            <button
                              onClick={() => approveRecruit(recruit.id)}
                              disabled={!canApprove}
                              title={!canApprove ? 'Plazas agotadas' : ''}
                              className={cn(
                                'flex-1 text-xs py-1.5 rounded-lg font-bold transition-all flex items-center justify-center gap-1',
                                canApprove
                                  ? 'bg-pastel-green/20 text-pastel-green hover:bg-pastel-green/30'
                                  : 'bg-pastel-blue/10 text-pastel-muted cursor-not-allowed'
                              )}
                            >
                              <ArrowRight size={12} />
                              Aprobar
                            </button>
                            <button
                              onClick={() => moveRecruit(recruit.id, 'rejected')}
                              className="flex-1 text-xs py-1.5 rounded-lg bg-pastel-rose/20 text-pastel-rose hover:bg-pastel-rose/30 transition-all"
                            >
                              Rechazar
                            </button>
                          </div>
                        )}
                        {col === 'new' && (
                          <button
                            onClick={() => moveRecruit(recruit.id, 'in_review')}
                            className="w-full text-xs py-1.5 rounded-lg bg-pastel-amber/20 text-pastel-amber hover:bg-pastel-amber/30 transition-all font-bold"
                          >
                            Mover a Revisión →
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}