/**
 * comodatoPool.ts
 * ===
 * Solicitudes de headmount en comodato (onboarding_leads, flujo del registro
 * de aitrainer). Todo pasa por RPC: la tabla no es accesible directo.
 *
 *   Pool          -> revision sin supervisor (onboarding_tomar la asigna)
 *   Onboarding    -> revision con supervisor (entrevista)
 *   Aprobado      -> onboarding_decidir('aprobar', cobro_destino | envio_pagado)
 *   Descartado    -> onboarding_decidir('descartar')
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

export const SHIPPING_COMODATO_LABEL: Record<ShippingModeComodato, string> = {
  cobro_destino: 'Enviar cobro a destino (se paga al recibir)',
  envio_pagado: 'Envío pagado al enviar',
};

export async function fetchComodatoPool(): Promise<ComodatoLead[]> {
  const { data, error } = await supabase.rpc('onboarding_pool');
  if (error) {
    console.error('[comodato] onboarding_pool:', error);
    throw new Error(mensajeDeError(error, 'No se pudieron cargar las solicitudes de comodato'));
  }
  return (data || []) as ComodatoLead[];
}

export async function tomarComodato(leadId: string): Promise<void> {
  const { error } = await supabase.rpc('onboarding_tomar', { p_lead_id: leadId });
  if (error) {
    console.error('[comodato] onboarding_tomar:', error);
    throw new Error(mensajeDeError(error, 'No se pudo tomar la solicitud'));
  }
}

/** Datos de entrega que confirma el supervisor por WhatsApp antes de aprobar. */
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

export async function aprobarComodato(
  leadId: string,
  shipping: ShippingModeComodato,
  envio: DatosEntregaComodato
): Promise<void> {
  const { error } = await supabase.rpc('onboarding_decidir', {
    p_lead_id: leadId,
    p_accion: 'aprobar',
    p_shipping: shipping,
    p_envio: envio,
  });
  if (error) {
    console.error('[comodato] onboarding_decidir aprobar:', error);
    throw new Error(mensajeDeError(error, 'No se pudo aprobar la solicitud'));
  }
}

export async function descartarComodato(leadId: string): Promise<void> {
  const { error } = await supabase.rpc('onboarding_decidir', {
    p_lead_id: leadId,
    p_accion: 'descartar',
    p_shipping: null,
  });
  if (error) {
    console.error('[comodato] onboarding_decidir descartar:', error);
    throw new Error(mensajeDeError(error, 'No se pudo descartar la solicitud'));
  }
}

/** Enlace de WhatsApp para numeros venezolanos (0412… -> 58412…). */
export function whatsappUrl(telefono: string): string {
  const digitos = telefono.replace(/\D/g, '');
  const internacional = digitos.startsWith('0') ? `58${digitos.slice(1)}` : digitos;
  return `https://wa.me/${internacional}`;
}
