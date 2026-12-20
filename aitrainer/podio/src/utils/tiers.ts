import { EquipoMember, MemberTier } from "../types";
import { normalizarNombre } from "./racha";
import { getMetaT2Horas, getT2Cortes } from "./tarifas";
import { esTier2Forzado, getEmailsAdicionales } from "./rosterAliases.js";

export { esTier2Forzado, getEmailsAdicionales };

/**
 * Metadatos de cada tier.
 *
 * Tier 0 no tiene meta (tarifa plana). Tier 1 conserva la meta de 100 h y el
 * tramo extra. Tier 2 tiene cuatro niveles de tarifa plana (1-50 / 51-80 /
 * 81-100 / 101+) y su "meta" es 101 h, porque a partir de ahi ya cobra la
 * tarifa maxima.
 */
export function getTierMeta(tier: MemberTier = 1, periodo?: string | null) {
  if (tier === 2) {
    return {
      metaHoras: getMetaT2Horas(periodo),
      label: "Tier 2",
      thresholds: getT2Cortes(periodo),
    };
  }
  if (tier === 0) {
    return { metaHoras: 100, label: "Tier 0", thresholds: [] as number[] };
  }
  return { metaHoras: 100, label: "Tier 1", thresholds: [100] };
}

/**
 * Une Tier 1 y Tier 2 en una sola ficha por persona.
 *
 * Reglas:
 *   - Se conserva la fila Tier 1 (historial, racha, ajustes) y se le marca
 *     `tier = 2`.
 *   - Las horas de PODIO pasan a `tier2_horas_aprobadas`; las de Tier 1 se
 *     quedan intactas porque la racha se calcula con ellas.
 *   - El match es por email exacto (normalizado a minusculas) y, si no hay,
 *     por nombre normalizado.
 *   - Las filas Tier 1 fusionadas se quitan para no mostrar dos veces a la
 *     misma persona.
 */
export function mergeTierMembers(members: EquipoMember[]): EquipoMember[] {
  const tierDe = (m: EquipoMember): MemberTier =>
    m.tier === 2 ? 2 : m.tier === 0 ? 0 : 1;
  const tier1 = members.filter((m) => tierDe(m) === 1);
  const tier2 = members.filter((m) => tierDe(m) === 2);
  const tier0 = members.filter((m) => tierDe(m) === 0);

  const porEmail = new Map<string, EquipoMember>();
  const porNombre = new Map<string, EquipoMember>();
  for (const m of tier1) {
    const email = String(m.email || "").trim().toLowerCase();
    if (email) porEmail.set(email, m);
    porNombre.set(normalizarNombre(m.nombre), m);
  }

  const salida: EquipoMember[] = [...tier1, ...tier0];
  const fusionadas = new Set<EquipoMember>();

  for (const t2 of tier2) {
    const email = String(t2.email || "").trim().toLowerCase();
    const par = parTier2(t2.nombre);
    const match =
      (email ? porEmail.get(email) : undefined) ??
      porNombre.get(normalizarNombre(t2.nombre)) ??
      (par
        ? tier1.find((m) => parTier2(m.nombre) === par)
        : undefined);

    if (!match) {
      salida.push(t2);
      continue;
    }

    const indice = salida.indexOf(match);
    const fusionada: EquipoMember = {
      ...match,
      tier: 2,
      email: t2.email ?? match.email ?? null,
      headmount_propio: Boolean(t2.headmount_propio),
      miembro_key: t2.miembro_key ?? match.miembro_key,
      tier2_horas_aprobadas: t2.horas_aprobadas ?? t2.tier2_horas_aprobadas ?? null,
      tier2_no_aprobadas: t2.no_aprobadas ?? t2.tier2_no_aprobadas ?? null,
    };

    if (indice >= 0) salida[indice] = fusionada;
    else salida.push(fusionada);
    fusionadas.add(match);
  }

  return salida
    .filter((m) => !fusionadas.has(m))
    .map((m) =>
      esTier2Forzado(m.nombre) && tierDe(m) === 1
        ? { ...m, tier: 2 as MemberTier }
        : m
    );
}

export { normalizarEmailAlias } from "./fuentesHoras";





/**
 * Pareja de tokens que identifica a la misma persona entre el nombre completo
 * de EmpowerLink y el nombre corto del roster Tier 2. Se usa solo para evitar
 * la ficha duplicada cuando el match por email/nombre exacto no alcanza.
 */
function parTier2(nombre: string): string | null {
  const n = normalizarNombre(nombre);
  const pares: [string, string][] = [
    ["dennych", "pino"],
    ["liliana", "castro"],
    ["fihama", "villarroel"],
    ["luis", "diaz"],
    ["maria", "villegas"],
  ];
  for (const [a, b] of pares) {
    if (n.includes(a) && n.includes(b)) return `${a}:${b}`;
  }
  return null;
}
