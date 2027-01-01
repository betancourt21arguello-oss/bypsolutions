import { mesCaracas, ultimoDiaMes } from "./conciliacion";

/**
 * ============================================================================
 * PERIODO ACTIVO (mes del podio)
 * ============================================================================
 *
 * Por defecto el podio muestra el MES CORRIENTE (Caracas). Un enlace oculto
 * puede pedir un mes pasado para consultar su archivo, p. ej.:
 *
 *   /aitrainer/podio/?noviembre2026
 *   /aitrainer/podio/?agente=Richard+Rafael+Andrade+Pinto&noviembre2026
 *
 * El token es `<mes en español><año>` (sin espacios). Se busca en cualquier
 * parte del query string, así funciona con `?noviembre2026`, `&noviembre2026`
 * o `?mes=noviembre2026`.
 *
 * El mes del podio se mide con los días tal como los etiqueta daily_podio: la
 * jornada del día D empieza a las 8:01 pm del día anterior y termina a las
 * 8:00 pm de D, así que el mes Diciembre = filas 2026-12-01 .. 2026-12-31.
 * `mesActivo()` devuelve ese rango (el mismo que ya usaba `mesCaracas`).
 */

const MESES: Record<string, string> = {
  enero: "01",
  febrero: "02",
  marzo: "03",
  abril: "04",
  mayo: "05",
  junio: "06",
  julio: "07",
  agosto: "08",
  septiembre: "09",
  setiembre: "09",
  octubre: "10",
  noviembre: "11",
  diciembre: "12",
};

/** Extrae 'YYYY-MM' de un token tipo `noviembre2026` en el query string. */
export function mesDesdeBusqueda(search: string): string | null {
  let lower = "";
  try {
    lower = decodeURIComponent(String(search || "")).toLowerCase();
  } catch {
    lower = String(search || "").toLowerCase();
  }
  const m = lower.match(
    /(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)(\d{4})/
  );
  if (!m) return null;
  const mm = MESES[m[1]];
  if (!mm) return null;
  return `${m[2]}-${mm}`;
}

// El override se resuelve una sola vez al cargar el módulo (la URL no cambia
// sin recargar). En SSR/tests sin `window` queda en null → mes corriente.
let _override: string | null = null;
if (typeof window !== "undefined" && window.location) {
  _override = mesDesdeBusqueda(window.location.search);
}

/** 'YYYY-MM' del mes pedido por URL, o null si no hay override. */
export function mesOverride(): string | null {
  return _override;
}

export interface PeriodoActivo {
  mes: string;
  desde: string;
  hasta: string;
  hoy: string;
}

/**
 * Rango del mes activo. Sin override es el mes corriente; con override es el
 * mes pedido (para el archivo). `hoy` siempre es hoy en Caracas, para que el
 * recorte de días futuros dentro del mes funcione igual en ambos casos.
 */
export function mesActivo(ahora: Date = new Date()): PeriodoActivo {
  const actual = mesCaracas(ahora);
  if (_override) {
    return {
      mes: _override,
      desde: `${_override}-01`,
      hasta: ultimoDiaMes(_override),
      hoy: actual.hoy,
    };
  }
  return actual;
}

const NOMBRES_MES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
];

/** 'YYYY-MM' → token de URL `noviembre2026` (el que lee mesDesdeBusqueda). */
export function tokenMes(mes: string): string {
  const [y, m] = mes.split("-").map(Number);
  return `${NOMBRES_MES[m - 1]}${y}`;
}

/** 'YYYY-MM' → "Noviembre 2026" para mostrar en el selector. */
export function etiquetaMes(mes: string): string {
  const [y, m] = mes.split("-").map(Number);
  const n = NOMBRES_MES[m - 1] ?? "";
  return n.charAt(0).toUpperCase() + n.slice(1) + " " + y;
}

/**
 * Meses seleccionables desde enero 2026 hasta el mes corriente (Caracas),
 * del más reciente al más antiguo.
 */
export function mesesDisponibles(ahora: Date = new Date()): string[] {
  const actual = mesCaracas(ahora).mes;
  const [ay, am] = actual.split("-").map(Number);
  const salida: string[] = [];
  for (let y = ay, m = am; y > 2025; ) {
    salida.push(`${y}-${String(m).padStart(2, "0")}`);
    if (m === 1) { y--; m = 12; } else { m--; }
  }
  return salida;
}
