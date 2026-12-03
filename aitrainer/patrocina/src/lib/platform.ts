/**
 * Punto único de integración con la plataforma real
 * (Supabase Auth + tabla `inversionistas_equipos` + confirmación de pago).
 *
 * Mientras PLATFORM_CONNECTED sea false:
 *  - la reserva solo se guarda en este navegador (localStorage),
 *  - no se crea ninguna cuenta ni se cobra nada,
 *  - la interfaz lo indica con la etiqueta "Vista previa".
 * La contraseña nunca se almacena.
 *
 * Para conectar: reemplaza el cuerpo de `submitReservation` por el alta en Supabase
 * (auth.signUp + insert con estado_logistico = 'en_preparacion') y cambia la bandera a true.
 */
export const PLATFORM_CONNECTED = false;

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

export function submitReservation(input: Omit<Reservation, 'ref' | 'acceptedTermsAt'>): Reservation {
  const reservation: Reservation = {
    ...input,
    ref: `BYP-R-${Math.random().toString(36).slice(2, 7).toUpperCase()}`,
    acceptedTermsAt: new Date().toISOString(),
  };
  try {
    localStorage.setItem('byp:reserva', JSON.stringify(reservation));
  } catch {
    /* almacenamiento no disponible: la vista previa sigue funcionando */
  }
  return reservation;
}
