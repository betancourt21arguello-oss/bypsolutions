import { motion } from 'framer-motion';
import { Users, TrendingUp, Target, AlertTriangle, CheckCircle, BarChart2, Flame, Clock } from 'lucide-react';
import { RachaDiaria } from '../utils/rachaDaily';
import { NeonInfo } from '../utils/neon';

export interface AgentSummary {
  id: string;
  name: string;
  avatar?: string;
  totalHours: number;
  racha: RachaDiaria;
  neon: NeonInfo;
  recruiterId?: string;
}

export interface RachaResumenProps {
  agents: AgentSummary[];
  className?: string;
  showRecruiterFilter?: boolean;
  selectedRecruiterId?: string;
  onRecruiterChange?: (id: string) => void;
  recruiters?: { id: string; name: string }[];
}

function MiniTrajectoryChart({ 
  verdes, 
  verdesProyectados, 
  semanaActual, 
  semanasTotales, 
  onTrack 
}: { 
  verdes: number; 
  verdesProyectados: number; 
  semanaActual: number; 
  semanasTotales: number; 
  onTrack: boolean;
}) {
  const barWidth = 100 / semanasTotales;
  
  return (
    <div className="flex items-end gap-1 h-16 relative" role="img" aria-label={`Proyección: ${verdesProyectados} de 4 semanas verdes`}>
      {[1, 2, 3, 4].map((semana) => {
        const completada = semana < semanaActual;
        const actual = semana === semanaActual;
        const futura = semana > semanaActual;
        const esVerde = semana <= verdes;
        const esProyectada = !esVerde && semana <= verdesProyectados && (actual || futura);
        
        let height = 20;
        if (esVerde) height = 80;
        else if (esProyectada) height = 60;
        else if (actual) height = 40;
        else if (futura) height = 20;
        
        let color = onTrack ? 'bg-pastel-green/30' : 'bg-pastel-amber/30';
        if (esVerde) color = 'bg-pastel-green';
        else if (esProyectada) color = onTrack ? 'bg-pastel-green/60' : 'bg-pastel-amber/60';
        else if (actual) color = onTrack ? 'bg-pastel-blue/60' : 'bg-pastel-amber/60';
        else color = 'bg-pastel-muted/30';
        
        return (
          <motion.div
            key={semana}
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: `${height}%`, opacity: 1 }}
            transition={{ duration: 0.4, delay: semana * 0.05, ease: 'easeOut' }}
            className={`flex-1 max-w-[${barWidth}%] rounded-t transition-all ${color}`}
            style={{ minWidth: '16px' }}
            title={`Semana ${semana}: ${esVerde ? '✓ Verde' : esProyectada ? '⚡ Proyectada' : actual ? 'En curso' : 'Por jugar'}`}
          >
            {esVerde && (
              <CheckCircle 
                size={10} 
                className="mx-auto mt-1 text-white drop-shadow" 
                aria-hidden="true"
              />
            )}
          </motion.div>
        );
      })}
      <div className="absolute bottom-0 left-0 right-0 flex justify-between text-[8px] text-pastel-muted px-1 -mb-4">
        {[1, 2, 3, 4].map(s => <span key={s} className="w-[25%] text-center">S{s}</span>)}
      </div>
    </div>
  );
}

function AgentCard({ agent, index }: { agent: AgentSummary; index: number }) {
  const { name, totalHours, racha, neon } = agent;
  const progressTo100 = Math.min(100, (totalHours / 100) * 100);
  const canRecover = !neon.onTrack && racha.semanasRestantesMes > 0 && racha.verdesProyectados < 4;
  
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: index * 0.05 }}
      className={`relative bg-white/60 border rounded-2xl p-4 transition-all hover:shadow-xl ${
        neon.level === 'supernova' 
          ? 'border-pastel-amber/50 bg-gradient-to-br from-pastel-amber/10 to-transparent'
          : neon.level === 'firing'
          ? 'border-pastel-green/50'
          : canRecover
          ? 'border-pastel-amber/50'
          : 'border-pastel-rose/50'
      }`}
    >
      {neon.level === 'supernova' && (
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          className="absolute -top-2 -right-2"
        >
          <span className="bg-gradient-to-r from-pastel-amber to-pastel-orange text-white px-2 py-0.5 rounded-full text-[10px] font-black flex items-center gap-1">
            <Flame size={10} /> META
          </span>
        </motion.div>
      )}
      
      {canRecover && (
        <motion.div
          initial={{ opacity: 0, scale: 0.8 }}
          animate={{ opacity: 1, scale: 1 }}
          className="absolute -top-2 -right-2"
        >
          <span className="bg-pastel-amber/20 text-pastel-amber px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1">
            <TrendingUp size={10} /> Recuperable
          </span>
        </motion.div>
      )}

      <div className="flex items-start gap-3">
        <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-pastel-blue to-pastel-sky flex items-center justify-center text-white font-black text-lg shrink-0">
          {name.charAt(0).toUpperCase()}
        </div>
        
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-bold text-pastel-text truncate">{name}</h4>
            <div className="flex items-center gap-1 shrink-0">
              <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${
                neon.level === 'supernova' ? 'bg-pastel-amber/20 text-pastel-amber' :
                neon.level === 'firing' ? 'bg-pastel-green/20 text-pastel-green' :
                'bg-pastel-amber/20 text-pastel-amber'
              }`}>
                {neon.level === 'supernova' ? '✓' : neon.level === 'firing' ? '🎯' : '⚡'}
              </span>
            </div>
          </div>
          
          <div className="flex items-center gap-3 mt-2 text-sm">
            <span className="font-mono font-bold text-pastel-text">{totalHours}h</span>
            <span className="text-pastel-muted">/ 100h</span>
            <span className="flex items-center gap-1 text-pastel-green">
              <CheckCircle size={12} /> {racha.verdes}/4
            </span>
          </div>
          
          <div className="mt-2 h-2 bg-pastel-bg rounded-full overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${progressTo100}%` }}
              transition={{ duration: 0.8, delay: 0.2 + index * 0.05, ease: 'easeOut' }}
              className={`h-full rounded-full ${neon.level === 'supernova' ? 'bg-gradient-to-r from-pastel-amber to-pastel-orange' : neon.level === 'firing' ? 'bg-pastel-green' : 'bg-pastel-amber'}`}
            />
          </div>
          
          <MiniTrajectoryChart
            verdes={racha.verdes}
            verdesProyectados={racha.verdesProyectados}
            semanaActual={racha.semanaActual}
            semanasTotales={4}
            onTrack={neon.onTrack}
          />
          
          <div className="mt-3 flex items-center justify-between text-xs">
            <span className={`flex items-center gap-1 ${neon.onTrack ? 'text-pastel-green' : 'text-pastel-amber'}`}>
              {neon.onTrack ? <CheckCircle size={12} /> : <AlertTriangle size={12} />}
              {neon.onTrack ? 'En meta' : 'Fuera de meta'}
            </span>
            <span className="text-pastel-muted flex items-center gap-1">
              <Clock size={10} /> {racha.semanasRestantesMes} sem
            </span>
          </div>
        </div>
      </div>
    </motion.div>
  );
}

function OnTrackRing({ percentage }: { percentage: number }) {
  const circumference = 2 * Math.PI * 50;
  const offset = circumference * (1 - percentage / 100);
  
  return (
    <div className="relative w-28 h-28 flex items-center justify-center">
      <svg className="w-full h-full -rotate-90">
        <circle
          cx="64"
          cy="64"
          r="50"
          fill="none"
          stroke="#1a1a1a"
          strokeWidth="6"
          opacity="0.2"
        />
        <motion.circle
          cx="64"
          cy="64"
          r="50"
          fill="none"
          stroke="#00FF88"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 1.5, ease: 'easeOut' }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <motion.span
          initial={{ scale: 0.5 }}
          animate={{ scale: 1 }}
          transition={{ duration: 0.5, delay: 0.5, type: 'spring', stiffness: 200 }}
          className="text-2xl font-black text-pastel-green"
        >
          {Math.round(percentage)}%
        </motion.span>
        <span className="text-[10px] font-medium text-pastel-muted">En meta</span>
      </div>
    </div>
  );
}

export default function RachaResumen({ 
  agents, 
  className = '',
  showRecruiterFilter = false,
  selectedRecruiterId,
  onRecruiterChange,
  recruiters = []
}: RachaResumenProps) {
  const totalAgents = agents.length;
  const onTrackAgents = agents.filter(a => a.neon.onTrack).length;
  const metaAgents = agents.filter(a => a.neon.level === 'supernova').length;
  const recoveringAgents = agents.filter(a => !a.neon.onTrack && a.racha.semanasRestantesMes > 0 && a.racha.verdesProyectados < 4).length;
  const lostAgents = agents.filter(a => !a.neon.onTrack && (a.racha.semanasRestantesMes === 0 || a.racha.verdesProyectados >= 4)).length;
  
  const onTrackPercentage = totalAgents > 0 ? (onTrackAgents / totalAgents) * 100 : 0;

  return (
    <div className={`space-y-6 ${className}`}>
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4"
      >
        <div>
          <h2 className="text-xl font-black text-pastel-text flex items-center gap-2">
            <Users size={24} className="text-pastel-blue" />
            Resumen de Racha del Equipo
          </h2>
          <p className="text-sm text-pastel-muted mt-1">
            {totalAgents} agente{totalAgents !== 1 ? 's' : ''} • {onTrackAgents} en meta • {metaAgents} en supernova
          </p>
        </div>
        
        {showRecruiterFilter && recruiters.length > 0 && (
          <select
            value={selectedRecruiterId || 'all'}
            onChange={(e) => onRecruiterChange?.(e.target.value)}
            className="px-4 py-2 bg-white/60 border border-pastel-blue/30 rounded-xl text-sm text-pastel-text focus:outline-none focus:ring-2 focus:ring-pastel-blue"
          >
            <option value="all">Todos los reclutadores</option>
            {recruiters.map(r => (
              <option key={r.id} value={r.id}>{r.name}</option>
            ))}
          </select>
        )}
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.1 }}
        className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.1 }}
          className="bg-white/60 border border-pastel-blue/30 rounded-2xl p-5 text-center"
        >
          <OnTrackRing percentage={onTrackPercentage} />
        </motion.div>
        
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.15 }}
          className="bg-white/60 border border-pastel-green/30 rounded-2xl p-5 text-center"
        >
          <div className="text-3xl font-black text-pastel-green">{onTrackAgents}</div>
          <div className="text-sm text-pastel-muted mt-1">En meta proyectada</div>
          <div className="text-xs text-pastel-green mt-1 flex items-center justify-center gap-1">
            <TrendingUp size={12} /> {totalAgents > 0 ? Math.round((onTrackAgents / totalAgents) * 100) : 0}% del equipo
          </div>
        </motion.div>
        
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.2 }}
          className="bg-white/60 border border-pastel-amber/30 rounded-2xl p-5 text-center"
        >
          <div className="text-3xl font-black text-pastel-amber">{metaAgents}</div>
          <div className="text-sm text-pastel-muted mt-1">Meta 100h+ (Supernova)</div>
          <div className="text-xs text-pastel-amber mt-1 flex items-center justify-center gap-1">
            <Flame size={12} /> $2.50/h + $3.33/h extra
          </div>
        </motion.div>
        
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.25 }}
          className="bg-white/60 border border-pastel-rose/30 rounded-2xl p-5 text-center"
        >
          <div className="text-3xl font-black text-pastel-rose">{recoveringAgents + lostAgents}</div>
          <div className="text-sm text-pastel-muted mt-1">Fuera de meta</div>
          <div className="text-xs text-pastel-amber mt-1 flex items-center justify-center gap-1">
            <AlertTriangle size={12} /> {recoveringAgents} recuperables, {lostAgents} perdidos
          </div>
        </motion.div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.2 }}
        className="bg-white/60 border border-pastel-blue/30 rounded-2xl p-5"
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-bold text-pastel-text flex items-center gap-2">
            <BarChart2 size={18} className="text-pastel-blue" />
            Detalle por agente
          </h3>
          <div className="flex items-center gap-2 text-xs text-pastel-muted">
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-pastel-green" /> Verde</span>
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-pastel-green/60" /> Proyectada</span>
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-pastel-blue/60" /> Actual</span>
          </div>
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {agents.map((agent, index) => (
            <AgentCard key={agent.id} agent={agent} index={index} />
          ))}
        </div>
        
        {agents.length === 0 && (
          <div className="text-center py-12 text-pastel-muted">
            <Users size={48} className="mx-auto mb-4 opacity-50" />
            <p>No hay agentes en este equipo</p>
          </div>
        )}
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.3 }}
        className="bg-gradient-to-br from-pastel-blue/10 to-pastel-sky/10 border border-pastel-blue/30 rounded-2xl p-5"
      >
        <h3 className="font-bold text-pastel-text flex items-center gap-2 mb-3">
          <Target size={18} className="text-pastel-blue" />
          Insights del equipo
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
          <div className="p-3 bg-white/60 rounded-xl">
            <p className="font-bold text-pastel-green">{onTrackAgents}/{totalAgents}</p>
            <p className="text-pastel-muted">Agentes en trayectoria para 4 verdes</p>
          </div>
          <div className="p-3 bg-white/60 rounded-xl">
            <p className="font-bold text-pastel-amber">{recoveringAgents}</p>
            <p className="text-pastel-muted">Agentes que pueden recuperar la meta</p>
          </div>
          <div className="p-3 bg-white/60 rounded-xl">
            <p className="font-bold text-pastel-rose">{lostAgents}</p>
            <p className="text-pastel-muted">Agentes fuera de meta sin recuperación</p>
          </div>
        </div>
        
        {recoveringAgents > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            className="mt-4 p-3 bg-pastel-green/10 border border-pastel-green/30 rounded-xl"
          >
            <p className="text-sm text-pastel-green font-bold flex items-center gap-1">
              <TrendingUp size={14} /> Oportunidad de recuperación
            </p>
            <p className="text-sm text-pastel-text mt-1">
              {recoveringAgents} agente{recoveringAgents !== 1 ? 's' : ''} {recoveringAgents !== 1 ? 'pueden' : 'puede'} aún alcanzar 4 verdes si completan 25h en las {Math.max(...agents.filter(a => !a.neon.onTrack).map(a => a.racha.semanasRestantesMes))} semanas restantes.
            </p>
          </motion.div>
        )}
      </motion.div>
    </div>
  );
}