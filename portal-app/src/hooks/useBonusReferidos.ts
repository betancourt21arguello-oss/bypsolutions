/**
 * Bono por referidos del supervisor: una fila por EMPRESA referida.
 *
 * Fuente: RPC `get_bonus_referidos` (migracion 20261024000002), restringida a
 * `authenticated`. Las horas son las del MES en curso, deducidas por
 * (asesor, fecha, medida); el bono es $0.70/h cuando la empresa supera 51 h.
 *
 * Degrada a lista vacia si la RPC todavia no esta aplicada: el portal sigue
 * funcionando aunque la migracion no se haya corrido.
 */
import { useCallback, useEffect, useState } from "react";
import { supabase } from "./useSupabaseAuth";

export interface BonusReferido {
  leadId: number | null;
  businessName: string | null;
  ownerName: string | null;
  referrer: string | null;
  empresa: string | null;
  empresaId: string | null;
  agentes: number;
  horasMes: number;
  umbralHoras: number;
  tarifaBono: number;
  califica: boolean;
  faltanUmbral: number;
  bonoUsd: number;
  via: string | null;
  aviso: string | null;
}

const num = (v: unknown): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};

function normalizar(data: unknown): BonusReferido[] {
  if (!Array.isArray(data)) return [];
  return (data as any[]).map((r) => ({
    leadId: r.lead_id == null ? null : Number(r.lead_id),
    businessName: r.business_name ?? null,
    ownerName: r.owner_name ?? null,
    referrer: r.referrer ?? null,
    empresa: r.empresa ?? null,
    empresaId: r.empresa_id ?? null,
    agentes: num(r.agentes),
    horasMes: num(r.horas_mes),
    umbralHoras: num(r.umbral_horas),
    tarifaBono: num(r.tarifa_bono),
    califica: Boolean(r.califica),
    faltanUmbral: num(r.faltan_umbral),
    bonoUsd: num(r.bono_usd),
    via: r.via ?? null,
    aviso: r.aviso ?? null,
  }));
}

/** `mes`: YYYY-MM-01 de un mes cerrado; null = mes en curso. */
export function useBonusReferidos(recruiterId: string | undefined, mes: string | null = null) {
  const [rows, setRows] = useState<BonusReferido[]>([]);
  const [loading, setLoading] = useState(true);
  const [ok, setOk] = useState(false);

  const reload = useCallback(async () => {
    if (!recruiterId || !recruiterId.trim()) {
      setRows([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc("get_bonus_referidos", {
        p_supervisor_id: recruiterId.trim(),
        p_mes: mes,
      });
      if (error) {
        console.warn("[bonos] get_bonus_referidos no disponible:", error.message);
        setRows([]);
        setOk(false);
        return;
      }
      setRows(normalizar(data));
      setOk(true);
    } catch (e) {
      console.warn("[bonos] no se pudo leer el bono de referidos:", e);
      setRows([]);
      setOk(false);
    } finally {
      setLoading(false);
    }
  }, [recruiterId, mes]);

  useEffect(() => {
    reload();
  }, [reload]);

  return { rows, loading, ok, reload };
}
