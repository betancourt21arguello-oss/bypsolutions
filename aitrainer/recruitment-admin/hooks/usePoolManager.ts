import { useState, useEffect, useCallback } from "react";
import { fetchRecruits, assignRecruiterToRecruit, updateRecruit, fetchMetrics } from "@/lib/supabase";

export interface PoolManagerState {
  pool: any[];
  loading: boolean;
  error: string | null;
  assignToRecruiter: (recruitId: string, recruiterId: string | null) => Promise<{ ok: boolean; error?: string }>;
  updateStatus: (recruitId: string, status: string) => Promise<{ ok: boolean; error?: string }>;
  refetch: () => Promise<void>;
}

export function usePoolManager(): PoolManagerState {
  const [pool, setPool] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchError } = await fetchRecruits({ recruiter_id: null });
      if (fetchError) {
        setError(fetchError.message || "Error al cargar pool.");
        setPool([]);
      } else {
        setPool(data ?? []);
      }
    } catch (e: any) {
      setError(e.message || "Error inesperado.");
      setPool([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const assignToRecruiter = useCallback(
    async (recruitId: string, recruiterId: string | null): Promise<{ ok: boolean; error?: string }> => {
      setLoading(true);
      setError(null);
      try {
        const { error: updateError } = await assignRecruiterToRecruit(recruitId, recruiterId);
        if (updateError) {
          const msg = updateError.message || "Error al asignar recruiter.";
          setError(msg);
          setLoading(false);
          return { ok: false, error: msg };
        }
        setPool((prev) => prev.filter((r) => r.id !== recruitId));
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

  const updateStatus = useCallback(
    async (recruitId: string, status: string): Promise<{ ok: boolean; error?: string }> => {
      setLoading(true);
      setError(null);
      try {
        const { error: updateError } = await updateRecruit(recruitId, { status });
        if (updateError) {
          const msg = updateError.message || "Error al actualizar status.";
          setError(msg);
          setLoading(false);
          return { ok: false, error: msg };
        }
        setPool((prev) =>
          prev.map((r) => (r.id === recruitId ? { ...r, status } : r))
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

  return { pool, loading, error, assignToRecruiter, updateStatus, refetch };
}
