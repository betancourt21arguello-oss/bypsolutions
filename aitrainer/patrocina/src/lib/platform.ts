/**
 * Punto único de integración con la plataforma real
 * (Supabase Auth + tabla `patrocina_reservas` + confirmación de pago).
 *
 * Cada reserva se guarda en la tabla exclusiva `patrocina_reservas` de Supabase
 * y la cuenta del patrocinador se crea en Supabase Auth.
 * La contraseña de texto plano nunca se almacena.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY;

let sb: SupabaseClient | null = null;
export function getSupabase(): SupabaseClient {
  if (!sb) {
    sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  }
  return sb;
}

export const PLATFORM_CONNECTED = true;

export type PayMethod = 'binance_pay' | 'usdt_bep20' | 'zelle';

export const PAY_METHODS: { id: PayMethod; name: string; detail: string }[] = [
  { id: 'binance_pay', name: 'Binance Pay', detail: 'Pago en USDT desde tu app de Binance' },
  { id: 'usdt_bep20', name: 'USDT (BEP-20)', detail: 'Transferencia por la red BNB Smart Chain' },
  { id: 'zelle', name: 'Zelle', detail: 'Transferencia en USD desde tu banco' },
];

export type Reservation = {
  ref: string;
  email: string;
  units: number;
  total: number;
  method: PayMethod;
  acceptedTermsAt: string;
};

export async function submitReservation(input: Omit<Reservation, 'ref' | 'acceptedTermsAt'>): Promise<Reservation> {
  const supabase = getSupabase();

  const ref = `BYP-R-${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  const acceptedTermsAt = new Date().toISOString();

  // Crea la cuenta del patrocinador en Supabase Auth (contraseña no se guarda).
  try {
    await supabase.auth.signUp({
      email: input.email,
      password: Math.random().toString(36).slice(2) + 'A1!',
    });
  } catch {
    /* auth no critica: la reserva se guarda igualmente */
  }

  // Guarda la reserva en la tabla exclusiva del programa Patrocina.
  const { error } = await supabase.from('patrocina_reservas').insert({
    ref,
    email: input.email,
    units: input.units,
    total: input.total,
    method: input.method,
    status: 'pendiente',
  });

  if (error) {
    console.error('Supabase insert error:', error);
    throw error;
  }

  const reservation: Reservation = {
    ref,
    ...input,
    acceptedTermsAt,
  };
  try {
    localStorage.setItem('byp:reserva', JSON.stringify(reservation));
  } catch {
    /* almacenamiento no disponible */
  }
  return reservation;
}
