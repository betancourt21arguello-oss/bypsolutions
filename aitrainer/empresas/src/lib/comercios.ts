import { supabase } from "../supabase";
import type { CuentaCalidad, EmpresaDashboard, FeedbackCalidad, FeedbackDetalle, PersonaEmpresa } from "../types";

const numberValue = (value: unknown): number => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

const nullableNumber = (value: unknown): number | null => {
  if (value == null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

const textValue = (value: unknown): string | null =>
  value == null || value === "" ? null : String(value);

const rows = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);

const parsePersona = (value: Record<string, unknown>): PersonaEmpresa => ({
  nombre: String(value.nombre ?? "Sin nombre"),
  horas_producidas_14d: numberValue(value.horas_producidas_14d),
  horas_aprobadas_14d: numberValue(value.horas_aprobadas_14d),
});

const parseCuenta = (value: Record<string, unknown>): CuentaCalidad => ({
  etiqueta: textValue(value.etiqueta),
  es_actual: Boolean(value.es_actual),
  estado: textValue(value.estado),
  horas_subidas: nullableNumber(value.horas_subidas),
  horas_aceptadas: nullableNumber(value.horas_aceptadas),
  horas_pendientes: nullableNumber(value.horas_pendientes),
  horas_rechazadas: nullableNumber(value.horas_rechazadas),
  porcentaje_rechazado: textValue(value.porcentaje_rechazado),
  rechazos_14d: nullableNumber(value.rechazos_14d),
  ultima_actividad: textValue(value.ultima_actividad),
});

const parseFeedbackDetalle = (value: Record<string, unknown>): FeedbackDetalle => ({
  titulo: textValue(value.titulo),
  lo_que_pide_cliente: textValue(value.lo_que_pide_cliente),
});

const parseFeedback = (value: Record<string, unknown>): FeedbackCalidad => ({
  data_id: String(value.data_id ?? ""),
  nombre: String(value.nombre ?? "Sin nombre"),
  categoria: textValue(value.categoria),
  feedback_titulo: textValue(value.feedback_titulo),
  lo_que_pide_cliente: textValue(value.lo_que_pide_cliente),
  feedback_detalles: rows<Record<string, unknown>>(value.feedback_detalles).map(parseFeedbackDetalle),
  aviso_cliente: textValue(value.aviso_cliente),
  detalle_mejora: textValue(value.detalle_mejora),
  tendencia: textValue(value.tendencia),
  avisos_numero: nullableNumber(value.avisos_numero),
  avisos_limite: nullableNumber(value.avisos_limite),
  aviso_expira: textValue(value.aviso_expira),
  actualizado_at: textValue(value.actualizado_at),
  cuentas: rows<Record<string, unknown>>(value.cuentas).map(parseCuenta),
});

export async function fetchEmpresasDashboard(): Promise<EmpresaDashboard[]> {
  if (!supabase) throw new Error("Faltan VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en .env");

  const { data, error } = await supabase.rpc("get_empresas_ranking_calidad");
  if (error) throw error;

  return rows<Record<string, unknown>>(data).map((row) => ({
    empresa_id: textValue(row.empresa_id),
    empresa: String(row.empresa ?? "Sin empresa"),
    agentes: numberValue(row.agentes),
    horas_producidas_14d: numberValue(row.horas_producidas_14d),
    horas_aprobadas_14d: numberValue(row.horas_aprobadas_14d),
    personas: rows<Record<string, unknown>>(row.personas).map(parsePersona),
    feedback: rows<Record<string, unknown>>(row.feedback).map(parseFeedback),
  }));
}
