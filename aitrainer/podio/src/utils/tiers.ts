import { EquipoMember, MemberTier } from "../types";
import { normalizarNombre } from "./racha";
import { getMetaT2Horas, getT2Cortes } from "./tarifas";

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
    .map((m) => (esTier2Forzado(m.nombre) ? { ...m, tier: 2 as MemberTier } : m));
}

/**
 * Personas que ya son Tier 2 en BD pero cuya fila puede no llegar marcada como
 * tier 2 desde RPC (o cuyo match por email/nombre falla). Se fuerza el badge y
 * la lógica de tarifa Tier 2 por nombre normalizado.
 */
/**
 * Normaliza un email para cruzarlo con el roster de FieldMotion:
 * Gmail/Googlemail ignoran el sufijo +alias (villegas140577+torin@gmail.com
 * equivale a villegas140577@gmail.com). El resto se deja tal cual en minusculas.
 */
export function normalizarEmailAlias(email: string | null | undefined): string {
  const raw = String(email || "").trim().toLowerCase();
  const at = raw.lastIndexOf("@");
  if (at <= 0) return raw;
  const local = raw.slice(0, at);
  const domain = raw.slice(at + 1);
  if (domain === "gmail.com" || domain === "googlemail.com") {
    return `${local.split("+")[0]}@gmail.com`;
  }
  return raw;
}

export function esTier2Forzado(nombre: string): boolean {
  const n = normalizarNombre(nombre);
  return (
    n.includes("florimelda") ||
    (n.includes("luis") && n.includes("diaz")) ||
    n.includes("fihama") ||
    (n.includes("maria") && n.includes("villegas")) ||
    (n.includes("dennych") && n.includes("pino")) ||
    (n.includes("liliana") && n.includes("castro")) ||
    // Oscar David Flores Henriquez: Tier 2 en TTAI (oscarconfut@hotmail.com),
    // sus horas aprobadas de la API no se reflejaban porque se le trataba como
    // Tier 1 y solo se sumaban las de equipo_empowerlink (8.5h en vez de 11.21h).
    (n.includes("oscar") && n.includes("flores") && n.includes("henriquez")) ||
    (n.includes("yoscary") && n.includes("mata")) ||
    (n.includes("tayron") && n.includes("alvarez") && n.includes("mata")) ||
    // Maite Lorena Chacon Macias: Tier 2 en BD (tiene email en equipo_tier2),
    // el match por nombre falla porque tier 1 = "Maite Lorena Chacon Macias"
    // y tier 2 = "Maite chacon". Forzar tier 2 para que prevalezca la paga Tier 2.
    (n.includes("maite") && n.includes("chacon") && (n.includes("lorena") || n.includes("macias"))) ||
    // Wendy Samantha Lovera Hernandez: Tier 2 asignado en BD.
    (n.includes("wendy") && n.includes("lovera") && n.includes("hernandez")) ||
    // Miranda Maria Camacho Ochoa: Tier 2 asignado en BD.
    (n.includes("miranda") && n.includes("camacho") && n.includes("ochoa")) ||
     // Yannelys Yamali Montilla: Tier 2 asignado en BD. Unificada bajo
     // montillayannelys57@gmail.com y montillayannelys57+yamali@gmail.com.
     (n.includes("yannelys") && n.includes("yamali") && n.includes("montilla")) ||
     // Francis Esther Leo Rodríguez: Tier 2, 17.4h aprobadas en TTAI, correos
     // francisleor@gmail.com, francisleor@hotmail.com y stefanycontrerasal@gmail.com
     (n.includes("francis") && n.includes("leo") && n.includes("rodriguez"))
   );
 }

/**
 * Emails adicionales (además del email del roster en Supabase) que deben
 * contribuir con datos del API de TTAI a esta misma ficha del podio.
 * Usado cuando un agente tiene varios correos en TTAI que apuntan a una
 * sola persona del podio.
 *
 * IMPORTANTE: App.tsx descarta cualquier correo de esta lista que ya sea el
 * email principal de otra ficha (o que otro alias haya reclamado). Un correo
 * solo puede alimentar a UN miembro; si no, sus horas se pagarían dos veces.
 */
export function getEmailsAdicionales(nombre: string): string[] {
  const n = normalizarNombre(nombre);
  if (
    n.includes("tayron") &&
    n.includes("alvarez") &&
    n.includes("mata")
  ) {
    return [
      "alvareztayron99@gmail.com",
      "yoscarymata09@gmail.com",
      "yroscamata9@gmail.com",
      "yroalayos42@gmail.com",
      "matamata1313y@gmail.com",
      "matayoscary9@gmail.com",
      "alanysalvarez2106@gmail.com",
      "bmata0642@gmail.com",
      "tayrongaboalvarez@gmail.com",
    ];
  }
  // Oscar David Flores Henriquez: su fila de equipo_empowerlink no tiene email
  // y no paso por el formulario /registro, asi que no existe en equipo_tier2.
  // Sin este alias, attachTtapiFromData no encuentra su correo de TTAI y sus
  // 2.71h aceptadas (oscarconfut@hotmail.com) no se suman al total Tier 2.
  if (n.includes("florimelda")) {
    return [
      "florisanchz+sanchez@gmail.com",
      "florisanchz@gmail.com",
    ];
  }
  if (
    n.includes("oliver") &&
    n.includes("rojas") &&
    n.includes("perez")
  ) {
    return [
      "oliverrojas1395+javier@gmail.com",
      "tamboressoncaribedecagua@gmail.com",
      "oliverrojas1395@gmail.com",
    ];
  }
  if (
    n.includes("oscar") &&
    n.includes("flores") &&
    n.includes("henriquez")
  ) {
    return [
      "oscarconfut@hotmail.com",
      "oscarfloreshenriquez9@gmail.com",
      "oscardavidhenriquez@gmail.com",
    ];
  }
  if (n.includes("nicole") && n.includes("rodriguez")) {
    return [
      "nicole.aroba.2008@gmail.com",
      "nicole.elisa2125@gmail.com",
    ];
  }
  if (n.includes("yannelys") && n.includes("yamali") && n.includes("montilla")) {
    return [
      "montillayannelys57+yamali@gmail.com",
      "montillayannelys57@gmail.com",
    ];
  }
  if (n.includes("francis") && n.includes("leo") && n.includes("rodriguez")) {
    return [
      "stefanycontrerasal@gmail.com",
      "francisleor@gmail.com",
      "francisleor@hotmail.com",
    ];
  }
  return [];
}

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
