/**
 * envios.ts · envíos de headmount (public.headmount_envios)
 * ===
 * La tabla no es accesible directamente: todo pasa por rpc_envios_list y
 * rpc_envio_actualizar (admin: todos los envíos; supervisor: su equipo).
 */
import { useEffect, useState } from 'react';
import { supabase } from './supabaseClient';
import { mensajeDeError } from './utils';
import type { ShippingMode } from './onboarding';

export type EnvioEstatus = 'pendiente' | 'enviado' | 'entregado' | 'cancelado';

export interface Envio {
  id: string;
  recruit_id: string;
  estatus: EnvioEstatus;
  shipping_mode: ShippingMode;
  nombre: string;
  cedula: string;
  telefono: string;
  direccion: string;
  estado: string;
  municipio: string;
  parroquia: string;
  oficina_zoom: string;
  guia: string;
  link_tracking: string;
  guia_pdf: string;
  estatus_pago: '' | 'pendiente' | 'pagado';
  fecha_envio: string | null;
  comentario: string;
  solicitado_at: string;
  entregado_at: string | null;
  aviso_pendiente: string | null;
  aviso_enviado_at: string | null;
  aviso_error: string | null;
  supervisor: string;
}

export type EnvioCambios = Partial<
  Pick<
    Envio,
    | 'estatus'
    | 'shipping_mode'
    | 'nombre'
    | 'cedula'
    | 'telefono'
    | 'direccion'
    | 'estado'
    | 'municipio'
    | 'parroquia'
    | 'oficina_zoom'
    | 'guia'
    | 'link_tracking'
    | 'guia_pdf'
    | 'estatus_pago'
    | 'comentario'
  >
> & { fecha_envio?: string; avisar?: boolean };

const EVENTO_CAMBIO = 'byp:envios';

/** Avisa al contador del menú (y a quien escuche) que hay envíos nuevos. */
export function anunciarCambioEnvios(): void {
  window.dispatchEvent(new Event(EVENTO_CAMBIO));
}

export async function fetchEnvios(): Promise<Envio[]> {
  const { data, error } = await supabase.rpc('rpc_envios_list');
  if (error) {
    console.error('[envios] rpc_envios_list:', error);
    throw new Error(mensajeDeError(error, 'No se pudieron cargar los envíos'));
  }
  return (data || []) as Envio[];
}

export async function actualizarEnvio(id: string, cambios: EnvioCambios): Promise<void> {
  const { error } = await supabase.rpc('rpc_envio_actualizar', { p_id: id, p_cambios: cambios });
  if (error) {
    console.error('[envios] rpc_envio_actualizar:', error);
    throw new Error(mensajeDeError(error, 'No se pudo guardar el envío'));
  }
  anunciarCambioEnvios();
}

/** Link de seguimiento: el guardado o, si solo hay guía, el de ZOOM. */
export function linkSeguimiento(envio: Pick<Envio, 'guia' | 'link_tracking'>): string {
  if (envio.link_tracking) return envio.link_tracking;
  return envio.guia
    ? `https://zoom.red/tracking-de-envios-personas/?nro-guia=${encodeURIComponent(envio.guia)}`
    : '';
}

/**
 * Envíos pendientes para el contador del menú. Se refresca al cambiar algo,
 * al volver a la pestaña y cada minuto.
 */
export function usePendientesEnvios(activo: boolean): number {
  const [pendientes, setPendientes] = useState(0);

  useEffect(() => {
    if (!activo) {
      setPendientes(0);
      return;
    }
    let vivo = true;
    const cargar = () => {
      void fetchEnvios()
        .then((lista) => {
          if (vivo) setPendientes(lista.filter((e) => e.estatus === 'pendiente').length);
        })
        .catch(() => {});
    };
    cargar();
    const intervalo = window.setInterval(() => {
      if (document.visibilityState === 'visible') cargar();
    }, 60_000);
    window.addEventListener(EVENTO_CAMBIO, cargar);
    window.addEventListener('focus', cargar);
    return () => {
      vivo = false;
      window.clearInterval(intervalo);
      window.removeEventListener(EVENTO_CAMBIO, cargar);
      window.removeEventListener('focus', cargar);
    };
  }, [activo]);

  return pendientes;
}
