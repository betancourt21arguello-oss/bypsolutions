/**
 * ============================================================================
 * PAGOS — lógica pura del chip "faltan datos de pago" (Panel / Mi equipo)
 * ============================================================================
 * Separado de la red a propósito, igual que lib/loginHoy.ts: el criterio de
 * "faltan datos" se decide acá y se puede probar sin navegador ni Supabase.
 *
 * La fuente es `recruit_payment_methods`, y el cruce con el roster de
 * `equipo_empowerlink` es POR NOMBRE. No hay otra opción hoy: `get_equipo`
 * devuelve (nombre, horas, supervisor, flag) y nada más, y la columna `id` de
 * `equipo_empowerlink` —que sí es un `recruits.id`— está en NULL en 125 de 165
 * filas. El nombre es la única llave que ambos lados comparten, y es la misma
 * que ya usan loginMap y rachaMap en este mismo panel.
 *
 * El link lo arma acá y NO el formulario, por una razón de permisos que no es
 * negociable: `payment_token` solo es legible por un `authenticated` (la
 * migración 00049 le quita el permiso a `anon` justamente para que el candado
 * sirva de algo). El formulario de addpaymentmethod corre como `anon`, así que
 * si el link se construyera del lado del candidato, el token quedaría expuesto.
 */

import { normalizarNombre } from './racha';

/**
 * Base pública del portal de pago.
 *
 * La barra final es OBLIGATORIA a propósito: se sirve el mismo bundle en
 * `addpaymentmethod/index.html`, y Cloudflare normaliza esa ruta a
 * `/addpaymentmethod/` con un 308. Sin la barra el navegador lo sigue y
 * funciona, pero hay clientes (WhatsApp, APIs) que no lo hacen y el candidato
 * acaba viendo la landing en vez del formulario.
 *
 * Copiado de aitrainer/recruitment-admin/lib/supabase.ts:197-207 para que las
 * dos copias no puedan divergir.
 */
export const PAYMENT_PORTAL_BASE =
  'https://bypsolutionsbpo.com/aitrainer/apply/addpaymentmethod/';

/** Link listo para abrir en pestaña nueva. */
export function paymentLinkFor(recruitId: string, token: string): string {
  return `${PAYMENT_PORTAL_BASE}?id=${encodeURIComponent(recruitId)}&t=${encodeURIComponent(token)}`;
}

/** Fila de `list_payment_methods`. Solo se leen los campos que el chip necesita. */
export interface PaymentMethodFila {
  recruit_id: string;
  full_name: string | null;
  binance_id: string | null;
  status: 'pending' | 'submitted' | 'skipped';
  locked: boolean;
  payment_token: string;
  updated_at: string;
}

export interface EstadoPago {
  /** Falta el dato: hay que pedirlo antes de poder pagar. */
  falta: boolean;
  /**
   * Link al formulario. `null` cuando no hay fila en recruit_payment_methods:
   * sin fila no existe `payment_token`, y sin token no hay link que construir.
   * Por eso el chip se pinta igual pero sin enlace, en vez de un enlace roto.
   */
  link: string | null;
  /** Recruit al que pertenece el link, para diagnóstico. */
  recruitId: string | null;
}

/**
 * "Faltan datos de pago" cuando NO hay fila, o cuando la fila está sin candado
 * y sin Binance ID.
 *
 * El candado va junto con el Binance ID porque no son dos datos independientes:
 * el trigger `payment_methods_locked` (migración 00049) congela la fila en el
 * mismo INSERT/UPDATE que escribe el `binance_id`. Comprobado en las 199 filas
 * de producción el 2026-10-03: hay 0 filas con candado sin ID y 0 filas con ID
 * sin candado. O sea que "desbloqueada" y "sin Binance ID" son la misma etapa —
 * el candidato todavía no lo ha enviado— y "con candado" implica "con Binance
 * ID". Tratarlos por separado daría un estado imposible que no existe.
 *
 * Y NO se usa `status = 'submitted'` como criterio, aunque parezca lo obvio:
 * de las 199 filas, 38 están en `status = 'pending'` con el candado puesto y el
 * Binance ID ya escrito (el flujo que escribe el binance_id congela la fila pero
 * no cambia el status). Con keyear por status, esas 38 personas aparecerían como
 * "faltan datos de pago" teniendo ya el dato. El par locked + binance_id sí
 * refleja la realidad del dato.
 *
 * `status = 'skipped'` SÍ cuenta como falta: el candidato rechazó explícitamente enviarlo, así que el dato sigue ausente y alguien tiene que seguirlo. Si algún día "omitió" pasa a ser una salida válida (porque se paga por otra vía), se excluye acá y no en el componente.
 */
export function faltaPago(fila: PaymentMethodFila | undefined): boolean {
  if (!fila) return true;
  if (fila.locked && fila.binance_id) return false;
  return true;
}

/**
 * Indexa las filas de pago por nombre normalizado y resuelve el estado de cada
 * persona del roster.
 *
 * Hay nombres con varias filas (la misma persona se reinscribió): "Maria porras"
 * ×2, "Angelys Prieto" ×3, "Lina Cabral" ×3, "Diosmary" ×4. Para esas NO se puede
 * decir que "falta" si alguna de sus filas quedó completa, así que la regla es
 * OR sobre todas: con que una tenga candado + Binance ID, la persona tiene el
 * dato y no se marca.
 *
 * Para el link se usa la fila MÁS RECIENTE de las que a esa persona pertenecen,
 * y `list_payment_methods` ya viene ordenado por `updated_at DESC`, así que la
 * primera que aparece gana. Se prefiere una fila pendiente a una enviada para no
 * mandar al candidato a un formulario cuyo token ya se usó.
 */
export function construirPagosMap(
  equipo: string[],
  filas: PaymentMethodFila[]
): Map<string, EstadoPago> {
  interface Acumulado {
    recruitId: string | null;
    link: string | null;
    completo: boolean;
    /** ¿Alguna fila pendiente (sin candado) para mandar a este candidato? */
    pendiente: boolean;
  }

  const porNombre = new Map<string, Acumulado>();
  const registrados = new Set<string>();

  for (const fila of filas) {
    const k = normalizarNombre(fila.full_name || '');
    if (!k) continue;
    registrados.add(k);

    let acc = porNombre.get(k);
    if (!acc) {
      acc = { recruitId: null, link: null, completo: false, pendiente: false };
      porNombre.set(k, acc);
    }

    const completa = Boolean(fila.locked && fila.binance_id);
    if (completa) acc.completo = true;
    if (!acc.pendiente && fila.payment_token) {
      acc.pendiente = true;
      acc.recruitId = fila.recruit_id;
      acc.link = paymentLinkFor(fila.recruit_id, fila.payment_token);
    }
  }

  const out = new Map<string, EstadoPago>();
  for (const nombre of equipo) {
    const k = normalizarNombre(nombre);
    if (!k) continue;
    const acc = porNombre.get(k);
    if (!acc) {
      // Sin fila: falta el dato y no hay token con el que armar un link.
      out.set(k, { falta: true, link: null, recruitId: null });
      continue;
    }
    out.set(k, {
      falta: !acc.completo,
      link: acc.link,
      recruitId: acc.recruitId,
    });
  }

  return out;
}

/** Nombres del roster que NO aparecen en `registrados`, para diagnosticar desajustes. */
export function sinFilaPago(equipo: string[], filas: PaymentMethodFila[]): string[] {
  const registrados = new Set<string>();
  for (const f of filas) {
    const k = normalizarNombre(f.full_name || '');
    if (k) registrados.add(k);
  }
  return equipo.filter((n) => {
    const k = normalizarNombre(n);
    return k && !registrados.has(k);
  });
}
