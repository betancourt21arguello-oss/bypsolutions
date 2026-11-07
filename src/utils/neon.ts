import { calcPago, getProjectedRate } from './tarifas';
import { RachaDiaria } from './rachaDaily';

export type NeonLevel = 'dim' | 'charging' | 'firing' | 'supernova';

export interface NeonInfo {
  level: NeonLevel;
  projectedRate: number;
  currentRate: number;
  progressTo100: number;
  progressToNextVerde: number;
  nextUnlock: string;
  message: string;
  glowColor: string;
  pulseSpeed: number;
}

export function getNeonLevel(
  totalHours: number,
  racha: RachaDiaria
): NeonInfo {
  const pago = calcPago(totalHours, racha.enRacha);
  const progressTo100 = Math.min(100, (totalHours / 100) * 100);
  const progressToNextVerde = racha.metaSemanal > 0 
    ? Math.min(100, (racha.horasSemanaActual / racha.metaSemanal) * 100)
    : 0;

  if (totalHours >= 100) {
    return {
      level: 'supernova',
      projectedRate: 2.50,
      currentRate: 2.50,
      progressTo100: 100,
      progressToNextVerde,
      nextUnlock: `+$${pago.extraRate.toFixed(2)}/h extra por cada hora >100h`,
      message: '🏆 META ALCANZADA - Supernova activada',
      glowColor: '#FFD700',
      pulseSpeed: 0.5,
    };
  }

  const projectedRate = getProjectedRate(racha.onTrack);
  const currentRate = totalHours >= 100 ? 2.50 : 2.00;

  if (racha.onTrack) {
    return {
      level: 'firing',
      projectedRate,
      currentRate,
      progressTo100,
      progressToNextVerde,
      nextUnlock: racha.verdesProyectados >= 4 
        ? 'Meta 100h desbloquea $2.50/h + $3.33/h extra'
        : `${4 - racha.verdesProyectados} semana${4 - racha.verdesProyectados > 1 ? 's' : ''} más para asegurar proyección`,
      message: `🎯 PROYECTADO: $${projectedRate.toFixed(2)}/h (EN META)`,
      glowColor: '#00FF88',
      pulseSpeed: 1.5,
    };
  }

  return {
    level: 'charging',
    projectedRate,
    currentRate,
    progressTo100,
    progressToNextVerde,
    nextUnlock: `Necesitas ${25 - racha.horasSemanaActual}h esta semana + ${25 * (4 - racha.verdes)}h en semanas restantes`,
    message: `⚠️ PROYECTADO: $${projectedRate.toFixed(2)}/h (FUERA META)`,
    glowColor: '#FFB800',
    pulseSpeed: 2.0,
  };
}

export function getPago(totalHours: number, enRacha: boolean) {
  return calcPago(totalHours, enRacha);
}

export function getNextUnlock(totalHours: number, racha: RachaDiaria): string {
  if (totalHours >= 100) {
    const pago = calcPago(totalHours, racha.enRacha);
    return `Ganas $${pago.extraRate.toFixed(2)}/h por cada hora extra`;
  }

  if (racha.onTrack) {
    const horasFaltantes = 100 - totalHours;
    return `${horasFaltantes}h para Meta 100h → $2.50/h base + $3.33/h extra`;
  }

  const horasSemanaFaltantes = Math.max(0, 25 - racha.horasSemanaActual);
  const semanasFaltantes = 4 - racha.verdesProyectados;
  return `Recupera: ${horasSemanaFaltantes}h esta sem + ${semanasFaltantes * 25}h en semanas restantes`;
}

export function getMilestoneProgress(totalHours: number): { milestone: number; progress: number; nextMilestone: number } {
  const milestones = [25, 50, 75, 100, 110, 120, 130, 140, 150];
  const currentMilestone = milestones.find(m => totalHours < m) ?? milestones[milestones.length - 1];
  const prevMilestone = milestones.find(m => m < currentMilestone) ?? 0;
  const progress = ((totalHours - prevMilestone) / (currentMilestone - prevMilestone)) * 100;
  
  return {
    milestone: prevMilestone,
    progress: Math.min(100, Math.max(0, progress)),
    nextMilestone: currentMilestone,
  };
}