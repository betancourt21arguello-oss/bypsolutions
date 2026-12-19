/**
 * PAGOS DE AGENTES — el mismo cálculo del podio, en el portal admin.
 *
 * IMPORTA el motor del podio (tarifas / getPago / getHorasMes / tierEstado)
 * desde aitrainer/podio: UNA sola ley de tarifas para toda la empresa. Los
 * datos salen de las MISMAS RPCs que usa el podio, con el mismo ensamblaje
 * (espejo de aitrainer/podio/src/App.tsx — si cambia ahí, cambiar acá).
 *
 * Devuelve, por agente del mes activo:
 *   horas del mes · tier efectivo (BD manda) · pago (tarifas + ajustes +
 *   tope de pago especial) · bono de referidos · total.
 */
import { supabase } from './supabaseClient';
import { getHorasMes, getPago, getReferralBonus } from '../../../aitrainer/podio/src/utils/neon';
import {
  mergeTierMembers,
  esTier2Forzado,
  getEmailsAdicionales,
  normalizarEmailAlias,
} from '../../../aitrainer/podio/src/utils/tiers';
import { deduplicateMembers, normalizarNombre } from '../../../aitrainer/podio/src/utils/racha';
import {
  cierreMes,
  resolverEstadoMes,
  ventanaMeses,
  type CierreMes,
  type EstadoTier,
} from '../../../aitrainer/podio/src/utils/tierEstado';
import { computeReferralStats } from '../../../aitrainer/podio/src/utils/referrals';
import type {
  EquipoMember,
  AjusteManual,
  PodioMesRow,
  PodioDiaRow,
  PagoOverride,
  Recruit,
  MemberTier,
  PodioTierMesRow,
} from '../../../aitrainer/podio/src/types';

export interface PagoAgente {
  nombre: string;
  tier: number;
  rango: string;
  horas: number;
  /** Tarifa efectiva $/h (promedio real del pago). */
  tarifa: number;
  /** Pago por tarifas + ajustes (incluye el tope de pago especial). */
  pago: number;
  /** Bono de referidos ($0.20/h de referidos con 51h+). */
  referidos: number;
  total: number;
  ajusteHoras: number;
  ajusteDolares: number;
  /** true si aplica una fila de pagos_override_mensuales (ya recortada). */
  pagoEspecial: boolean;
  /** Binance ID registrado (Tier 1 o Tier 2); null si falta. */
  binanceId: string | null;
}

/** jsonb de Supabase: array directo o envuelto { rpc: [...] } (espejo del podio). */
function desempaquetarRpc<T>(data: unknown, nombreRpc: string): T[] {
  if (Array.isArray(data)) {
    if (
      data.length > 0 &&
      typeof data[0] === 'object' &&
      data[0] !== null &&
      nombreRpc in (data[0] as object)
    ) {
      const envuelto = (data[0] as Record<string, T[]>)[nombreRpc];
      return Array.isArray(envuelto) ? envuelto : [];
    }
    return data as T[];
  }
  if (data && typeof data === 'object' && nombreRpc in (data as object)) {
    const envuelto = (data as Record<string, T[]>)[nombreRpc];
    return Array.isArray(envuelto) ? envuelto : [];
  }
  return [];
}

/** Igual que isAsesorComercial del podio: los placeholders no entran. */
function esAsesorComercial(nombre: string | null | undefined): boolean {
  if (!nombre) return false;
  return /\bcomercial\b/.test(nombre.trim().toLowerCase());
}

const rpc = async <T>(nombre: string, args?: Record<string, unknown>): Promise<T[]> => {
  const { data, error } = await supabase.rpc(nombre, args ?? {});
  if (error) throw new Error(`${nombre}: ${error.message}`);
  return (data ?? []) as T[];
};

/**
 * Pagos de todos los agentes del mes ('YYYY-MM', Caracas) — espejo del
 * ensamblaje de pagos del podio (App.tsx):
 *   roster → mergeTier → dedup → alias de emails → TTAI por correo →
 *   tier efectivo (BD + ventana de cierres + esTier2Forzado) →
 *   getHorasMes + getPago (ley de tarifas con tope de pago especial) +
 *   bono de referidos.
 */
export async function fetchPagosDelMes(mes: string): Promise<PagoAgente[]> {
  const ventana = ventanaMeses(mes); // ['M-3','M-2','M-1'] ascendente
  const [mesM3] = ventana;
  // Las filas diarias TTAI deben alcanzar hasta el inicio de la ventana
  // (misma fórmula que el podio; tope 400 por prudencia).
  const diasTier2 = Math.min(
    400,
    Math.max(90, Math.ceil((Date.now() - Date.parse(`${mesM3}-01T12:00:00Z`)) / 86400000) + 7)
  );

  const [
    equipoRaw,
    recruitsRaw,
    overridesRaw,
    tierMesRaw,
    daily2Raw,
    fieldmotionRaw,
    mesActRows,
    mesM1Rows,
    mesM2Rows,
    mesM3Rows,
    ajustesAct,
    ajustesM1,
    ajustesM2,
    ajustesM3,
    binanceRaw,
  ] = await Promise.all([
    rpc<EquipoMember>('get_podio_equipo'),
    rpc<Recruit>('get_podio_recruits'),
    rpc<PagoOverride>('get_podio_pago_overrides'),
    rpc<PodioTierMesRow>('get_podio_tier_mes', { p_desde: mesM3, p_hasta: mes }),
    rpc<Record<string, unknown>>('get_podio_tier2_daily', { p_dias: diasTier2 }),
    rpc<Record<string, unknown>>('get_podio_fieldmotion_daily', { p_dias: diasTier2 }),
    rpc<PodioMesRow>('get_podio_mes', { p_mes: `${mes}-01` }),
    rpc<PodioMesRow>('get_podio_mes', { p_mes: `${ventana[2]}-01` }),
    rpc<PodioMesRow>('get_podio_mes', { p_mes: `${ventana[1]}-01` }),
    rpc<PodioMesRow>('get_podio_mes', { p_mes: `${mesM3}-01` }),
    rpc<AjusteManual>('get_podio_ajustes_manuales'),
    rpc<AjusteManual>('get_podio_ajustes_manuales', { p_mes: ventana[2] }),
    rpc<AjusteManual>('get_podio_ajustes_manuales', { p_mes: ventana[1] }),
    rpc<AjusteManual>('get_podio_ajustes_manuales', { p_mes: mesM3 }),
    rpc<{ nombre: string | null; email: string | null; binance_id: string | null }>(
      'get_podio_binance_ids'
    ),
  ]);

  // Mismo filtro de roster que el podio (las dos fichas legacy duplicadas).
  const equipo = equipoRaw
    .filter((m) => !/barbara.*mata.*lanza|carolina.*mata.*lanza/i.test(String(m.nombre || '')))
    .map((m) => ({ ...m, tier: m.tier ?? 1 }));

  const unified = mergeTierMembers(equipo);
  const deduplicated = deduplicateMembers(unified);

  // Alias de emails (anti doble conteo): un correo pertenece a UNA ficha.
  // Espejo exacto de App.tsx.
  const correoPrincipalDe = new Map<string, string>();
  for (const m of deduplicated) {
    const email = String(m.email || '').trim().toLowerCase();
    if (email) correoPrincipalDe.set(email, m.nombre);
  }
  const correosReclamados = new Set<string>(correoPrincipalDe.keys());
  const conEmails = deduplicated.map((m) => {
    const propios = new Set<string>();
    const principal = String(m.email || '').trim().toLowerCase();
    if (principal) propios.add(principal);
    const extra: string[] = [];
    const candidatos = [
      ...getEmailsAdicionales(m.nombre),
      ...(Array.isArray(m.emails) ? m.emails : []),
    ];
    for (const raw of candidatos) {
      const email = String(raw || '').trim().toLowerCase();
      if (!email || propios.has(email)) continue;
      const dueno = correoPrincipalDe.get(email);
      if (dueno && dueno !== m.nombre) continue;
      if (correosReclamados.has(email)) continue;
      propios.add(email);
      correosReclamados.add(email);
      extra.push(email);
    }
    return extra.length > 0 ? { ...m, emails: extra } : m;
  });

  // Índice email → nombre del podio (TTAI entra por identidad de correo).
  const emailToName = new Map<string, string>();
  for (const m of conEmails) {
    const correos = new Set<string>();
    if (m.email) correos.add(String(m.email).trim().toLowerCase());
    for (const e of m.emails ?? []) {
      const limpio = String(e || '').trim().toLowerCase();
      if (limpio) correos.add(limpio);
    }
    for (const email of correos) emailToName.set(email, m.nombre);
  }

  // Filas Tier 2 diarias: (correo, fecha) una sola vez; solo por correo
  // conocido del roster (sin fallback por nombre — evita duplicados).
  const daily2 = desempaquetarRpc<Record<string, unknown>>(daily2Raw, 'get_podio_tier2_daily');
  const t2Mapped: PodioDiaRow[] = [];
  const t2Vistos = new Set<string>();
  for (const r of daily2) {
    const emailKey = String(r.email || '').trim().toLowerCase();
    const fecha = String(r.fecha || '').slice(0, 10);
    if (!emailKey || !fecha) continue;
    const podioName = emailToName.get(emailKey);
    if (!podioName) continue;
    const claveDia = `${emailKey}|${fecha}`;
    if (t2Vistos.has(claveDia)) continue;
    t2Vistos.add(claveDia);
    const aprobadas = Number(r.approved_hours) || 0;
    t2Mapped.push({
      nombre: podioName,
      email: emailKey,
      fecha,
      horas_del_dia: aprobadas,
      horas_aprobadas_dia: aprobadas,
      qc_efectivo: Number(r.pending_hours) || 0,
      qc_ultima_fecha: null,
      ventana_14d_calculada: null,
      dias_produccion_14d: null,
      mediana_activa_dia: null,
      mediana_equipo_dia: null,
      total_equipo_dia: null,
      rank_dia: null,
      es_provisional: false,
      fuente: 'tier_2',
    });
  }

  // Alias flojo de email (Gmail +alias) para cruzar FieldMotion con el roster.
  const emailToNameLoose = new Map<string, string>();
  const emailLooseConflict = new Set<string>();
  for (const [email, nombre] of emailToName) {
    const alias = normalizarEmailAlias(email);
    if (!alias || alias === email) continue;
    const previo = emailToNameLoose.get(alias);
    if (previo && previo !== nombre) emailLooseConflict.add(alias);
    else emailToNameLoose.set(alias, nombre);
  }
  for (const alias of emailLooseConflict) emailToNameLoose.delete(alias);

  // Filas FieldMotion (MCP) asignadas por correo (mismo criterio que el podio).
  const fmRows = desempaquetarRpc<Record<string, unknown>>(
    fieldmotionRaw,
    'get_podio_fieldmotion_daily'
  );
  const fmMapped: PodioDiaRow[] = [];
  const fmVistos = new Set<string>();
  for (const r of fmRows) {
    const emailKey = String(r.email || '').trim().toLowerCase();
    const fecha = String(r.fecha || '').slice(0, 10);
    if (!emailKey || !fecha) continue;
    const podioName =
      emailToName.get(emailKey) || emailToNameLoose.get(normalizarEmailAlias(emailKey));
    if (!podioName) continue;
    const claveDia = `${emailKey}|${fecha}`;
    if (fmVistos.has(claveDia)) continue;
    fmVistos.add(claveDia);
    const aprobadas = Number(r.approved_hours) || 0;
    fmMapped.push({
      nombre: podioName,
      email: emailKey,
      fecha,
      horas_del_dia: aprobadas,
      horas_aprobadas_dia: aprobadas,
      qc_efectivo: Number(r.pending_hours) || 0,
      qc_ultima_fecha: null,
      ventana_14d_calculada: null,
      dias_produccion_14d: null,
      mediana_activa_dia: null,
      mediana_equipo_dia: null,
      total_equipo_dia: null,
      rank_dia: null,
      es_provisional: false,
      fuente: 'fieldmotion',
    });
  }

  const podioMembers = conEmails.filter((m) => !esAsesorComercial(m.nombre));
  const podioRecruits = recruitsRaw.filter((r) => !esAsesorComercial(r.full_name));
  const refStats = computeReferralStats(podioRecruits, podioMembers);

  // Índices por mes (clave = nombre normalizado).
  const porNombre = <T>(filas: T[], getNombre: (f: T) => string | null | undefined) => {
    const map = new Map<string, T>();
    for (const f of filas) {
      const n = getNombre(f);
      if (n) map.set(normalizarNombre(n), f);
    }
    return map;
  };
  const mesPorMes = new Map<string, Map<string, PodioMesRow>>([
    [mes, porNombre(mesActRows, (r) => r.nombre)],
    [ventana[2], porNombre(mesM1Rows, (r) => r.nombre)],
    [ventana[1], porNombre(mesM2Rows, (r) => r.nombre)],
    [mesM3, porNombre(mesM3Rows, (r) => r.nombre)],
  ]);
  // Ajustes: más reciente por fecha si hay varios (misma regla del podio).
  const ajusteIndex = (filas: AjusteManual[]) => {
    const map = new Map<string, AjusteManual>();
    for (const a of filas) {
      if (!a.nombre) continue;
      const clave = normalizarNombre(a.nombre);
      const existente = map.get(clave);
      if (!existente || a.ajuste_manual_fecha >= existente.ajuste_manual_fecha) {
        map.set(clave, a);
      }
    }
    return map;
  };
  const ajustesPorMes = new Map<string, Map<string, AjusteManual>>([
    [mes, ajusteIndex(ajustesAct)],
    [ventana[2], ajusteIndex(ajustesM1)],
    [ventana[1], ajusteIndex(ajustesM2)],
    [mesM3, ajusteIndex(ajustesM3)],
  ]);
  const ttaiPorMes = new Map<string, Map<string, number>>();
  for (const r of t2Mapped) {
    const m = String(r.fecha).slice(0, 7);
    let porNombreMes = ttaiPorMes.get(m);
    if (!porNombreMes) {
      porNombreMes = new Map();
      ttaiPorMes.set(m, porNombreMes);
    }
    const clave = normalizarNombre(r.nombre);
    const aprobadas = Number(r.horas_aprobadas_dia ?? r.horas_del_dia) || 0;
    porNombreMes.set(clave, (porNombreMes.get(clave) ?? 0) + aprobadas);
  }
  const fieldmotionPorMes = new Map<string, Map<string, { filas: number; horas: number }>>();
  for (const r of fmMapped) {
    const m = String(r.fecha).slice(0, 7);
    if (!m) continue;
    let porNombreMes = fieldmotionPorMes.get(m);
    if (!porNombreMes) {
      porNombreMes = new Map();
      fieldmotionPorMes.set(m, porNombreMes);
    }
    const clave = normalizarNombre(r.nombre);
    const prev = porNombreMes.get(clave) ?? { filas: 0, horas: 0 };
    prev.filas += 1;
    prev.horas += Number(r.horas_aprobadas_dia ?? r.horas_del_dia) || 0;
    porNombreMes.set(clave, prev);
  }

  // Cierres de la ventana (horas del mes: aprobadas + TTAI + FieldMotion + ajuste en horas).
  const cierresPorMes = new Map<string, Map<string, CierreMes>>();
  for (const m of ventana) {
    const porClave = new Map<string, CierreMes>();
    const filasMes = mesPorMes.get(m) ?? new Map<string, PodioMesRow>();
    const ajustesMes = ajustesPorMes.get(m) ?? new Map<string, AjusteManual>();
    const ttaiMes = ttaiPorMes.get(m) ?? new Map<string, number>();
    const fmMes =
      fieldmotionPorMes.get(m) ?? new Map<string, { filas: number; horas: number }>();
    const claves = new Set([
      ...filasMes.keys(),
      ...ajustesMes.keys(),
      ...ttaiMes.keys(),
      ...fmMes.keys(),
    ]);
    for (const clave of claves) {
      const fila = filasMes.get(clave);
      const tt = ttaiMes.get(clave);
      const fm = fmMes.get(clave);
      const aj = ajustesMes.get(clave);
      const ajusteEnDolares = aj != null && (aj.ajuste_manual_dolares ?? 0) > 0;
      porClave.set(
        clave,
        cierreMes({
          hayFilaMes: fila != null,
          horasAprobadasMes: fila?.horas_aprobadas_mes ?? null,
          ttaiFilas: tt != null ? 1 : 0,
          ttaiHoras: tt ?? 0,
          fieldmotionFilas: fm?.filas ?? 0,
          fieldmotionHoras: fm?.horas ?? 0,
          hayAjuste: aj != null,
          ajusteHoras: aj != null && !ajusteEnDolares ? (aj.ajuste_manual_monto ?? 0) : 0,
        })
      );
    }
    cierresPorMes.set(m, porClave);
  }

  // Filas de la BD por mes (podio_tier_mes): la BD manda.
  const tierDbPorMes = new Map<string, Map<string, EstadoTier>>();
  for (const fila of tierMesRaw) {
    const m = String(fila?.mes || '');
    if (!m || !fila?.nombre) continue;
    let porClave = tierDbPorMes.get(m);
    if (!porClave) {
      porClave = new Map();
      tierDbPorMes.set(m, porClave);
    }
    porClave.set(normalizarNombre(fila.nombre), {
      tier: (fila.tier === 2 ? 2 : fila.tier === 0 ? 0 : 1) as MemberTier,
      rango: fila.rango === 'pro' || fila.rango === 'elite' ? fila.rango : 'base',
    });
  }

  // Overrides de pago del mes (la RPC ya filtra el mes calendario).
  const overrides = new Map<string, PagoOverride>();
  for (const row of overridesRaw) {
    if (!row?.nombre) continue;
    overrides.set(normalizarNombre(row.nombre), row);
  }

  // Binance IDs: por nombre normalizado y por correo (cuentas Tier 2 vinculadas).
  const binancePorNombre = new Map<string, string>();
  const binancePorEmail = new Map<string, string>();
  for (const row of binanceRaw) {
    const id = String(row?.binance_id || '').replace(/[\s-]+/g, '').trim();
    if (!id) continue;
    const nombreKey = normalizarNombre(row?.nombre || '');
    if (nombreKey && !binancePorNombre.has(nombreKey)) binancePorNombre.set(nombreKey, id);
    const emailKey = String(row?.email || '').trim().toLowerCase();
    if (emailKey && !binancePorEmail.has(emailKey)) binancePorEmail.set(emailKey, id);
  }
  const binanceDe = (nombre: string, email: string | null | undefined, extras: string[] | undefined) => {
    const porNombre = binancePorNombre.get(normalizarNombre(nombre));
    if (porNombre) return porNombre;
    const correos = new Set<string>();
    const principal = String(email || '').trim().toLowerCase();
    if (principal) correos.add(principal);
    for (const raw of extras ?? []) {
      const e = String(raw || '').trim().toLowerCase();
      if (e) correos.add(e);
    }
    for (const e of correos) {
      const id = binancePorEmail.get(e);
      if (id) return id;
    }
    return null;
  };

  const filasAct = mesPorMes.get(mes) ?? new Map<string, PodioMesRow>();
  const ajustesActMap = ajustesPorMes.get(mes) ?? new Map<string, AjusteManual>();
  const ttaiAct = ttaiPorMes.get(mes) ?? new Map<string, number>();
  const fieldmotionAct = fieldmotionPorMes.get(mes) ?? new Map<string, { filas: number; horas: number }>();

  const salidas: PagoAgente[] = [];
  for (const m of conEmails) {
    if (esAsesorComercial(m.nombre)) continue;
    const clave = normalizarNombre(m.nombre);
    const roster = (m.tier ?? 1) as MemberTier;

    // Tier efectivo: fila de la BD del mes activo; sin fila, se camina la
    // ventana local (mismo resolverEstadoMes que el podio).
    const filasDb = new Map<string, EstadoTier>();
    const filaActiva = tierDbPorMes.get(mes)?.get(clave);
    if (filaActiva) filasDb.set(mes, filaActiva);
    for (const mv of ventana) {
      const fila = tierDbPorMes.get(mv)?.get(clave);
      if (fila) filasDb.set(mv, fila);
    }
    const cierres = ventana.map(
      (mv) =>
        cierresPorMes.get(mv)?.get(clave) ?? ({ conDatos: false, horas: 0 } as CierreMes)
    );
    const estado = resolverEstadoMes({
      mesActivo: mes,
      rosterTier: roster,
      filasDb,
      cierres,
      ventana,
    });
    const tierFinal = esTier2Forzado(m.nombre) && estado.tier === 1 ? 2 : estado.tier;
    const rangoFinal = tierFinal !== estado.tier ? 'base' : estado.rango;

    const filaMes = filasAct.get(clave);
    const ajuste = ajustesActMap.get(clave) ?? null;
    const override = overrides.get(clave) ?? null;

    const member: EquipoMember = {
      ...m,
      tierBase: roster,
      tier: tierFinal,
      tierRango: rangoFinal,
      // La racha mínima que leen getHorasMes/getPago (los demás campos de
      // RachaInfo son visuales y no participan en el cálculo del pago).
      racha: {
        mesConDatos: filaMes != null,
        horasMesAprobadas: filaMes?.horas_aprobadas_mes ?? null,
        enRacha: false,
      } as unknown as EquipoMember['racha'],
      horasTier2Api: ttaiAct.get(clave) ?? 0,
      horasFieldmotion: fieldmotionAct.get(clave)?.horas ?? 0,
      ajusteManual: ajuste,
      pagoOverride: override,
    };

    const horas = getHorasMes(member);
    const pago = getPago(member);
    const bonus = getReferralBonus(m.nombre, refStats).bonus;

    salidas.push({
      nombre: m.nombre,
      tier: tierFinal,
      rango: rangoFinal,
      horas: Math.round(horas * 100) / 100,
      tarifa: Math.round(pago.tarifaEfectiva * 10000) / 10000,
      pago: Math.round(pago.pagoTotal * 100) / 100,
      referidos: Math.round(bonus * 100) / 100,
      total: Math.round((pago.pagoTotal + bonus) * 100) / 100,
      ajusteHoras: ajuste && (ajuste.ajuste_manual_dolares ?? 0) <= 0 ? Number(ajuste.ajuste_manual_monto) || 0 : 0,
      ajusteDolares: Number(ajuste?.ajuste_manual_dolares) || 0,
      pagoEspecial: override != null,
      binanceId: binanceDe(
        m.nombre,
        m.email,
        Array.isArray(m.emails) ? (m.emails as string[]) : undefined
      ),
    });
  }

  salidas.sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, 'es'));
  return salidas;
}
