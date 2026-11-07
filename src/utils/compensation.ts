import { calcPago, PagoResult } from './tarifas';
import { NeonInfo } from './neon';
import { RachaDiaria } from './rachaDaily';

export interface CompensationInfo {
  tier: 'base' | 'projected' | 'meta' | 'extra';
  hourlyRate: number;
  projectedHourlyRate: number;
  monthlyEstimate: number;
  basePay: number;
  bonusPay: number;
  extraPay: number;
  totalPay: number;
  message: string;
  subMessage: string;
  ctaText: string;
  ctaVariant: 'primary' | 'secondary' | 'warning' | 'success';
  showCatchUp: boolean;
  catchUpPlan: string[];
}

export function getCompensationInfo(
  totalHours: number,
  neon: NeonInfo,
  racha: RachaDiaria
): CompensationInfo {
  const pago = calcPago(totalHours, racha.enRacha);
  
  if (totalHours >= 100) {
    const extraHours = totalHours - 100;
    return {
      tier: 'extra',
      hourlyRate: 2.50,
      projectedHourlyRate: 2.50,
      monthlyEstimate: pago.total,
      basePay: 250,
      bonusPay: extraHours * 3.3344,
      extraPay: extraHours * 3.3344,
      totalPay: pago.total,
      message: `🏆 META ALCANZADA - $${pago.total.toFixed(2)} este mes`,
      subMessage: `$250 base + $${(extraHours * 3.3344).toFixed(2)} extra (${extraHours}h × $3.33/h)`,
      ctaText: 'Ver desglose completo',
      ctaVariant: 'success',
      showCatchUp: false,
      catchUpPlan: [],
    };
  }

  if (neon.level === 'firing') {
    const projectedTotal = 100 * 2.50;
    return {
      tier: 'projected',
      hourlyRate: 2.50,
      projectedHourlyRate: 2.50,
      monthlyEstimate: projectedTotal,
      basePay: totalHours * 2.50,
      bonusPay: 0,
      extraPay: 0,
      totalPay: totalHours * 2.50,
      message: `🎯 EN META - Proyectado: $${projectedTotal.toFixed(2)}/mes a $2.50/h`,
      subMessage: `Llevas ${totalHours}h. Mantén la racha y alcanza 100h para $2.50/h + $3.33/h extra`,
      ctaText: 'Ver plan semanal',
      ctaVariant: 'primary',
      showCatchUp: false,
      catchUpPlan: [],
    };
  }

  const catchUpPlan = getCatchUpPlan(racha);
  const projectedAt2 = 100 * 2.50;
  
  return {
    tier: 'base',
    hourlyRate: 2.50,
    projectedHourlyRate: 2.50,
    monthlyEstimate: projectedAt2,
    basePay: totalHours * 2.50,
    bonusPay: 0,
    extraPay: 0,
    totalPay: totalHours * 2.50,
    message: `⚠️ FUERA DE META - Actual: $${(totalHours * 2.50).toFixed(2)} a $2.50/h`,
    subMessage: catchUpPlan[0] || 'Necesitas recuperar el ritmo para proyectar $2.50/h',
    ctaText: 'Ver plan de recuperación',
    ctaVariant: 'warning',
    showCatchUp: true,
    catchUpPlan,
  };
}

function getCatchUpPlan(racha: RachaDiaria): string[] {
  const plan: string[] = [];
  const horasFaltantesSemana = Math.max(0, 25 - racha.horasSemanaActual);
  
  if (horasFaltantesSemana > 0) {
    plan.push(`Esta semana: ${horasFaltantesSemana}h para verde (${racha.horasSemanaActual}/25h)`);
  }
  
  const verdesFaltantes = 4 - racha.verdes;
  if (verdesFaltantes > 0) {
    plan.push(`${verdesFaltantes} semana${verdesFaltantes > 1 ? 's' : ''} de 25h para 4 verdes`);
  }
  
  const horasPara100 = 100 - (racha.verdes * 25 + racha.horasSemanaActual);
  if (horasPara100 > 0) {
    plan.push(`Total para 100h: ${horasPara100}h restantes`);
  }
  
  return plan;
}

export function getMotivationalCopy(tier: CompensationInfo['tier'], racha: RachaDiaria): string {
  switch (tier) {
    case 'extra':
      return '🔥 Estás en la élite. Cada hora extra vale $3.33. ¡Sigue así!';
    case 'meta':
      return '🎯 Meta alcanzada. Ahora cada hora suma $3.33 extra. ¿A por 110h?';
    case 'projected':
      return racha.enRacha 
        ? `🔥 Racha de ${racha.rachaActual} semanas. ¡Vas por la 100h!`
        : '📈 En buena trayectoria. Mantén el ritmo semanal.';
    case 'base':
    default:
      return racha.verdes > 0
        ? `Tienes ${racha.verdes} semana${racha.verdes > 1 ? 's' : ''} verde${racha.verdes > 1 ? 's' : ''}. ¡Puedes recuperar!`
        : '💪 Empieza esta semana con 25h y activa tu racha.';
  }
}

export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);
}