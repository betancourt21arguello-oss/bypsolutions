import { useState, useEffect, useCallback } from "react";
import {
  fetchRecruits,
  approveRecruit,
  rejectRecruit,
  updateRecruit,
} from "@/lib/supabase";

export interface RecruitViewerState {
  recruits: any[];
  loading: boolean;
  error: string | null;
  filters: {
    status: string;
    recruiter: string;
    search: string;
  };
  setFilters: (filters: Partial<{ status: string; recruiter: string; search: string }>) => void;
  approveRecruit: (recruitId: string) => Promise<{ ok: boolean; error?: string }>;
  rejectRecruit: (recruitId: string, reason?: string) => Promise<{ ok: boolean; error?: string }>;
  refetch: () => Promise<void>;
}

export function useRecruitViewer(): RecruitViewerState {
  const [recruits, setRecruits] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFiltersState] = useState({
    status: "",
    recruiter: "",
    search: "",
  });

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchError } = await fetchRecruits({
        status: filters.status || undefined,
        recruiter_id: filters.recruiter || undefined,
        search: filters.search || undefined,
      });
      if (fetchError) {
        setError(fetchError.message || "Error al cargar recruits.");
        setRecruits([]);
      } else {
        setRecruits(data ?? []);
      }
    } catch (e: any) {
      setError(e.message || "Error inesperado.");
      setRecruits([]);
    } finally {
      setLoading(false);
    }
  }, [filters.status, filters.recruiter, filters.search]);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const setFilters = useCallback(
    (patch: Partial<{ status: string; recruiter: string; search: string }>) => {
      setFiltersState((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  const approve = useCallback(async (recruitId: string): Promise<{ ok: boolean; error?: string }> => {
    setLoading(true);
    setError(null);
    try {
      const { error: approveError } = await approveRecruit(recruitId);
      if (approveError) {
        const msg = approveError.message || "Error al aprobar recruit.";
        setError(msg);
        setLoading(false);
        return { ok: false, error: msg };
      }
      setRecruits((prev) =>
        prev.map((r) => (r.id === recruitId ? { ...r, status: "approved" } : r))
      );
      setLoading(false);
      return { ok: true };
    } catch (e: any) {
      const msg = e.message || "Error inesperado.";
      setError(msg);
      setLoading(false);
      return { ok: false, error: msg };
    }
  }, []);

  const reject = useCallback(
    async (recruitId: string, reason?: string): Promise<{ ok: boolean; error?: string }> => {
      setLoading(true);
      setError(null);
      try {
        const { error: rejectError } = await rejectRecruit(recruitId, reason);
        if (rejectError) {
          const msg = rejectError.message || "Error al rechazar recruit.";
          setError(msg);
          setLoading(false);
          return { ok: false, error: msg };
        }
        setRecruits((prev) =>
          prev.map((r) => (r.id === recruitId ? { ...r, status: "rejected" } : r))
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

  return {
    recruits,
    loading,
    error,
    filters,
    setFilters,
    approveRecruit: approve,
    rejectRecruit: reject,
    refetch,
  };
}
