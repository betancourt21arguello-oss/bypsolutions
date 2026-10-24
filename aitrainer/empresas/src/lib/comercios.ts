/**
 * Datos del podio de comercios agrupados por EMPRESA.
 *
 * Fuente: RPC `get_empresas_podio` (migracion 20261024000002). Una fila por
 * empresa productiva con:
 *   - horas del MES deducidas por (asesor, fecha, medida) — no `total_horas`,
 *     que es una ventana de 14 dias y sumarla infla el total;
 *   - USD a la tarifa de empresa ($3/h);
 *   - desglose por asesor en `detalle`;
 *   - bono del referrer a $0.70/h cuando la empresa supera 51 h.
 */
import { supabase } from "../supabase";

export interface EmpresaDetalleAsesor {
  nombre: string;
  agente_id: string | null;
  horas_mes: number;
  usd: number;
}

export interface EmpresaPodio {
  empresa_id: string;
  empresa: string;
  agentes: number;
  horas_mes: number;
  usd_horas: number;
  horas_14d: number;
  lead_id: number | null;
  business_name: string | null;
  owner_name: string | null;
  referrer: string | null;
  destino_tipo: "agente_podio" | "supervisor" | "sin_resolver" | null;
  via: string | null;
  supervisor_id: string | null;
  supervisor_alias: string | null;
  supervisor_nombre: string | null;
  umbral_horas: number;
  tarifa_bono: number;
  bono_califica: boolean;
  faltan_umbral: number;
  bono_usd: number;
  detalle: EmpresaDetalleAsesor[];
}

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

export async function fetchEmpresasPodio(): Promise<EmpresaPodio[]> {
  if (!supabase) throw new Error("Faltan VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en .env");

  const { data, error } = await supabase.rpc("get_empresas_podio", {
    p_supervisor_id: null,
    p_mes: null,
  });
  if (error) throw error;

  return ((data || []) as any[]).map((r) => ({
    empresa_id: String(r.empresa_id ?? ""),
    empresa: String(r.empresa ?? "Sin empresa"),
    agentes: num(r.agentes),
    horas_mes: num(r.horas_mes),
    usd_horas: num(r.usd_horas),
    horas_14d: num(r.horas_14d),
    lead_id: r.lead_id == null ? null : Number(r.lead_id),
    business_name: r.business_name ?? null,
    owner_name: r.owner_name ?? null,
    referrer: r.referrer ?? null,
    destino_tipo: r.destino_tipo ?? null,
    via: r.via ?? null,
    supervisor_id: r.supervisor_id ?? null,
    supervisor_alias: r.supervisor_alias ?? null,
    supervisor_nombre: r.supervisor_nombre ?? null,
    umbral_horas: num(r.umbral_horas),
    tarifa_bono: num(r.tarifa_bono),
    bono_califica: Boolean(r.bono_califica),
    faltan_umbral: num(r.faltan_umbral),
    bono_usd: num(r.bono_usd),
    detalle: Array.isArray(r.detalle)
      ? (r.detalle as any[]).map((d) => ({
          nombre: String(d.nombre ?? ""),
          agente_id: d.agente_id ?? null,
          horas_mes: num(d.horas_mes),
          usd: num(d.usd),
        }))
      : [],
  }));
}
