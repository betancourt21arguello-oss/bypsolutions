/**
 * DATOS DE COHORTE — LOGÍSTICA VERIFICABLE
 *
 * ⚠ ADVERTENCIA: estos valores deben reflejar tu logística real.
 * Si no puedes sostener estos números, baja estos contadores.
 * La escasez inventada es la firma del fraude.
 *
 * Principio aplicado: la escasez debe ser logística y verificable
 * (unidades de headmount por lote, fecha de corte real), nunca inventada.
 */

export const COHORT = {
  /** Referencia interna del expediente de vacante */
  ref: "POV-VE-01",
  /** Ciclo actual en curso */
  currentCycle: "AGOSTO DE 2026",
  /** Total de headmounts en este lote */
  totalHeadmounts: 40,
  /** Headmounts ya asignados a operadores » */
  assignedHeadmounts: 27,
  /** Fecha límite de cierre del ciclo (fin de mes real) » */
  cycleClosureDate: new Date("2026-08-31T23:59:59-04:00"),
  /** Plazo máximo de respuesta del reclutador (días hábiles) » */
  recruiterSlaDays: 3,
} as const;

/** Headmounts sin asignar todavía (13) */
export const getUnassignedHeadmounts = (): number =>
  COHORT.totalHeadmounts - COHORT.assignedHeadmounts;

/** Días restantes hasta el cierre del ciclo (calculado en tiempo real) */
export const getDaysRemaining = (now: Date = new Date()): number => {
  const diff = COHORT.cycleClosureDate.getTime() - now.getTime();
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
};

/**
 * Snapshot del cohorte para renderizado.
 * Incluye el porcentaje de ocupación para la barra de progreso.
 */
export const getCohort = (now: Date = new Date()) => {
  const total = COHORT.totalHeadmounts;
  const assigned = COHORT.assignedHeadmounts;
  const unassigned = total - assigned;
  const pct = Math.round((assigned / total) * 100);
  return {
    cycle: COHORT.currentCycle,
    ref: COHORT.ref,
    total,
    assigned,
    unassigned,
    pct,
    daysRemaining: getDaysRemaining(now),
    closureDate: COHORT.cycleClosureDate,
    slaDays: COHORT.recruiterSlaDays,
  };
};
