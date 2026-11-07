import { useState, useEffect, useCallback } from "react";
import { fetchGlobalSettings, updateGlobalSettings, fetchMetrics } from "@/lib/supabase";

export interface GlobalSettings {
  id: number;
  total_spots: number;
  updated_at: string;
}

export interface GlobalSettingsState {
  settings: GlobalSettings | null;
  loading: boolean;
  error: string | null;
  updateTotalSpots: (totalSpots: number) => Promise<{ ok: boolean; error?: string }>;
  refetch: () => Promise<void>;
}

export function useGlobalSettings(): GlobalSettingsState {
  const [settings, setSettings] = useState<GlobalSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchError } = await fetchGlobalSettings();
      if (fetchError || !data) {
        setError(fetchError?.message || "Error al cargar configuración.");
        setSettings(null);
      } else {
        setSettings(data as GlobalSettings);
      }
    } catch (e: any) {
      setError(e.message || "Error inesperado.");
      setSettings(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const updateTotalSpots = useCallback(
    async (totalSpots: number): Promise<{ ok: boolean; error?: string }> => {
      setLoading(true);
      setError(null);
      try {
        const { data: metrics } = await fetchMetrics();
        const activeAgents = metrics?.active_agents ?? 0;
        const atRiskAgents = metrics?.at_risk_agents ?? 0;
        if (totalSpots < activeAgents + atRiskAgents) {
          const msg = `No se puede establecer un total menor que los agentes activos (${activeAgents + atRiskAgents}).`;
          setError(msg);
          setLoading(false);
          return { ok: false, error: msg };
        }
        const { error: updateError } = await updateGlobalSettings(totalSpots);
        if (updateError) {
          const msg = updateError.message || "Error al actualizar configuración.";
          setError(msg);
          setLoading(false);
          return { ok: false, error: msg };
        }
        setSettings((prev) =>
          prev ? { ...prev, total_spots: totalSpots, updated_at: new Date().toISOString() } : null
        );
        setLoading(false);
        return { ok: true };
      } catch (e: any) {
        const msg = e.message || "Error inesperado.";
        setError(msg);
        setLoading(false);
        return { ok: false, error: msg };
      }
    },
    []
  );

  return { settings, loading, error, updateTotalSpots, refetch };
}
