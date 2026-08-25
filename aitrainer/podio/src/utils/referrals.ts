import { EquipoMember, Recruit, ReferralStat } from "../types";

export function computeReferralStats(
  recruits: Recruit[],
  members: EquipoMember[]
): ReferralStat[] {
  // Mapa de nombre de miembro -> horas aprobadas reales en equipo_empowerlink
  const memberHoursMap = new Map<string, number>();
  members.forEach((m) => {
    const h = parseFloat(m.horas_aprobadas || "0") || 0;
    memberHoursMap.set(m.nombre.trim().toLowerCase(), h);
  });

  const idToRecruit = new Map<string, Recruit>();
  recruits.forEach((r) => idToRecruit.set(r.id, r));

  const statsMap = new Map<
    string,
    { total: number; qualified: number; referidos: Recruit[] }
  >();

  recruits.forEach((recruit) => {
    if (!recruit.refer_id) return;
    const referrerId = recruit.refer_id;
    const referrer = idToRecruit.get(referrerId);
    if (!referrer) return;

    // Buscar si el recruit tiene horas en equipo_empowerlink
    const recruitHours =
      memberHoursMap.get(recruit.full_name.trim().toLowerCase()) || 0;

    recruit.horas_aprobadas_mock = recruitHours;

    if (!statsMap.has(referrerId)) {
      statsMap.set(referrerId, { total: 0, qualified: 0, referidos: [] });
    }
    const entry = statsMap.get(referrerId)!;
    entry.total += 1;
    entry.referidos.push(recruit);
    if (recruitHours >= 100) {
      entry.qualified += 1;
    }
  });

  const result: ReferralStat[] = Array.from(statsMap.entries()).map(
    ([referrerId, data]) => {
      const referrer = idToRecruit.get(referrerId);
      const referrerName = referrer?.full_name || "Desconocido";
      return {
        referrerId,
        referrerName,
        referrerFullName: referrerName,
        totalReferidos: data.total,
        referidosCalificados: data.qualified,
        bonusTotal: data.qualified * 20,
        referidos: data.referidos,
        bonusPotential: data.total * 20,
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
