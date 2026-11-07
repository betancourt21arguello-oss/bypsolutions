import { useState, useEffect, useCallback } from "react";
import {
  fetchRecruiters,
  createRecruiter,
  updateRecruiter,
  deleteRecruiter,
  fetchAgents,
  fetchRecruits,
} from "@/lib/supabase";

export interface RecruiterManagerState {
  recruiters: any[];
  loading: boolean;
  error: string | null;
  createRecruiter: (fullName: string, email: string, teamCapacity: number, role: string) => Promise<{ ok: boolean; error?: string }>;
  updateRecruiter: (id: string, updates: Record<string, any>) => Promise<{ ok: boolean; error?: string }>;
  deleteRecruiter: (id: string) => Promise<{ ok: boolean; error?: string }>;
  refetch: () => Promise<void>;
  getRecruiterStats: (recruiterId: string) => { agentsCount: number; recruitsCount: number };
}

export function useRecruiterManager(): RecruiterManagerState {
  const [recruiters, setRecruiters] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const { data, error: fetchError } = await fetchRecruiters();
      if (fetchError) {
        setError(fetchError.message || "Error al cargar reclutadores.");
        setRecruiters([]);
      } else {
        setRecruiters(data ?? []);
      }
    } catch (e: any) {
      setError(e.message || "Error inesperado.");
      setRecruiters([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refetch();
  }, [refetch]);

  const create = useCallback(
    async (fullName: string, email: string, teamCapacity: number, role: string): Promise<{ ok: boolean; error?: string }> => {
      setLoading(true);
      setError(null);
      try {
        const { data, error: createError } = await createRecruiter(fullName, email, teamCapacity, role);
        if (createError || !data) {
          const msg = createError?.message || "Error al crear reclutador.";
          setError(msg);
          setLoading(false);
          return { ok: false, error: msg };
        }
        setRecruiters((prev) => [...prev, data]);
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

  const update = useCallback(
    async (id: string, updates: Record<string, any>): Promise<{ ok: boolean; error?: string }> => {
      setLoading(true);
      setError(null);
      try {
        const { error: updateError } = await updateRecruiter(id, updates);
        if (updateError) {
          const msg = updateError.message || "Error al actualizar reclutador.";
          setError(msg);
          setLoading(false);
          return { ok: false, error: msg };
        }
        setRecruiters((prev) =>
          prev.map((r) => (r.id === id ? { ...r, ...updates } : r))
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

  const remove = useCallback(
    async (id: string): Promise<{ ok: boolean; error?: string }> => {
      setLoading(true);
      setError(null);
      try {
        const { data: agents } = await fetchAgents({ recruiter_id: id });
        const activeAgents = agents?.filter((a: any) => a.status === "active" || a.status === "at_risk") ?? [];
        if (activeAgents.length > 0) {
          const msg = `El reclutador tiene ${activeAgents.length} agente(s) activo(s). Reasigna o elimina los agentes primero.`;
          setError(msg);
          setLoading(false);
          return { ok: false, error: msg };
        }
        const { data: recruits } = await fetchRecruits({ recruiter_id: id });
        const activeRecruits = recruits?.filter((r: any) => r.status === "new" || r.status === "in_progress") ?? [];
        if (activeRecruits.length > 0) {
          const msg = `El reclutador tiene ${activeRecruits.length} recruit(s) activo(s). Reasigna los recruits primero.`;
          setError(msg);
          setLoading(false);
          return { ok: false, error: msg };
        }
        const { error: deleteError } = await deleteRecruiter(id);
        if (deleteError) {
          const msg = deleteError.message || "Error al eliminar reclutador.";
          setError(msg);
          setLoading(false);
          return { ok: false, error: msg };
        }
        setRecruiters((prev) => prev.filter((r) => r.id !== id));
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

  const getRecruiterStats = useCallback((recruiterId: string) => {
    return {
      agentsCount: recruiters.find((r) => r.id === recruiterId)?.agents_count ?? 0,
      recruitsCount: 0,
    };
  }, [recruiters]);

  return { recruiters, loading, error, createRecruiter: create, updateRecruiter: update, deleteRecruiter: remove, refetch, getRecruiterStats };
}
