/**
 * onboarding.ts
 * ===
 * Seccion "Onboarding" del portal: lo que falta despues de que la persona
 * termina /aitrainer/apply y queda registrada en EmpowerLink.
 *
 *   1. Firma y capacitacion: el estado lo trae `equipo_empowerlink.flag`
 *      (lo escribe el proceso de EmpowerLink; el portal NO lo modifica).
 *   2. Aprobar: el supervisor decide que se hace con el headmount
 *      (rpc_onboarding_decidir).
 *   3. Eliminar: la persona deja de salir en el portal
 *      (rpc_onboarding_eliminar -> equipo_empowerlink.inactivados).
 *   4. Generar cuenta: crea la cuenta de Minute del recluta (Edge Function
 *      tier1-minute, accion "create_for_recruit").
 */

import { supabase } from './supabaseClient';

export type HeadmountDecision = 'enviar' | 'vender' | 'propio';
export type ShippingMode = 'cobro_destino' | 'envio_pagado';

export interface OnboardingRow {
  nombre: string;
  flag: string | null;
  participante_id: string | null;
  recruit_id: string | null;
  email: string | null;
  id_number: string | null;
  whatsapp: string | null;
  address: string | null;
  estado: string | null;
  municipio: string | null;
  parroquia: string | null;
  zoom_office: string | null;
  origen: string | null;
  inactivados: boolean;
  contrato_firmado_at: string | null;
  decision: HeadmountDecision | null;
  shipping_mode: ShippingMode | null;
  decided_at: string | null;
  minute_status: string | null;
  minute_email: string | null;
  minute_created_at: string | null;
  minute_error: string | null;
}

/**
 * El flag es texto libre. Se busca la palabra, no una frase exacta, para que
 * no se rompa si EmpowerLink cambia el resto del texto ("falta firma",
 * "Falta firma del anexo", "sin capacitacion", ...).
 */
function flagNormalizado(flag: string | null | undefined): string {
  return (flag || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function faltaFirma(flag: string | null | undefined): boolean {
  const f = flagNormalizado(flag);
  if (!f) return false;
  // "sin firma" / "falta firma" / "en firma" -> pendiente.
  // "firma lista" / "firmado" no se usan hoy, pero si aparecen no deben
  // marcar pendiente.
  if (/firmad[oa]|firma\s+(ok|lista|completa)/.test(f)) return false;
  return f.includes('firma');
}

export function faltaCapacitacion(flag: string | null | undefined): boolean {
  const f = flagNormalizado(flag);
  if (!f) return false;
  if (/capacitacion\s+(ok|lista|completa|hecha)/.test(f)) return false;
  return f.includes('capacitaci');
}

export const DECISION_LABEL: Record<HeadmountDecision, string> = {
  enviar: 'Enviar headmount (comodato)',
  vender: 'Vender headmount',
  propio: 'Ya tiene headmount',
};

export const SHIPPING_LABEL: Record<ShippingMode, string> = {
  cobro_destino: 'Enviar cobro a destino (se paga al recibir)',
  envio_pagado: 'Enviar con gasto de envío pago (se paga al enviar)',
};

/** Lee el pipeline del equipo del supervisor. */
export async function fetchOnboarding(supervisorId: string): Promise<OnboardingRow[]> {
  if (!supabase) return [];

  const { data, error } = await supabase.rpc('get_onboarding_equipo', {
    p_supervisor_id: supervisorId,
  });

  if (error) {
    console.error('[onboarding] get_onboarding_equipo:', error);
    throw new Error(error.message || 'No se pudo cargar el onboarding');
  }

  return (data || []) as OnboardingRow[];
}

export interface OnboardingActionResult {
  ok: boolean;
  error?: string;
}

/** Datos de entrega que confirma el supervisor (se guardan en el envío). */
export interface DatosEnvio {
  nombre: string;
  cedula: string;
  telefono: string;
  direccion: string;
  estado: string;
  municipio: string;
  parroquia: string;
  oficina_zoom: string;
}

/** Registra la decision de headmount del supervisor. */
export async function decidirHeadmount(
  recruitId: string,
  decision: HeadmountDecision,
  shippingMode: ShippingMode | null = null,
  envio?: DatosEnvio
): Promise<OnboardingActionResult> {
  if (!supabase) return { ok: false, error: 'Supabase no esta configurado' };

  const { error } = await supabase.rpc('rpc_onboarding_decidir', {
    p_recruit_id: recruitId,
    p_decision: decision,
    p_shipping_mode: shippingMode,
    ...(envio ? { p_envio: envio } : {}),
  });

  if (error) {
    console.error('[onboarding] rpc_onboarding_decidir:', error);
    return { ok: false, error: error.message || 'No se pudo guardar la decision' };
  }
  return { ok: true };
}

/** Inhabilita a la persona para que deje de salir en el portal. */
export async function eliminarOnboarding(
  recruitId: string
): Promise<OnboardingActionResult> {
  if (!supabase) return { ok: false, error: 'Supabase no esta configurado' };

  const { error } = await supabase.rpc('rpc_onboarding_eliminar', {
    p_recruit_id: recruitId,
  });

  if (error) {
    console.error('[onboarding] rpc_onboarding_eliminar:', error);
    return { ok: false, error: error.message || 'No se pudo eliminar' };
  }
  return { ok: true };
}

export interface MinuteAccountResult {
  ok: boolean;
  status?: string;
  email?: string;
  password?: string;
  note?: string;
  error?: string;
}

/** Crea la cuenta de Minute del recluta (Edge Function tier1-minute). */
export async function generarCuentaMinute(recruitId: string): Promise<MinuteAccountResult> {
  if (!supabase) return { ok: false, error: 'Supabase no esta configurado' };

  const { data, error } = await supabase.functions.invoke('tier1-minute', {
    body: { action: 'create_for_recruit', recruit_id: recruitId },
  });

  if (error) {
    console.error('[onboarding] tier1-minute:', error);
    return { ok: false, error: error.message || 'No se pudo crear la cuenta de Minute' };
  }

  const payload = (data || {}) as MinuteAccountResult;
  if (payload.ok === false) {
    return { ok: false, status: payload.status, error: payload.error || 'Minute rechazo la creacion' };
  }
  return {
    ok: true,
    status: payload.status,
    email: payload.email,
    password: payload.password,
    note: payload.note,
  };
}

export interface MinuteCredentials {
  ok: boolean;
  email?: string | null;
  password?: string | null;
  reason?: string;
}

/** Lee las credenciales de Minute ya creadas (solo supervisor/admin). */
export async function leerCredencialesMinute(
  recruitId: string
): Promise<MinuteCredentials> {
  if (!supabase) return { ok: false, reason: 'Supabase no esta configurado' };

  const { data, error } = await supabase.rpc('tier1_minute_credentials', {
    p_recruit_id: recruitId,
  });

  if (error) {
    console.error('[onboarding] tier1_minute_credentials:', error);
    return { ok: false, reason: error.message };
  }

  const row = Array.isArray(data) ? data[0] : data;
  return (row as MinuteCredentials) ?? { ok: false, reason: 'sin_respuesta' };
}
