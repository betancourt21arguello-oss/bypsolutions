import { supabase } from "../supabase";
import type { EmpresaEodRow } from "../types";

const VE_TZ = "America/Caracas";

/** Fecha YYYY-MM-DD en la zona de Venezuela. */
export function fechaVE(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: VE_TZ,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

/** Suma dias a una fecha YYYY-MM-DD (sin cruzar husos). */
export function addDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

/** 0 = domingo ... 6 = sabado. */
export function diaSemana(ymd: string): number {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12, 0, 0)).getUTCDay();
}

/** Domingo (inicio de semana) de la fecha indicada. */
export function domingoDe(ymd: string): string {
  return addDays(ymd, -diaSemana(ymd));
}

export async function fetchEmpresasEod(
  desde: string,
  hasta: string,
): Promise<EmpresaEodRow[]> {
  if (!supabase) {
    throw new Error("Faltan VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en .env");
  }
  const { data, error } = await supabase.rpc("get_empresas_eod", {
    p_desde: desde,
    p_hasta: hasta,
  });
  if (error) throw error;
  return Array.isArray(data) ? (data as EmpresaEodRow[]) : [];
}

export const num = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

export const horas = new Intl.NumberFormat("es-VE", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

export const formatoHoras = (value: number | null | undefined): string =>
  `${horas.format(num(value))} h`;

export const formatoUsd = (value: number): string =>
  new Intl.NumberFormat("es-VE", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);
