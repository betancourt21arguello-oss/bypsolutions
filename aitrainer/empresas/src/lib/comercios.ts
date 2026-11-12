import { supabase } from "../supabase";
import type { ComercioRow, EmpresaResumen, Periodo } from "../types";

const numberValue = (value: unknown): number => {
  const number = Number(value);
  return Number.isFinite(number) ? number : 0;
};

const textValue = (value: unknown): string | null =>
  value == null || value === "" ? null : String(value);

const rows = <T>(value: unknown): T[] => (Array.isArray(value) ? (value as T[]) : []);

const COLS =
  "fecha,nombre,vista,medida,horas_del_dia,horas_por_dia,frente_al_resto,clasificacion,empresa,empresa_id,agente_id,total_horas,promedio_14d,mejor_dia_horas,mejor_dia_fecha,dias_con_produccion,periodo_dias,periodo_total_horas";

const parseComercioRow = (
  value: Record<string, unknown>,
  supervisores: Map<string, { id: string | null; nombre: string | null }>,
): ComercioRow => {
  const sup = supervisores.get(String(value.nombre ?? "")) || {
    id: null,
    nombre: null,
  };

  return {
    fecha: String(value.fecha ?? ""),
    nombre: String(value.nombre ?? ""),
    vista: (textValue(value.vista) as "directo" | "empresa") ?? "directo",
    medida: (textValue(value.medida) as "prod" | "apr") ?? "prod",
    horas_del_dia: numberValue(value.horas_del_dia),
    horas_por_dia: textValue(value.horas_por_dia),
    frente_al_resto: textValue(value.frente_al_resto),
    clasificacion: textValue(value.clasificacion),
    empresa: textValue(value.empresa),
    empresa_id: textValue(value.empresa_id),
    total_horas: numberValue(value.total_horas),
    promedio_14d: numberValue(value.promedio_14d),
    mejor_dia_horas: numberValue(value.mejor_dia_horas),
    mejor_dia_fecha: textValue(value.mejor_dia_fecha),
    dias_con_produccion: numberValue(value.dias_con_produccion),
    periodo_dias: numberValue(value.periodo_dias),
    periodo_total_horas: numberValue(value.periodo_total_horas),
    agente_id: textValue(value.agente_id),
    supervisor_id: sup.id,
    supervisor_nombre: sup.nombre,
  };
};

export function periodos(diarios: ComercioRow[]): Periodo[] {
  const vistos = new Set<string>();
  for (const f of diarios) {
    const k = (f.fecha || "").slice(0, 7);
    if (k) vistos.add(k);
  }
  const hoy = new Date().toISOString().slice(0, 7);
  const out: Periodo[] = [{ v: "mes", t: "Este mes" }];
  const NOM = [
    "enero", "febrero", "marzo", "abril", "mayo", "junio",
    "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
  ];
  for (const k of [...vistos].sort().reverse()) {
    if (k !== hoy) {
      const [y, m] = k.split("-");
      const mi = NOM[Number(m) - 1];
      out.push({ v: k, t: mi ? `${mi} de ${y}` : k });
    }
  }
  out.push({ v: "60d", t: "Ultimos 60 dias" });
  out.push({ v: "todo", t: "Todo el periodo" });
  return out;
}

export function filtra(diarios: ComercioRow[], per: string): ComercioRow[] {
  if (per === "todo") return [...diarios];
  if (per === "60d") {
    const lim = new Date();
    lim.setHours(0, 0, 0, 0);
    lim.setDate(lim.getDate() - 59);
    const limK = lim.toISOString().slice(0, 10);
    return diarios.filter((f) => (f.fecha || "") >= limK);
  }
  const clave = per === "mes" ? new Date().toISOString().slice(0, 7) : per;
  return diarios.filter((f) => (f.fecha || "").slice(0, 7) === clave);
}

export function resumenDesdeRaw(rows: ComercioRow[]): EmpresaResumen[] {
  const byEmpresa = new Map<string, EmpresaResumen>();
  for (const row of rows) {
    const key = row.empresa || row.nombre;
    if (!byEmpresa.has(key)) {
      byEmpresa.set(key, {
        empresa: key,
        empresa_id: row.empresa_id || null,
        supervisor_id: row.supervisor_id || null,
        supervisor_nombre: row.supervisor_nombre || null,
        referido_id: row.agente_id || null,
        referido_nombre: null,
        producidas: 0,
        aprobadas: 0,
        personas: 0,
        filas: [],
      });
    }
    const emp = byEmpresa.get(key)!;
    emp.filas.push(row);
    if (row.medida === "prod") emp.producidas += row.horas_del_dia;
    if (row.medida === "apr") emp.aprobadas += row.horas_del_dia;
  }

  for (const emp of byEmpresa.values()) {
    emp.personas = new Set(emp.filas.map((f) => f.nombre)).size;
  }

  return [...byEmpresa.values()].sort((a, b) => b.producidas - a.producidas);
}

export async function fetchComerciosRaw(): Promise<ComercioRow[]> {
  if (!supabase) throw new Error("Faltan VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en .env");

  const [comerciosRes, asignadoRes] = await Promise.all([
    supabase.from("podio_comercios").select(COLS).order("fecha", { ascending: false }),
    supabase
      .from("podio_comercios_asignado")
      .select("nombre_comercio, supervisor_id, supervisor_nombre"),
  ]);

  if (comerciosRes.error) throw comerciosRes.error;
  if (asignadoRes.error) throw asignadoRes.error;

  const supervisores = new Map<
    string,
    { id: string | null; nombre: string | null }
  >();
  for (const a of rows<Record<string, unknown>>(asignadoRes.data ?? [])) {
    const nombre = String(a.nombre_comercio ?? "");
    if (!nombre) continue;
    supervisores.set(nombre, {
      id: textValue(a.supervisor_id),
      nombre: textValue(a.supervisor_nombre),
    });
  }

  return rows<Record<string, unknown>>(comerciosRes.data ?? []).map((v) =>
    parseComercioRow(v, supervisores),
  );
}

export const round2 = (x: number): number => Math.round(x * 100) / 100;

export type { ComercioRow, EmpresaResumen } from "../types";
export type { Periodo };
