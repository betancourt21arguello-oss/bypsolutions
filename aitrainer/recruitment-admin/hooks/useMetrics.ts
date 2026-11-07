import { useState, useEffect, useCallback } from "react";
import { fetchMetrics } from "@/lib/supabase";

export interface Metrics {
  rejected_candidates: number;
  inactive_agents: number;
  active_agents: number;
  at_risk_agents: number;
  total_recruits: number;
  total_spots: number;
  spots_remaining: number;
}

export interface UseMetricsState {
  metrics: Metrics | null;
  loading: boolean;
  error: string | null;
  refetch: () => Promise<void>;
}

export function useMetrics(): UseMetricsState {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchError } = await fetchMetrics();
      if (fetchError || !data) {
        setError(fetchError?.message || "Error al cargar métricas.");
        setMetrics(null);
      } else {
        setMetrics(data as Metrics);
      }
    } catch (e: any) {
      setError(e.message || "Error inesperado.");
      setMetrics(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  return { metrics, loading, error, refetch };
}
