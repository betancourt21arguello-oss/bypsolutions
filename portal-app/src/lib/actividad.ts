// Actividad de los agentes según la API de Minute (`minute_login_dia`).
//
// Fuente de verdad de los ESTADOS del portal (regla del negocio, 2026-12):
//   · ≥ 1 minuto en los últimos 7 días            → estado "activo"
//   · 0 minutos en los últimos 15 días (con
//     cobertura: al menos una fila confiable)     → estado "inactivo"
//   · sin cobertura o caso intermedio             → se conserva el estado
//     guardado en la BD (nunca se degrada a ciegas).
//
// El cruce nombre↔Minute NO puede ser por igualdad: los nombres de
// `minute_credenciales.agente_nombre` suelen ser la forma completa
// ("Alejandro Eduardo Davila Gutiérrez") mientras que el roster usa la forma
// corta ("Alejandro Davila"). Con igualdad exacta solo cruzaba ~17 de 76
// agentes y el portal pintaba "Sin login" a casi todos. Por eso acá se usa
// un cruce por tokens: todos los tokens del nombre más corto deben aparecer
// en el más largo (mínimo 2 tokens por lado).
import { normalizarNombre, claveCaracas, sumarDias } from './racha';

export interface FilaMinuteDia {
  /** 'YYYY-MM-DD' (día operativo de Minute). */
  fecha: string;
  /** `agente_nombre` de la fila (puede venir vacío). */
  nombre: string;
  minutos: number;
  logged_in: boolean;
  /** false = fallo de lectura de la API; nunca se cuenta como "no entró". */
  confiable: boolean;
}

export interface ActividadAgente {
  /** Minutos confiables en los últimos 7 días (hoy incluido). */
  minutos7: number;
  /** Minutos confiables en los últimos 15 días (hoy incluido). */
  minutos15: number;
  /** Filas confiables en 15 días: > 0 significa "Minute cubre a este agente". */
  filas15: number;
  /** Login (o ≥ 1 min) hoy, solo filas confiables. */
  conLoginHoy: boolean;
  /** Última fecha con login confirmado (≤ hoy), o null. */
  ultimoLogin: string | null;
}

const STOP_WORDS = new Set(['de', 'del', 'la', 'las', 'los', 'y', 'e', 'el', 'un', 'una']);

function tokensSignificativos(nombre: string): string[] {
  return normalizarNombre(nombre)
    .split(/\s+/)
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
}

/**
 * ¿Las dos etiquetas describen a la misma persona para cruzar Minute↔roster?
 * Regla: exacto tras normalizar, o bien que TODOS los tokens del nombre más
 * corto aparezcan en el más largo (ambos con ≥ 2 tokens). Cubre
 * "Alejandro Davila" ↔ "Alejandro Eduardo Davila Gutiérrez" sin aceptar
 * colisiones de un solo token.
 */
export function esMismoAgenteMinute(a: string, b: string): boolean {
  const na = normalizarNombre(a);
  const nb = normalizarNombre(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  const ta = tokensSignificativos(a);
  const tb = tokensSignificativos(b);
  if (ta.length < 2 || tb.length < 2) return false;
  const [corto, largo] = ta.length <= tb.length ? [ta, tb] : [tb, ta];
  return corto.every((t) => largo.includes(t));
}

/** ¿La fila (confiable) registra login del día? (login o ≥ 1 minuto). */
export function filaConLogin(f: Pick<FilaMinuteDia, 'logged_in' | 'minutos'>): boolean {
  return f.logged_in === true || f.minutos >= 1;
}

/**
 * Indexa la actividad de `nombres` (roster) sobre las filas de Minute.
 *
 * @param nombres nombres del roster (cualquier forma; se cruzan por tokens).
 * @param filas   filas de `get_minute_login_dia` de los últimos N días.
 * @param hoy     fecha de referencia (por defecto, ahora). Se usan las
 *                ventanas [hoy-6 .. hoy] (7 días) y [hoy-14 .. hoy] (15 días)
 *                en clave de Caracas.
 */
export function computeActividad(
  nombres: readonly string[],
  filas: readonly FilaMinuteDia[],
  hoy: Date = new Date(),
): Map<string, ActividadAgente> {
  const hoyKey = claveCaracas(hoy);
  const desde7 = sumarDias(hoyKey, -6);
  const desde15 = sumarDias(hoyKey, -14);

  // Solo filas confiables y con nombre: una fila confiable=false es un fallo
  // de la API, no evidencia de actividad (ni de inactividad).
  const confiables = filas.filter((f) => f.confiable !== false && !!f.nombre && f.fecha <= hoyKey);

  const out = new Map<string, ActividadAgente>();
  for (const nombre of nombres) {
    const key = normalizarNombre(nombre);
    if (!key || out.has(key)) continue;

    let minutos7 = 0;
    let minutos15 = 0;
    let filas15 = 0;
    let conLoginHoy = false;
    let ultimoLogin: string | null = null;

    for (const f of confiables) {
      if (!esMismoAgenteMinute(nombre, f.nombre)) continue;
      if (f.fecha < desde15) continue;
      filas15++;
      minutos15 += f.minutos;
      if (f.fecha >= desde7) minutos7 += f.minutos;
      if (f.fecha === hoyKey && filaConLogin(f)) conLoginHoy = true;
      if (filaConLogin(f) && (ultimoLogin === null || f.fecha > ultimoLogin)) {
        ultimoLogin = f.fecha;
      }
    }

    out.set(key, {
      minutos7: redondear(minutos7),
      minutos15: redondear(minutos15),
      filas15,
      conLoginHoy,
      ultimoLogin,
    });
  }
  return out;
}

function redondear(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Estado que manda la regla de actividad, o null para conservar el guardado.
 *
 * Precedencia:
 *   1. ≥ 1 min en 7 días                       → 'activo' (la evidencia manda).
 *   2. guardado === 'activo'                   → 'activo' (la reactivación
 *      manual del supervisor no la pisa una regla de inactividad).
 *   3. 0 min en 15 días con cobertura          → 'inactivo'.
 *   4. en otro caso                            → null (se conserva el estado
 *      guardado: 'en proceso', 'debe entregar headmount', sin datos, etc.).
 *
 * `inactivados` (desactivado en la BD) no entra acá: lo decide el caller.
 */
export function estadoPorActividad(
  act: ActividadAgente | undefined,
  guardado: string | null | undefined,
): 'activo' | 'inactivo' | null {
  const crudo = estadoPorActividadCrudo(act);
  if (crudo === 'activo') return 'activo';
  if (guardado === 'activo') return 'activo';
  if (crudo === 'inactivo') return 'inactivo';
  return null;
}

/**
 * La regla SIN el respeto al estado guardado: la usa el diálogo de
 * auto-activación masiva para poder pasar un "activo" idle a "inactivo"
 * (el chip individual respeta la reactivación manual; la herramienta masiva
 * es la palanca para desactivar de vuelta).
 */
export function estadoPorActividadCrudo(
  act: ActividadAgente | undefined,
): 'activo' | 'inactivo' | null {
  if (!act) return null;
  if (act.minutos7 >= 1) return 'activo';
  if (act.filas15 > 0 && act.minutos15 === 0) return 'inactivo';
  return null;
}

/** Combina la actividad con el estado guardado → estado visible. */
export function estadoVisible(
  act: ActividadAgente | undefined,
  guardado: string | null | undefined,
): string | null {
  return estadoPorActividad(act, guardado) ?? (guardado ?? null);
}
