import { motion, AnimatePresence } from 'framer-motion';
import { Flame, TrendingUp, Target, Award, Zap, AlertTriangle, CheckCircle, Clock, BarChart2 } from 'lucide-react';
import { NeonInfo } from '../utils/neon';
import { RachaDiaria } from '../utils/rachaDaily';
import { CompensationInfo } from '../utils/compensation';
import { getMilestoneProgress } from '../utils/neon';
import RobotAvatar, { RobotState } from './RobotAvatar';
import { triggerConfetti, checkAndTriggerMilestones, ConfettiType } from '../utils/confetti';
import { useEffect, useRef, useState } from 'react';

export interface AgentProgressHeroProps {
  totalHours: number;
  racha: RachaDiaria;
  neon: NeonInfo;
  compensation: CompensationInfo;
  previousHours?: number;
  previousRacha?: number;
  className?: string;
}

const MILESTONES = [25, 50, 75, 100];

function MilestoneBadge({ milestone, reached, current, animated }: { milestone: number; reached: boolean; current: boolean; animated: boolean }) {
  return (
    <motion.div
      initial={{ scale: 0.8, opacity: 0 }}
      animate={{ scale: reached ? 1 : current && animated ? 1.1 : 1, opacity: 1 }}
      transition={{ duration: 0.3, delay: milestone * 0.05 }}
      className={`flex flex-col items-center gap-1 px-3 py-2 rounded-xl transition-all ${
        reached
          ? 'bg-gradient-to-br from-pastel-amber to-pastel-orange text-white shadow-lg shadow-pastel-amber/30'
          : current
          ? 'bg-gradient-to-br from-pastel-blue to-pastel-sky text-white shadow-lg shadow-pastel-blue/30 animate-pulse'
          : 'bg-white/60 border border-pastel-blue/30 text-pastel-muted'
      }`}
    >
      <span className="text-xs font-bold uppercase tracking-wider">
        {milestone}h
      </span>
      <span className="text-[10px] font-medium">
        {reached ? '✓' : current ? '→' : '🔒'}
      </span>
    </motion.div>
  );
}

function WeekProgressBar({ semana, horas, meta, cumplida, evaluable, actual, proyectada }: { 
  semana: number; 
  horas: number; 
  meta: number; 
  cumplida: boolean; 
  evaluable: boolean; 
  actual: boolean; 
  proyectada: boolean;
}) {
  const progress = Math.min(100, (horas / meta) * 100);
  const color = cumplida ? 'bg-pastel-green' : actual ? 'bg-pastel-blue' : proyectada ? 'bg-pastel-amber' : 'bg-pastel-blue/30';
  
  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: semana * 0.05 }}
      className="flex flex-col gap-1.5"
    >
      <div className="flex items-center justify-between text-xs">
        <span className={`font-bold ${cumplida ? 'text-pastel-green' : actual ? 'text-pastel-blue' : proyectada ? 'text-pastel-amber' : 'text-pastel-muted'}`}>
          Semana {semana}
        </span>
        <span className="font-mono text-pastel-text">
          {horas}/{meta}h
        </span>
      </div>
      <div className="w-full h-2.5 bg-pastel-bg rounded-full overflow-hidden relative">
        <motion.div
          initial={{ width: 0 }}
          animate={{ width: `${progress}%` }}
          transition={{ duration: 0.8, ease: 'easeOut', delay: semana * 0.05 }}
          className={`${color} h-full rounded-full ${actual || proyectada ? 'animate-pulse' : ''}`}
        />
        {!evaluable && !cumplida && (
          <div className="absolute inset-0 flex items-center justify-center">
            <span className="text-[10px] text-pastel-muted font-medium">Pendiente</span>
          </div>
        )}
      </div>
      <div className="flex items-center gap-1 text-[10px]">
        {cumplida && <CheckCircle size={10} className="text-pastel-green" />}
        {proyectada && <Zap size={10} className="text-pastel-amber animate-pulse" />}
        <span className={cumplida ? 'text-pastel-green' : 'text-pastel-muted'}>
          {cumplida ? 'Verde ✓' : proyectada ? 'Proyectada ⚡' : actual ? 'En curso' : 'Por jugar'}
        </span>
      </div>
    </motion.div>
  );
}

function ProjectedRateBadge({ neon, compensation, racha }: { neon: NeonInfo; compensation: CompensationInfo; racha: RachaDiaria }) {
  const isOnTrack = neon.level === 'firing';
  
  return (
    <motion.div
      initial={{ opacity: 0, y: -20, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.5, ease: 'easeOut' }}
      className={`relative p-4 rounded-2xl border-2 overflow-hidden ${
        isOnTrack
          ? 'bg-gradient-to-r from-pastel-green/10 to-pastel-emerald/10 border-pastel-green/50'
          : 'bg-gradient-to-r from-pastel-amber/10 to-pastel-orange/10 border-pastel-amber/50'
      }`}
    >
      <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/5 to-transparent" />
      
      <AnimatePresence mode="wait">
        <motion.div
          key={neon.level}
          initial={{ opacity: 0, x: -20 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: 20 }}
          transition={{ duration: 0.3 }}
          className="relative flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <motion.div
              animate={{ 
                scale: [1, 1.1, 1],
                opacity: [0.7, 1, 0.7]
              }}
              transition={{ duration: neon.pulseSpeed, repeat: Infinity }}
              className="p-3 rounded-xl bg-white/20 backdrop-blur-sm"
            >
              {isOnTrack ? (
                <Target size={24} className="text-pastel-green" />
              ) : (
                <AlertTriangle size={24} className="text-pastel-amber" />
              )}
            </motion.div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-pastel-muted mb-0.5">
                {isOnTrack ? 'TASA PROYECTADA' : 'TASA PROYECTADA'}
              </p>
              <motion.p
                key={neon.projectedRate}
                initial={{ scale: 0.8 }}
                animate={{ scale: 1 }}
                className="text-3xl font-black tabular-nums"
                style={{ color: isOnTrack ? '#00FF88' : '#FFB800' }}
              >
                ${neon.projectedRate.toFixed(2)}/h
              </motion.p>
              <p className="text-xs font-medium mt-0.5" style={{ color: isOnTrack ? '#00FF88' : '#FFB800' }}>
                {isOnTrack ? 'EN META 🎯' : 'FUERA DE META ⚠️'}
              </p>
            </div>
          </div>
          
          <div className="text-right">
            <p className="text-xs text-pastel-muted mb-1">Tasa actual</p>
            <p className="text-xl font-black tabular-nums text-pastel-text">
              ${neon.currentRate.toFixed(2)}/h
            </p>
            <p className="text-[10px] text-pastel-muted mt-1">
              {compensation.tier === 'projected' 
                ? 'Mantén la racha para $2.50/h'
                : compensation.tier === 'base'
                ? 'Recupera para proyectar $2.50/h'
                : 'Meta alcanzada ✓'}
            </p>
          </div>
        </motion.div>
      </AnimatePresence>

      <motion.div
        initial={{ height: 0, opacity: 0 }}
        animate={{ height: 'auto', opacity: 1 }}
        className="mt-4 pt-4 border-t border-white/10 flex items-center justify-between text-xs"
      >
        <div className="flex items-center gap-1.5" style={{ color: isOnTrack ? '#00FF88' : '#FFB800' }}>
          <Flame size={12} />
          <span className="font-bold">
            {racha.verdesProyectados}/4 semanas verdes proyectadas
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-pastel-muted">
          <Clock size={12} />
          <span>{racha.semanasRestantesMes} semanas restantes</span>
        </div>
      </motion.div>
    </motion.div>
  );
}

function TrajectoryRing({ progress, onTrack, verdesProyectados }: { progress: number; onTrack: boolean; verdesProyectados: number }) {
  const circumference = 2 * Math.PI * 60;
  const offset = circumference * (1 - progress / 100);
  
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.9 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.6, delay: 0.2 }}
      className="relative w-36 h-36 flex items-center justify-center"
    >
      <svg className="w-full h-full -rotate-90">
        <circle
          cx="72"
          cy="72"
          r="60"
          fill="none"
          stroke="#1a1a1a"
          strokeWidth="6"
          opacity="0.3"
        />
        <motion.circle
          cx="72"
          cy="72"
          r="60"
          fill="none"
          stroke={onTrack ? '#00FF88' : '#FFB800'}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 1.5, ease: 'easeOut', delay: 0.3 }}
          filter="url(#progressGlow)"
        />
      </svg>
      
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <motion.span
          initial={{ scale: 0.5 }}
          animate={{ scale: 1 }}
          transition={{ duration: 0.5, delay: 0.5, type: 'spring', stiffness: 200 }}
          className="text-2xl font-black tabular-nums"
          style={{ color: onTrack ? '#00FF88' : '#FFB800' }}
        >
          {Math.round(progress)}%
        </motion.span>
        <span className="text-[10px] font-medium text-pastel-muted uppercase tracking-wider">
          A 100h
        </span>
      </div>
      
      <div className="absolute -bottom-3 left-1/2 -translate-x-1/2 flex items-center gap-1 px-2 py-1 rounded-full text-[10px] font-bold"
        style={{ 
          background: onTrack ? 'rgba(0,255,136,0.2)' : 'rgba(255,184,0,0.2)',
          color: onTrack ? '#00FF88' : '#FFB800'
        }}
      >
        <span>{verdesProyectados}/4</span>
        <span className="text-white/80">verdes</span>
      </div>
      
      <defs>
        <filter id="progressGlow">
          <feGaussianBlur stdDeviation="3" result="blur" />
          <feMerge>
            <feMergeNode in="blur" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
    </motion.div>
  );
}

function CatchUpPlan({ plan }: { plan: string[] }) {
  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      className="mt-4 p-4 bg-pastel-rose/10 border border-pastel-rose/30 rounded-xl"
    >
      <div className="flex items-center gap-2 text-pastel-rose mb-2">
        <AlertTriangle size={16} />
        <span className="font-bold text-sm">Plan de recuperación</span>
      </div>
      <ul className="space-y-1 text-sm text-pastel-text">
        {plan.map((item, i) => (
          <motion.li
            key={i}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.2, delay: 0.1 + i * 0.05 }}
            className="flex items-center gap-2"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-pastel-rose" />
            {item}
          </motion.li>
        ))}
      </ul>
    </motion.div>
  );
}

export default function AgentProgressHero({ 
  totalHours, 
  racha, 
  neon, 
  compensation, 
  previousHours = 0,
  previousRacha = 0,
  className = '' 
}: AgentProgressHeroProps) {
  const [animated, setAnimated] = useState(false);
  const [showConfetti, setShowConfetti] = useState<ConfettiType[]>([]);
  const prevHoursRef = useRef(previousHours);
  const prevRachaRef = useRef(previousRacha);

  useEffect(() => {
    setAnimated(true);
    
    const triggered = checkAndTriggerMilestones(totalHours, prevHoursRef.current);
    if (triggered.length > 0) {
      setShowConfetti(triggered);
      setTimeout(() => setShowConfetti([]), 3000);
    }
    
    if (racha.rachaActual > prevRachaRef.current && racha.rachaActual > 0) {
      setShowConfetti(prev => [...prev, 'streak-week']);
      setTimeout(() => setShowConfetti([]), 3000);
    }
    
    if (totalHours >= 100 && prevHoursRef.current < 100) {
      setShowConfetti(prev => [...prev, 'supernova']);
      setTimeout(() => setShowConfetti([]), 5000);
    }
    
    prevHoursRef.current = totalHours;
    prevRachaRef.current = racha.rachaActual;
  }, [totalHours, racha.rachaActual]);

  const milestoneProgress = getMilestoneProgress(totalHours);
  const robotState: RobotState = totalHours >= 100 ? 'supernova' : neon.onTrack ? 'firing' : 'charging';

  return (
    <div className={`space-y-6 ${className}`}>
      <AnimatePresence>
        {showConfetti.map((type, i) => (
          <motion.div
            key={`${type}-${i}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 pointer-events-none z-50"
            onAnimationComplete={() => setShowConfetti(prev => prev.filter((_, idx) => idx !== i))}
          />
        ))}
      </AnimatePresence>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5 }}
        className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6"
      >
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-3 mb-4">
            <div className={`p-2 rounded-xl ${neon.level === 'supernova' ? 'bg-gradient-to-br from-pastel-amber/20 to-pastel-orange/20' : neon.level === 'firing' ? 'bg-pastel-green/20' : 'bg-pastel-amber/20'}`}>
              {neon.level === 'supernova' && <Award size={24} className="text-pastel-amber" />}
              {neon.level === 'firing' && <TrendingUp size={24} className="text-pastel-green" />}
              {neon.level === 'charging' && <Zap size={24} className="text-pastel-amber" />}
            </div>
            <div>
              <h1 className="text-xl font-black text-pastel-text">Progreso Mensual</h1>
              <p className="text-sm text-pastel-muted">
                {totalHours}/100h • {racha.verdes}/4 verdes • Semana {racha.semanaActual}
              </p>
            </div>
          </div>

          <ProjectedRateBadge neon={neon} compensation={compensation} racha={racha} />

          {compensation.showCatchUp && (
            <CatchUpPlan plan={compensation.catchUpPlan} />
          )}

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.3 }}
            className="mt-4"
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-sm font-bold text-pastel-text flex items-center gap-2">
                <BarChart2 size={14} className="text-pastel-blue" />
                Progreso semanal
              </h3>
              <span className="text-xs text-pastel-muted">
                Meta: {racha.metaSemanal}h/semana
              </span>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              {racha.semanas.map((s) => (
                <WeekProgressBar
                  key={s.semana}
                  semana={s.semana}
                  horas={s.horas}
                  meta={s.meta}
                  cumplida={s.cumple}
                  evaluable={s.evaluable}
                  actual={s.semana === racha.semanaActual}
                  proyectada={s.semana === racha.semanaActual && racha.cumpliraSemanaActual && !s.cumple}
                />
              ))}
            </div>
          </motion.div>
        </div>

        <motion.div
          initial={{ opacity: 0, x: 20 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="flex flex-col items-center gap-4 lg:w-72 shrink-0"
        >
          <RobotAvatar
            state={robotState}
            progressTo100={milestoneProgress.progress}
            progressToNextVerde={racha.metaSemanal > 0 ? Math.min(100, (racha.horasSemanaActual / racha.metaSemanal) * 100) : 0}
            onTrack={neon.onTrack}
            rachaActual={racha.rachaActual}
            verdeEstaSemana={racha.cumpliraSemanaActual}
            totalHours={totalHours}
            previousHours={previousHours}
            previousRacha={previousRacha}
            size={220}
          />

          <TrajectoryRing 
            progress={milestoneProgress.progress} 
            onTrack={neon.onTrack}
            verdesProyectados={racha.verdesProyectados}
          />

          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3, delay: 0.4 }}
            className="w-full flex items-center gap-1"
          >
            {MILESTONES.map((m) => (
              <MilestoneBadge
                key={m}
                milestone={m}
                reached={totalHours >= m}
                current={m === milestoneProgress.nextMilestone && totalHours < 100}
                animated={animated}
              />
            ))}
            {totalHours >= 100 && (
              <motion.div
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.3, delay: 0.5 }}
                className="flex-1 flex items-center justify-center gap-1 px-3 py-2 bg-gradient-to-r from-pastel-amber to-pastel-orange rounded-xl text-white"
              >
                <Award size={14} />
                <span className="text-xs font-bold">META</span>
              </motion.div>
            )}
          </motion.div>
        </motion.div>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, delay: 0.6 }}
        className="bg-white/60 border border-pastel-blue/30 rounded-2xl p-4"
      >
        <div className="flex items-center justify-between mb-3">
          <h3 className="font-bold text-pastel-text flex items-center gap-2">
            <Award size={18} className="text-pastel-amber" />
            Desglose de compensación
          </h3>
          <span className={`text-sm font-black px-2 py-1 rounded-full ${
            compensation.tier === 'extra' ? 'bg-pastel-amber/20 text-pastel-amber' :
            compensation.tier === 'projected' ? 'bg-pastel-green/20 text-pastel-green' :
            'bg-pastel-blue/20 text-pastel-blue'
          }`}>
            {compensation.tier.toUpperCase()}
          </span>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <div className="text-center p-3 bg-pastel-bg rounded-xl">
            <p className="text-2xl font-black text-pastel-text">${compensation.totalPay.toFixed(2)}</p>
            <p className="text-xs text-pastel-muted mt-1">Total estimado</p>
          </div>
          <div className="text-center p-3 bg-pastel-bg rounded-xl">
            <p className="text-2xl font-black text-pastel-green">${compensation.basePay.toFixed(2)}</p>
            <p className="text-xs text-pastel-muted mt-1">Base</p>
          </div>
          <div className="text-center p-3 bg-pastel-bg rounded-xl">
            <p className="text-2xl font-black text-pastel-amber">${compensation.bonusPay.toFixed(2)}</p>
            <p className="text-xs text-pastel-muted mt-1">Bono extra</p>
          </div>
          <div className="text-center p-3 bg-pastel-bg rounded-xl">
            <p className="text-2xl font-black" style={{ color: neon.glowColor }}>
              ${compensation.projectedHourlyRate.toFixed(2)}
            </p>
            <p className="text-xs text-pastel-muted mt-1">Tasa proyectada/h</p>
          </div>
        </div>

        <motion.p
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.3, delay: 0.7 }}
          className="mt-4 text-sm text-pastel-muted text-center italic"
        >
          {compensation.subMessage}
        </motion.p>
      </motion.div>
    </div>
  );
}