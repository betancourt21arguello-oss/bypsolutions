/**
 * FINANZAS — lógica pura del panel de administración.
 *
 * Tres fuentes de dinero, cada una con la regla de SU app:
 *   1. Agentes  → motor del podio (utils/podioPago.ts, importa tarifas/getPago
 *                 del podio: una sola ley de tarifas).
 *   2. Supervisores → EXACTAMENTE lo que ve su portal: residencial desde la RPC
 *                 get_comisiones_supervisor (fila 'residencial') y comercial
 *                 desde la suma de horas_mes de get_podio_comercios_asignados
 *                 × $0.70 (mismo cálculo del card "Comercial" en App.tsx).
 *   3. Empresas  → app aitrainer/empresas: horas válidas × TARIFA_EMPRESA ($3),
 *                 fuente RPC get_empresas_eod (horas grabadas − rechazadas).
 *
 * Sin fetchs ni JSX acá: todo es testeable en scripts/_test_finanzas.mjs.
 */

/** Espejo de `TARIFA_EMPRESA` en aitrainer/empresas/src/types.ts ($3/h válida). */
export const TARIFA_EMPRESA = 3;

/** 'YYYY-MM-DD' de hoy en America/Caracas (formato sv-SE = ISO). */
export function hoyCaracas(): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Caracas' }).format(new Date());
}

/** 'YYYY-MM' del mes en curso en America/Caracas. */
export function mesCaracas(): string {
  return hoyCaracas().slice(0, 7);
}

/** Comisiones de supervisor del portal: $0.30/h residencial, $0.70/h comercial. */
export const COMISION_RESIDENCIAL = 0.3;
export const COMISION_COMERCIAL = 0.7;

/** Comisiones de reclutador por sus referidos: $0.20/h residencial, $0.50/h comercial. */
export const COMISION_RECLUTADOR_RESIDENCIAL = 0.2;
export const COMISION_RECLUTADOR_COMERCIAL = 0.5;

/** Fila de get_reclutadores_comisiones (RPC del mes). */
export interface FilaReclutadorRpc {
  recruiter_id?: string | null;
  recruiter_nombre: string | null;
  recruiter_alias?: string | null;
  referido_id?: string | null;
  referido_nombre: string | null;
  horas_residencial?: number | null;
  horas_comercial?: number | null;
  pago_residencial?: number | null;
  pago_comercial?: number | null;
  pago_total?: number | null;
}

export interface ReferidoReclutador {
  nombre: string;
  resHoras: number;
  resMonto: number;
  comHoras: number;
  comMonto: number;
  total: number;
}

export interface PagoReclutador {
  nombre: string;
  referidos: ReferidoReclutador[];
  resHoras: number;
  resMonto: number;
  comHoras: number;
  comMonto: number;
  total: number;
}

const redondear2 = (n: number) => Math.round((Number(n) || 0) * 100) / 100;

/** Agrupa las filas del RPC por reclutador y suma sus referidos. */
export function pagosReclutadores(filas: FilaReclutadorRpc[]): PagoReclutador[] {
  const mapa = new Map<string, PagoReclutador>();
  for (const f of filas) {
    const nombre = (f.recruiter_nombre || '').trim() || 'Sin nombre';
    let acc = mapa.get(nombre);
    if (!acc) {
      acc = { nombre, referidos: [], resHoras: 0, resMonto: 0, comHoras: 0, comMonto: 0, total: 0 };
      mapa.set(nombre, acc);
    }
    const ref: ReferidoReclutador = {
      nombre: (f.referido_nombre || '').trim() || 'Sin nombre',
      resHoras: redondear2(f.horas_residencial ?? 0),
      resMonto: redondear2(f.pago_residencial ?? 0),
      comHoras: redondear2(f.horas_comercial ?? 0),
      comMonto: redondear2(f.pago_comercial ?? 0),
      total: redondear2(f.pago_total ?? 0),
    };
    acc.referidos.push(ref);
    acc.resHoras = redondear2(acc.resHoras + ref.resHoras);
    acc.resMonto = redondear2(acc.resMonto + ref.resMonto);
    acc.comHoras = redondear2(acc.comHoras + ref.comHoras);
    acc.comMonto = redondear2(acc.comMonto + ref.comMonto);
    acc.total = redondear2(acc.total + ref.total);
  }
  return [...mapa.values()].sort(
    (a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, 'es')
  );
}

/** Fila de get_empresas_eod (mismo shape que EmpresaEodRow de la app empresas). */
export interface FilaEmpresaEod {
  empresa: string | null;
  horas_validas: number | null;
}

export interface PagoEmpresa {
  empresa: string;
  horas: number;
  pago: number;
}

/**
 * Pago por empresa del rango: suma de horas VÁLIDAS por nombre de empresa
 * (null → "Sin empresa", igual que la app empresas) × $3/h.
 * Ordenado de mayor a menor pago.
 */
export function pagosPorEmpresa(filas: FilaEmpresaEod[]): PagoEmpresa[] {
  const mapa = new Map<string, number>();
  for (const f of filas) {
    const nombre = (f.empresa || '').trim() || 'Sin empresa';
    const h = Number(f.horas_validas) || 0;
    mapa.set(nombre, (mapa.get(nombre) ?? 0) + h);
  }
  return [...mapa.entries()]
    .map(([empresa, horas]) => ({
      empresa,
      // Redondeo a centavos: es lo que se transfiere.
      pago: Math.round(horas * TARIFA_EMPRESA * 100) / 100,
      horas: Math.round(horas * 100) / 100,
    }))
    .sort((a, b) => b.pago - a.pago || a.empresa.localeCompare(b.empresa, 'es'));
}

export interface ComisionSupervisor {
  /** Horas residenciales del mes (Tier 1 + Tier 2), desde la RPC. */
  resHoras: number;
  /** Pago residencial tal como lo devuelve get_comisiones_supervisor. */
  resPago: number;
  /** Suma de horas_mes de los asesores comerciales asignados (card del portal). */
  comHoras: number;
}

export interface PagoSupervisor {
  resMonto: number;
  comMonto: number;
  total: number;
}

/**
 * Pago de un supervisor EXACTAMENTE como lo muestra su portal:
 *   Residencial → fila 'residencial' de get_comisiones_supervisor (pago).
 *   Comercial   → Σ horas_mes de get_podio_comercios_asignados × $0.70
 *                 (el card del portal no usa la RPC comercial: usa los
 *                 asesores asignados, con este mismo multiply).
 */
export function pagoSupervisor(c: ComisionSupervisor): PagoSupervisor {
  const resMonto = Math.round((Number(c.resPago) || 0) * 100) / 100;
  const comMonto = Math.round((Number(c.comHoras) || 0) * COMISION_COMERCIAL * 100) / 100;
  return { resMonto, comMonto, total: Math.round((resMonto + comMonto) * 100) / 100 };
}

/** Suma de horas_mes de los asesores asignados (filas de la RPC del portal). */
export function sumarHorasAsesores(asesores: { horas_mes?: number | null }[]): number {
  const total = asesores.reduce((s, a) => s + (Number(a.horas_mes) || 0), 0);
  return Math.round(total * 100) / 100;
}

/** Total general del panel: agentes + supervisores + empresas (+ reclutadores). */
export function totalFinanzas(
  pagosAgentes: { total: number }[],
  pagosSupervisores: { total: number }[],
  pagosEmpresas: { pago: number }[],
  pagosReclutador: { total: number }[] = []
): number {
  const suma = (arr: { total: number }[]) => arr.reduce((s, r) => s + r.total, 0);
  const empresas = pagosEmpresas.reduce((s, r) => s + r.pago, 0);
  return Math.round(
    (suma(pagosAgentes) + suma(pagosSupervisores) + empresas + suma(pagosReclutador)) * 100
  ) / 100;
}
