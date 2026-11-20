import { EquipoMember, Recruit, ReferralStat } from "../types";
import { getHorasMes } from "./horas";
import { normalizarNombre } from "./racha";

/** Umbral mensual para que un referido genere comisión. */
export const UMBRAL_REFERIDO_HORAS = 51;

/** Comisión por hora de cada referido calificado. */
export const TARIFA_REFERIDO_POR_HORA = 0.2;

/** Redondea a centavos: el dinero se muestra y se compara en 2 decimales. */
export function redondear(monto: number): number {
  return Math.round((monto + Number.EPSILON) * 100) / 100;
}

export function computeReferralStats(
  recruits: Recruit[],
  members: EquipoMember[]
): ReferralStat[] {
  // Mapa de nombre de miembro -> objeto EquipoMember (para usar getHorasMes,
  // que resuelve horas del MES CORRIENTE, igual que el pago del agente).
  const memberMap = new Map<string, EquipoMember>();
  members.forEach((m) => {
    memberMap.set(normalizarNombre(m.nombre), m);
  });

  const idToRecruit = new Map<string, Recruit>();
  recruits.forEach((r) => idToRecruit.set(r.id, r));

  const statsMap = new Map<
    string,
    { total: number; qualified: number; horasCalificadas: number; referidos: Recruit[] }
  >();

  recruits.forEach((recruit) => {
    if (!recruit.refer_id) return;
    const referrerId = recruit.refer_id;
    const referrer = idToRecruit.get(referrerId);
    if (!referrer) return;

    // Horas del mes corriente del miembro vinculado al referido (por nombre).
    // Los reclutas pueden traer el nombre abreviado (ej. "ANASTASIA S") mientras
    // el roster usa el nombre completo ("Anastasia De La Rosa"), por lo que se
    // prueban varias estrategias de cruce antes de rendirse.
    const recruitNameNorm = normalizarNombre(recruit.full_name);
    let miembroVinculado =
      memberMap.get(recruitNameNorm) ??
      memberMap.get(normalizarNombre(recruit.linked_equipo_nombre ?? "")) ??
      null;

    // Fallback: match por primer nombre cuando el nombre completo no coincide
    // (recluta abreviado vs roster completo).
    if (!miembroVinculado) {
      const recruitFirstName = recruitNameNorm.split(" ")[0];
      if (recruitFirstName) {
        for (const [key, m] of memberMap) {
          if (key.startsWith(recruitFirstName + " ")) {
            miembroVinculado = m;
            break;
          }
        }
      }
    }
    const horasMes = getHorasMes(miembroVinculado);
    const califica = horasMes >= UMBRAL_REFERIDO_HORAS;

    recruit.horas_aprobadas_mock = horasMes;

    if (!statsMap.has(referrerId)) {
      statsMap.set(referrerId, {
        total: 0,
        qualified: 0,
        horasCalificadas: 0,
        referidos: [],
      });
    }
    const entry = statsMap.get(referrerId)!;
    entry.total += 1;
    entry.referidos.push(recruit);
    if (califica) {
      entry.qualified += 1;
      entry.horasCalificadas += horasMes;
    }
  });

  const result: ReferralStat[] = Array.from(statsMap.entries()).map(
    ([referrerId, data]) => {
      const referrer = idToRecruit.get(referrerId);
      const referrerName = referrer?.full_name || "Desconocido";
      // El bonus se redondea a centavos: sin esto el flotante (horas * 0.20)
      // llegaba a la tabla como 20.400000000000002.
      const bonusTotal = redondear(data.horasCalificadas * TARIFA_REFERIDO_POR_HORA);
      return {
        referrerId,
        referrerName,
        referrerFullName: referrerName,
        totalReferidos: data.total,
        referidosCalificados: data.qualified,
        bonusTotal,
        horasCalificadas: data.horasCalificadas,
        tarifaPorHora: TARIFA_REFERIDO_POR_HORA,
        umbralHoras: UMBRAL_REFERIDO_HORAS,
        referidos: data.referidos,
        bonusPotential: redondear(data.total * TARIFA_REFERIDO_POR_HORA * UMBRAL_REFERIDO_HORAS), // potencial si todos califican con el umbral
      };
    }
  );

  result.sort((a, b) => {
    if (b.totalReferidos !== a.totalReferidos)
      return b.totalReferidos - a.totalReferidos;
    return b.referidosCalificados - a.referidosCalificados;
  });

  return result;
}
