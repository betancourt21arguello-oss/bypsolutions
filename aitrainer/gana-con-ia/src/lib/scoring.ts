export type Situation = "idle" | "saturated" | "unsure";

export const RATE_USD = 3;
export const MIN_MONTHLY_HOURS = 100;
export const QUALIFY_THRESHOLD = 90;

export type LeadAnswers = {
  situation: Situation;
  sector: string;
  activities: string[];
  workers: number;
  hoursPerWorker: number;
  voluntaryCommitment: boolean;
  guaranteesAuthenticity: boolean;
};

export type FailReason = "voluntary" | "auth" | "volume" | "activities" | null;

export type Criteria = {
  activities: boolean;
  volume: boolean;
  voluntary: boolean;
  authenticity: boolean;
};

export type ScoreResult = {
  fitScore: number;
  qualified: boolean;
  status: "qualified" | "waitlist";
  failReason: FailReason;
  totalHours: number;
  estimatedMonthlyUsd: number;
  hasVolume: boolean;
  criteria: Criteria;
};

export function computeVolume(workers: number, hoursPerWorker: number) {
  const safeWorkers = Math.max(0, Math.floor(workers));
  const safeHours = Math.max(0, Math.floor(hoursPerWorker));
  const totalHours = safeWorkers * safeHours;
  return {
    totalHours,
    estimatedMonthlyUsd: totalHours * RATE_USD,
    hasVolume: totalHours >= MIN_MONTHLY_HOURS,
  };
}

/**
 * Transparent scoring. Every point maps to a real program requirement:
 *  - Actividades compatibles con proyectos activos  (hasta 20)
 *  - Volumen mensual >= 100 h                        (30)
 *  - Compromiso de participación voluntaria           (25)
 *  - Autenticidad + protocolo de privacidad           (25)
 * A company qualifies only when all four criteria pass (>= 90).
 */
export function scoreLead(answers: LeadAnswers): ScoreResult {
  const volume = computeVolume(answers.workers, answers.hoursPerWorker);
  const count = answers.activities.length;

  let fit = 0;
  if (count >= 3) fit += 20;
  else if (count === 2) fit += 18;
  else if (count === 1) fit += 15;

  if (volume.hasVolume) fit += 30;
  else if (volume.totalHours >= 60) fit += 12;

  if (answers.voluntaryCommitment) fit += 25;
  if (answers.guaranteesAuthenticity) fit += 25;

  const criteria: Criteria = {
    activities: count >= 1,
    volume: volume.hasVolume,
    voluntary: answers.voluntaryCommitment,
    authenticity: answers.guaranteesAuthenticity,
  };

  const fitScore = Math.min(100, fit);

  let failReason: FailReason = null;
  if (!criteria.voluntary) failReason = "voluntary";
  else if (!criteria.authenticity) failReason = "auth";
  else if (!criteria.volume) failReason = "volume";
  else if (!criteria.activities) failReason = "activities";

  const qualified =
    criteria.activities &&
    criteria.volume &&
    criteria.voluntary &&
    criteria.authenticity &&
    fitScore >= QUALIFY_THRESHOLD;

  return {
    fitScore,
    qualified,
    status: qualified ? "qualified" : "waitlist",
    failReason: qualified ? null : failReason,
    totalHours: volume.totalHours,
    estimatedMonthlyUsd: volume.estimatedMonthlyUsd,
    hasVolume: volume.hasVolume,
    criteria,
  };
}

export function formatNumber(value: number) {
  return Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}
