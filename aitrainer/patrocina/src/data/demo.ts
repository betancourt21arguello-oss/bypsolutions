/**
 * Datos de EJEMPLO para la vista previa del panel.
 *
 * La forma replica las columnas de la vista SQL `v_dashboard_inversionista`
 * más la serie diaria que sale de `eod_minute_residencial`, para que baste con
 * sustituir `buildDemoFleet` por la consulta real a Supabase.
 */
export type EstadoLogistico =
  'en_preparacion' | 'comodato_firmado' | 'asignado' | 'en_produccion' | 'liquidacion_solicitada' | 'liquidado';

export type DemoDevice = {
  equipo_id: string;
  codigo_equipo: string;
  imei: string; // enmascarado
  estado_logistico: EstadoLogistico;
  agente_alias: string;
  valor_inversion: number;
  tarifa_hora: number;
  /** Horas aprobadas por día del mes (índice 0 = día 1) */
  horas_diarias: number[];
};

/** Serie determinista: mismas cifras en cada visita, con descanso los domingos del mes en curso. */
function dailySeries(seed: number, base: number, days: number, firstWeekday: number) {
  let s = seed;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: days }, (_, i) => {
    const r = rnd();
    if ((firstWeekday + i) % 7 === 0) return 0;
    return Math.round((base + (r - 0.5) * 2.6) * 10) / 10;
  });
}

export function buildDemoFleet(daysInMonth: number, firstWeekday: number): DemoDevice[] {
  return [
    {
      equipo_id: 'demo-001',
      codigo_equipo: 'BYP-IP12-001',
      imei: '****4829',
      estado_logistico: 'en_produccion',
      agente_alias: 'María G.',
      valor_inversion: 200,
      tarifa_hora: 0.3,
      horas_diarias: dailySeries(11, 5.4, daysInMonth, firstWeekday),
    },
    {
      equipo_id: 'demo-002',
      codigo_equipo: 'BYP-IP12-002',
      imei: '****8492',
      estado_logistico: 'en_produccion',
      agente_alias: 'José R.',
      valor_inversion: 200,
      tarifa_hora: 0.3,
      horas_diarias: dailySeries(29, 4.5, daysInMonth, firstWeekday),
    },
    {
      equipo_id: 'demo-003',
      codigo_equipo: 'BYP-IP12-003',
      imei: '****1375',
      estado_logistico: 'en_preparacion',
      agente_alias: 'Ana P.',
      valor_inversion: 200,
      tarifa_hora: 0.3,
      horas_diarias: [],
    },
  ];
}
