/**
 * comodatoPool.ts
 * ===
 * Solicitudes de headmount (onboarding_leads, flujo del registro de aitrainer).
 * Todo pasa por RPC: la tabla no es accesible directo.
 *
 *   Pool          -> revision sin supervisor (comodato o compra). onboarding_tomar la asigna.
 *   En onboarding -> el supervisor aprueba (comodato: envio; compra: aprobar). Al
 *                    aprobar, la Edge Function crear la cuenta de Minute con la
 *                    clave que el agente eligio (asegurarCuentaAgente); el modal
 *                    manual queda solo como respaldo y NO aparece en STRIKER,
 *                    donde el alta se crea dentro de "Firmar contrato" (/vincular).
 *   Activar       -> asigna tier 0..3 y pasa a Mi equipo (estado activo).
 *   Eliminar      -> rechazado.
 *   Freelancers   -> headmount propio (no entra al pool). El admin lo asigna a un supervisor.
 */
import { supabase } from '../hooks/useSupabaseAuth';
import { mensajeDeError } from './utils';

export type ShippingModeComodato = 'cobro_destino' | 'envio_pagado';

export interface ComodatoLead {
  id: string;
  nombre: string;
  email: string;
  cedula: string;
  telefono: string;
  entorno: string;
  /** Camino de Inicia (vanguardia | overclock | striker). RPC onboarding_pool. */
  camino: string | null;
  headmount_choice: string | null;
  headmount_codigo: string | null;
  headmount_paid: boolean | null;
  oficina: { oficina?: string; ciudad?: string; estado?: string; direccion?: string } | null;
  estado: string;
  supervisor_id: string | null;
  tomado_at: string | null;
  creado_at: string;
  contrato_firmado_at: string | null;
  shipping_mode: ShippingModeComodato | null;
  decidido_at: string | null;
}

export interface MisLead {
  id: string;
  nombre: string;
  email: string;
  cedula: string;
  telefono: string;
  entorno: string;
  /** Camino de Inicia: decide si el alta de Minute la crea el supervisor. */
  camino: string | null;
  headmount_choice: string | null;
  headmount_codigo: string | null;
  headmount_paid: boolean | null;
  activado_at: string | null;
  oficina: ComodatoLead['oficina'];
  estado: string;
  supervisor_id: string | null;
  tomado_at: string | null;
  creado_at: string;
  shipping_mode: ShippingModeComodato | null;
  minute_email: string | null;
  minute_org: string | null;
  minute_created_at: string | null;
  tier: number | null;
  equipo_activado_at: string | null;
  contrato_firmado_at: string | null;
  zero_touch: boolean | null;
}

export interface FreelancerLead {
  id: string;
  nombre: string;
  email: string;
  cedula: string;
  telefono: string;
  entorno: string;
  estado: string;
  supervisor_id: string | null;
  creado_at: string;
  minute_created_at: string | null;
  tier: number | null;
}

export interface MinuteOrg {
  titulo: string | null;
  org: string;
  type: string | null;
}

export interface Supervisor {
  id: string;
  etiqueta: string;
}

export const SHIPPING_COMODATO_LABEL: Record<ShippingModeComodato, string> = {
  cobro_destino: 'Enviar cobro a destino (se paga al recibir)',
  envio_pagado: 'Envío pagado al enviar',
};

export const TIER_LABEL: Record<number, string> = {
  0: 'Tier 0 · Academia',
  1: 'Tier 1 · Operador',
  2: 'Tier 2 · Pro',
  3: 'Tier 3 · Elite',
};

export const HEADMOUNT_BADGE: Record<string, { label: string; className: string }> = {
  comodato: { label: 'Headmount en comodato', className: 'chip blue' },
  comprar: { label: 'Compró headmount', className: 'chip green' },
  propio: { label: 'Headmount propio', className: 'chip' },
};

type RpcResult = { ok: boolean; reason?: string; codigo?: string };

function rpcError(error: { message?: string } | null, fallback: string): Error {
  return new Error(mensajeDeError(error, fallback));
}

async function rpcOrThrow<T>(name: string, args: Record<string, unknown>, fallback: string): Promise<T> {
  const { data, error } = await supabase.rpc(name, args);
  if (error) {
    console.error(`[comodato] ${name}:`, error);
    throw rpcError(error, fallback);
  }
  return data as T;
}

function razonCodigo(reason: string | undefined): string {
  switch (reason) {
    case 'cuenta_no_creada':
      return 'Primero crea la cuenta de Minute.';
    case 'codigo_invalido':
      return 'Ese código no es válido o ya fue usado.';
    case 'no_es_compra':
      return 'Esta solicitud no es de compra de headmount.';
    default:
      return 'No se pudo validar el código.';
  }
}

export function mensajeRazon(reason: string | undefined, fallback: string): string {
  switch (reason) {
    case 'cuenta_no_creada':
      return 'Primero crea la cuenta de Minute.';
    case 'envio_no_aprobado':
      return 'Primero aprueba el envío del headmount.';
    case 'codigo_no_validado':
      return 'Primero valida el código del headmount.';
    case 'tier_invalido':
      return 'Elige un tier válido.';
    default:
      return fallback;
  }
}

export async function fetchComodatoPool(): Promise<ComodatoLead[]> {
  const data = await rpcOrThrow<ComodatoLead[] | null>(
    'onboarding_pool',
    {},
    'No se pudieron cargar las solicitudes',
  );
  return (data || []) as ComodatoLead[];
}

export async function fetchMisLeads(): Promise<MisLead[]> {
  const data = await rpcOrThrow<MisLead[] | null>(
    'onboarding_mis_leads',
    {},
    'No se pudieron cargar tus solicitudes',
  );
  return (data || []) as MisLead[];
}

export async function tomarComodato(leadId: string): Promise<void> {
  await rpcOrThrow('onboarding_tomar', { p_lead_id: leadId }, 'No se pudo tomar la solicitud');
}

/** Datos de entrega que confirma el supervisor por WhatsApp antes de aprobar un comodato. */
export interface DatosEntregaComodato {
  nombre: string;
  cedula: string;
  telefono: string;
  direccion: string;
  estado: string;
  municipio: string;
  parroquia: string;
  oficina_zoom: string;
}

/**
 * Crea (o confirma) la cuenta de Minute del agente desde el backend: usa la
 * clave que el agente escribió en su registro y la organización que corresponde
 * a su camino. Se llama al aprobar, para que el alta no dependa de que un
 * supervisor manipule contraseñas. Nunca lanza: si algo falla, el modal manual
 * de "Crear cuenta de Minute" sigue disponible como respaldo.
 */
export async function asegurarCuentaAgente(leadId: string): Promise<{ ok: boolean; yaExiste: boolean }> {
  if (!supabase) return { ok: false, yaExiste: false };
  try {
    const { data, error } = await supabase.functions.invoke('onboarding-progreso', {
      body: { action: 'asegurar_cuenta', lead_id: leadId },
    });
    if (error) {
      console.warn('asegurar_cuenta:', error.message);
      return { ok: false, yaExiste: false };
    }
    const res = (data || {}) as { ok?: boolean; ya_existe?: boolean; error?: string };
    if (!res.ok && res.error) console.warn('asegurar_cuenta:', res.error);
    return { ok: res.ok === true, yaExiste: Boolean(res.ya_existe) };
  } catch (e) {
    console.warn('asegurar_cuenta:', e);
    return { ok: false, yaExiste: false };
  }
}

export async function aprobarComodato(
  leadId: string,
  shipping: ShippingModeComodato,
  envio: DatosEntregaComodato,
): Promise<void> {
  await rpcOrThrow(
    'onboarding_decidir',
    { p_lead_id: leadId, p_accion: 'aprobar', p_shipping: shipping, p_envio: envio },
    'No se pudo aprobar la solicitud',
  );
  // Aprobación y alta van juntas: el agente entra a la app con su propia clave.
  await asegurarCuentaAgente(leadId);
}

/** Compra: activar sin envío. El código del headmount se valida después. */
export async function aprobarCompra(leadId: string): Promise<void> {
  await rpcOrThrow('onboarding_aprobar_compra', { p_lead_id: leadId }, 'No se pudo activar la solicitud');
  await asegurarCuentaAgente(leadId);
}

export async function descartarComodato(leadId: string): Promise<void> {
  await rpcOrThrow(
    'onboarding_decidir',
    { p_lead_id: leadId, p_accion: 'descartar', p_shipping: null },
    'No se pudo descartar la solicitud',
  );
}

/** Contraseña que el agente escribió en su formulario (para prefijar el modal). */
export async function fetchClaveAgente(leadId: string): Promise<string> {
  const data = await rpcOrThrow<string | null>(
    'onboarding_clave_agente',
    { p_lead_id: leadId },
    'No se pudo leer la contraseña del formulario',
  );
  return data ?? '';
}

export async function fetchMinuteOrgs(): Promise<MinuteOrg[]> {
  const data = await rpcOrThrow<MinuteOrg[] | null>(
    'onboarding_minute_orgs',
    {},
    'No se pudieron cargar las organizaciones de Minute',
  );
  return (data || []) as MinuteOrg[];
}

interface MinuteCreateResponse {
  ok?: boolean;
  status?: string;
  email?: string;
  password?: string;
  error?: string;
}

const MINUTE_OK_STATUS = ['created', 'already_exists', 'joined'];

/**
 * Crea la cuenta de Minute con el código de la organización elegida.
 * Si Minute dice que el correo ya existe, inicia sesión y agrega la organización a la misma cuenta.
 */
export async function crearCuentaMinutePortal(
  email: string,
  password: string,
  org: string,
): Promise<{ email: string; password: string }> {
  if (!supabase) throw new Error('Supabase no está configurado');

  const crear = async (mode: 'direct' | 'direct-login') => {
    const { data, error } = await supabase.functions.invoke('minute-account-create', {
      body: { mode, email, password, code: org },
    });
    if (error) throw new Error(error.message || 'No se pudo contactar Minute');
    return (data || {}) as MinuteCreateResponse;
  };

  let res = await crear('direct');
  const creada = res.ok === true || MINUTE_OK_STATUS.includes(res.status ?? '');
  if (!creada && res.status === 'already_exists') {
    res = await crear('direct-login');
  }
  const exito = res.ok === true || MINUTE_OK_STATUS.includes(res.status ?? '');
  if (!exito) {
    throw new Error(res.error || 'Minute no creó la cuenta. Revisa los datos e intenta de nuevo.');
  }
  return { email: res.email || email, password: res.password || password };
}

export async function registrarMinute(
  leadId: string,
  email: string,
  password: string,
  org: string,
): Promise<void> {
  await rpcOrThrow(
    'onboarding_registrar_minute',
    { p_lead_id: leadId, p_email: email, p_password: password, p_org: org },
    'No se pudo guardar la cuenta de Minute',
  );
}

export async function validarCodigoEquipo(leadId: string, codigo: string): Promise<RpcResult> {
  const data = await rpcOrThrow<RpcResult>(
    'onboarding_validar_codigo_equipo',
    { p_lead_id: leadId, p_codigo: codigo },
    'No se pudo validar el código',
  );
  if (!data?.ok) throw new Error(razonCodigo(data?.reason));
  return data;
}

export async function activarTier(leadId: string, tier: number): Promise<void> {
  const data = await rpcOrThrow<RpcResult>(
    'onboarding_activar_tier',
    { p_lead_id: leadId, p_tier: tier },
    'No se pudo activar al agente',
  );
  if (!data?.ok) throw new Error(mensajeRazon(data?.reason, 'No se pudo activar al agente'));
}

export async function fetchFreelancers(): Promise<FreelancerLead[]> {
  const data = await rpcOrThrow<FreelancerLead[] | null>(
    'onboarding_freelancers',
    {},
    'No se pudieron cargar los freelancers',
  );
  return (data || []) as FreelancerLead[];
}

export async function fetchSupervisores(): Promise<Supervisor[]> {
  const data = await rpcOrThrow<Supervisor[] | null>(
    'onboarding_supervisores',
    {},
    'No se pudieron cargar los supervisores',
  );
  return (data || []) as Supervisor[];
}

export async function asignarSupervisor(leadId: string, supervisorId: string): Promise<void> {
  await rpcOrThrow(
    'onboarding_asignar_supervisor',
    { p_lead_id: leadId, p_supervisor_id: supervisorId },
    'No se pudo asignar el freelancer',
  );
}

export interface CredencialesMinute {
  email: string | null;
  password: string | null;
}

/** Credenciales de Minute ya creadas (supervisor asignado o admin). */
export async function leerCredencialesMinute(leadId: string): Promise<CredencialesMinute | null> {
  const data = await rpcOrThrow<CredencialesMinute[] | CredencialesMinute | null>(
    'onboarding_credenciales',
    { p_lead_id: leadId },
    'No se pudieron leer las credenciales',
  );
  const row = Array.isArray(data) ? data[0] : data;
  return row ?? null;
}

/** Agentes de Mi equipo: true si ya registraron su Binance ID (datos de pago). */
export async function fetchPagosEquipo(): Promise<Record<string, boolean>> {
  const data = await rpcOrThrow<{ lead_id: string; tiene_pago: boolean }[] | null>(
    'onboarding_pagos_equipo',
    {},
    'No se pudo revisar los datos de pago',
  );
  return Object.fromEntries((data || []).map((r) => [r.lead_id, Boolean(r.tiene_pago)]));
}
/** Enlace de WhatsApp para numeros venezolanos (0412. -> 58412.). */
export function whatsappUrl(telefono: string): string {
  const digitos = telefono.replace(/\D/g, '');
  const internacional = digitos.startsWith('0') ? `58${digitos.slice(1)}` : digitos;
  return `https://wa.me/${internacional}`;
}
