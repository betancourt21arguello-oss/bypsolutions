import { useState, useEffect, useCallback } from "react";
import {
  fetchRecruits,
  approveRecruit,
  rejectRecruit,
  updateRecruit,
  fetchPaymentMethods,
  setPaymentLock,
  rotatePaymentToken,
  type PaymentMethodRow,
} from "@/lib/supabase";

export interface RecruitViewerState {
  recruits: any[];
  /** Metodos de pago indexados por recruit_id, para no buscarlos en la fila. */
  payments: Record<string, PaymentMethodRow>;
  loading: boolean;
  error: string | null;
  filters: {
    status: string;
    recruiter: string;
    search: string;
    /** "solo pendientes" = quien NO ha mandado su Binance ID todavia. */
    payment: string;
  };
  setFilters: (filters: Partial<{ status: string; recruiter: string; search: string; payment: string }>) => void;
  approveRecruit: (recruitId: string) => Promise<{ ok: boolean; error?: string }>;
  rejectRecruit: (recruitId: string, reason?: string) => Promise<{ ok: boolean; error?: string }>;
  /** Bloquea / desbloquea el metodo de pago. Desbloquear NO borra el ID. */
  toggleLock: (recruitId: string, locked: boolean) => Promise<{ ok: boolean; error?: string }>;
  /** Invalida el link ya enviado y devuelve el token nuevo. */
  regenerateLink: (recruitId: string) => Promise<{ ok: boolean; token?: string; error?: string }>;
  refetch: () => Promise<void>;
}

export function useRecruitViewer(): RecruitViewerState {
  const [recruits, setRecruits] = useState<any[]>([]);
  const [payments, setPayments] = useState<Record<string, PaymentMethodRow>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFiltersState] = useState({
    status: "",
    recruiter: "",
    search: "",
    payment: "",
  });

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Los pagos van por un RPC aparte y EN PARALELO: si ese falla, la tabla
      // de recruits sigue siendo util y no hay que perderla.
      const [recruitsResult, paymentsResult] = await Promise.all([
        fetchRecruits({
          status: filters.status || undefined,
          recruiter_id: filters.recruiter || undefined,
          search: filters.search || undefined,
        }),
        fetchPaymentMethods(false),
      ]);

      if (recruitsResult.error) {
        setError(recruitsResult.error.message || "Error al cargar recruits.");
        setRecruits([]);
      } else {
        setRecruits(recruitsResult.data ?? []);
      }

      if (paymentsResult.error) {
        console.warn("No se pudieron cargar los metodos de pago:", paymentsResult.error);
        setPayments({});
      } else {
        const byRecruit: Record<string, PaymentMethodRow> = {};
        for (const row of paymentsResult.data ?? []) {
          byRecruit[row.recruit_id] = row;
        }
        setPayments(byRecruit);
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
    (patch: Partial<{ status: string; recruiter: string; search: string; payment: string }>) => {
      setFiltersState((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  /**
   * Bloquea / desbloquea el metodo de pago.
   *
   * Actualiza el estado local en vez de refetcheando la tabla entera:
   * desbloquear es una accion de un clic y recargarla todo se siente lento y
   * puede perder el scroll de quien esta revisando.
   */
  const toggleLock = useCallback(
    async (recruitId: string, locked: boolean): Promise<{ ok: boolean; error?: string }> => {
      const { ok, error } = await setPaymentLock(recruitId, locked);
      if (error) {
        const msg = error.message || "No se pudo cambiar el candado.";
        setError(msg);
        return { ok: false, error: msg };
      }
      setPayments((prev) => {
        const current = prev[recruitId];
        if (!current) return prev;
        return {
          ...prev,
          [recruitId]: {
            ...current,
            locked,
            locked_at: locked ? new Date().toISOString() : null,
          },
        };
      });
      return { ok: true };
    },
    []
  );

  /** Invalida el link ya enviado. El token nuevo se arma en el componente. */
  const regenerateLink = useCallback(
    async (recruitId: string): Promise<{ ok: boolean; token?: string; error?: string }> => {
      const { ok, token, error } = await rotatePaymentToken(recruitId);
      if (error) {
        const msg = error.message || "No se pudo regenerar el enlace.";
        setError(msg);
        return { ok: false, error: msg };
      }
      if (token) {
        setPayments((prev) => {
          const current = prev[recruitId];
          if (!current) return prev;
          return { ...prev, [recruitId]: { ...current, payment_token: token } };
        });
      }
      return { ok: true, token };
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
    payments,
    loading,
    error,
    filters,
    setFilters,
    approveRecruit: approve,
    rejectRecruit: reject,
    toggleLock,
    regenerateLink,
    refetch,
  };
}
