import type {
  EquipoMember,
  HorasFuenteDetalle,
  PodioDiaRow,
  PodioEquipoFuenteDailyRow,
} from "../types";
import { normalizarNombre } from "./racha";

export type FuenteExternaTag = "equipo_ttai" | "equipo_fieldmotion";

export interface FuenteMesResumen extends HorasFuenteDetalle {
  /** Cantidad de filas diarias registradas en el mes (incluye días solo pending). */
  filas: number;
}

export interface ResultadoMapeoFuente {
  /** Filas con approved_hours > 0 listas para inyectar en el motor diario/conciliación. */
  dailyRows: PodioDiaRow[];
  /** mes ('YYYY-MM') -> normalizarNombre(podioName) -> resumen del mes. */
  totalesPorMes: Map<string, Map<string, FuenteMesResumen>>;
  /** Filas que no coincidieron con ningún miembro del podio. */
  sinMatch: PodioEquipoFuenteDailyRow[];
}

export const FUENTE_VACIA: HorasFuenteDetalle = {
  aprobadas: 0,
  pendientes: 0,
  rechazadas: 0,
  registros: 0,
};

/**
 * Espejo de `public._podio_alias_email(text)` en Supabase:
 * minúsculas y sin sufijo `+tag` para Gmail/Googlemail.
 */
export function normalizarEmailAlias(email: string | null | undefined): string {
  const limpio = String(email ?? "").trim().toLowerCase();
  if (!limpio) return "";
  const at = limpio.lastIndexOf("@");
  if (at <= 0) return limpio;
  const local = limpio.slice(0, at);
  const domain = limpio.slice(at + 1);
  if (domain === "gmail.com" || domain === "googlemail.com") {
    return `${local.split("+")[0]}@gmail.com`;
  }
  return limpio;
}

/**
 * Construye índices de búsqueda para asignar filas diarias de `equipo_ttai` o
 * `equipo_fieldmotion` al nombre canónico del miembro en `@podio`.
 *
 * Prioridad al resolver cada fila:
 *   1. `row.nombre` resuelto en BD coincide con un miembro (`normalizarNombre`).
 *      Evita que un `+alias` Gmail robe una fila explícitamente mapeada a otra
 *      persona y cubre fichas de `equipo_empowerlink` con `email = NULL`.
 *   2. Email exacto (minúsculas) en `email` o `emails[]`.
 *   3. Email normalizado sin `+tag` Gmail (solo si apunta de forma única a un
 *      solo miembro y `row.nombre` no apuntó a otro).
 */
export function mapearFuenteDaily(
  members: Array<Pick<EquipoMember, "nombre" | "email" | "emails">>,
  rows: PodioEquipoFuenteDailyRow[],
  fuente: FuenteExternaTag
): ResultadoMapeoFuente {
  const nameToCanonical = new Map<string, string>();
  const emailToName = new Map<string, string>();
  // null = colisión entre dos miembros distintos con el mismo Gmail base.
  const aliasToName = new Map<string, string | null>();

  const registrarEmail = (raw: string | null | undefined, canonical: string) => {
    const email = String(raw ?? "").trim().toLowerCase();
    if (!email) return;
    if (!emailToName.has(email)) emailToName.set(email, canonical);
    const alias = normalizarEmailAlias(email);
    if (!alias) return;
    if (!aliasToName.has(alias)) {
      aliasToName.set(alias, canonical);
    } else if (aliasToName.get(alias) !== canonical) {
      aliasToName.set(alias, null);
    }
  };

  for (const m of members || []) {
    if (!m?.nombre) continue;
    const norm = normalizarNombre(m.nombre);
    if (norm && !nameToCanonical.has(norm)) {
      nameToCanonical.set(norm, m.nombre);
    }
    registrarEmail(m.email, m.nombre);
    for (const e of m.emails ?? []) {
      registrarEmail(e, m.nombre);
    }
  }

  const dailyRows: PodioDiaRow[] = [];
  const totalesPorMes = new Map<string, Map<string, FuenteMesResumen>>();
  const sinMatch: PodioEquipoFuenteDailyRow[] = [];
  const vistos = new Set<string>();

  for (const r of rows || []) {
    const fecha = String(r?.fecha ?? "").slice(0, 10);
    if (!fecha) continue;
    const email = String(r?.email ?? "").trim().toLowerCase();
    const rowNameNorm = r?.nombre ? normalizarNombre(r.nombre) : "";
    const claveDedup = `${email || rowNameNorm}|${fecha}`;
    if (!email && !rowNameNorm) continue;
    if (vistos.has(claveDedup)) continue;
    vistos.add(claveDedup);

    const alias = email ? normalizarEmailAlias(email) : "";
    const aliasMatch = alias ? aliasToName.get(alias) : undefined;
    const canonical =
      (rowNameNorm ? nameToCanonical.get(rowNameNorm) : undefined) ??
      (email ? emailToName.get(email) : undefined) ??
      (typeof aliasMatch === "string" ? aliasMatch : undefined);

    if (!canonical) {
      sinMatch.push(r);
      continue;
    }

    const aprobadas = Math.max(0, Number(r.approved_hours) || 0);
    const pendientes = Math.max(0, Number(r.pending_hours) || 0);
    const rechazadas = Math.max(0, Number(r.rejected_hours) || 0);
    const registros = Math.max(0, Number(r.total_recordings) || 0);
    const mes = fecha.slice(0, 7);
    const claveNombre = normalizarNombre(canonical);

    let porNombre = totalesPorMes.get(mes);
    if (!porNombre) {
      porNombre = new Map();
      totalesPorMes.set(mes, porNombre);
    }
    const prev = porNombre.get(claveNombre) ?? {
      aprobadas: 0,
      pendientes: 0,
      rechazadas: 0,
      registros: 0,
      filas: 0,
    };
    prev.aprobadas += aprobadas;
    prev.pendientes += pendientes;
    prev.rechazadas += rechazadas;
    prev.registros += registros;
    prev.filas += 1;
    porNombre.set(claveNombre, prev);

    // Solo las horas APROBADAS se inyectan como filas diarias para racha y
    // conciliación; pending/rejected quedan únicamente como dato informativo
    // en `totalesPorMes` / `member.horasFuentes`.
    if (aprobadas > 0) {
      dailyRows.push({
        nombre: canonical,
        email: email || null,
        fecha,
        horas_del_dia: aprobadas,
        qc_efectivo: 0,
        qc_ultima_fecha: null,
        horas_aprobadas_dia: aprobadas,
        ventana_14d_calculada: null,
        dias_produccion_14d: null,
        mediana_activa_dia: null,
        mediana_equipo_dia: null,
        total_equipo_dia: null,
        rank_dia: null,
        es_provisional: false,
        fuente,
      });
    }
  }

  return { dailyRows, totalesPorMes, sinMatch };
}
