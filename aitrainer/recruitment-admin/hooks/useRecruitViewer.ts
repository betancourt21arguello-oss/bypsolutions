import { useState, useEffect, useCallback } from "react";
import {
  fetchRecruits,
  approveRecruit,
  rejectRecruit,
  updateRecruit,
  fetchPaymentMethods,
  fetchHeadmountContracts,
  signedContractUrl,
  signedSignatureUrl,
  setPaymentLock,
  rotatePaymentToken,
  type PaymentMethodRow,
  type HeadmountContractRow,
} from "@/lib/supabase";

export interface RecruitViewerState {
  recruits: any[];
  /** Metodos de pago indexados por recruit_id, para no buscarlos en la fila. */
  payments: Record<string, PaymentMethodRow>;
  /** Contratos de comodato firmados, indexados igual que los pagos. */
  contracts: Record<string, HeadmountContractRow>;
  /** URLs temporales ya resueltas, para no pedir una por cada re-render. */
  contractPdfUrls: Record<string, string>;
  signatureUrls: Record<string, string>;
  loading: boolean;
  error: string | null;
  filters: {
    status: string;
    recruiter: string;
    search: string;
    /** "solo pendientes" = quien NO ha mandado su Binance ID todavia. */
    payment: string;
    /** "solo pendientes" = quien NO ha firmado el contrato todavia. */
    contract: string;
  };
  setFilters: (filters: Partial<{ status: string; recruiter: string; search: string; payment: string; contract: string }>) => void;
  approveRecruit: (recruitId: string) => Promise<{ ok: boolean; error?: string }>;
  rejectRecruit: (recruitId: string, reason?: string) => Promise<{ ok: boolean; error?: string }>;
  /** Bloquea / desbloquea el metodo de pago. Desbloquear NO borra el ID. */
  toggleLock: (recruitId: string, locked: boolean) => Promise<{ ok: boolean; error?: string }>;
  /** Invalida el link ya enviado y devuelve el token nuevo. */
  regenerateLink: (recruitId: string) => Promise<{ ok: boolean; token?: string; error?: string }>;
  /** Pide el enlace temporal al PDF firmado y lo devuelve. */
  openContractPdf: (recruitId: string) => Promise<{ url: string | null; error?: string }>;
  /** Pide la imagen de la firma (cacheada). */
  resolveSignature: (recruitId: string) => Promise<string | null>;
  refetch: () => Promise<void>;
}

export function useRecruitViewer(): RecruitViewerState {
  const [recruits, setRecruits] = useState<any[]>([]);
  const [payments, setPayments] = useState<Record<string, PaymentMethodRow>>({});
  const [contracts, setContracts] = useState<Record<string, HeadmountContractRow>>({});
  const [contractPdfUrls, setContractPdfUrls] = useState<Record<string, string>>({});
  const [signatureUrls, setSignatureUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filters, setFiltersState] = useState({
    status: "",
    recruiter: "",
    search: "",
    payment: "",
    contract: "",
  });

  const refetch = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      // Los pagos y los contratos van por un RPC aparte y EN PARALELO: si alguno
      // falla, las demas tablas siguen siendo utiles y no hay que perderlas.
      const [recruitsResult, paymentsResult, contractsResult] = await Promise.all([
        fetchRecruits({
          status: filters.status || undefined,
          recruiter_id: filters.recruiter || undefined,
          search: filters.search || undefined,
        }),
        fetchPaymentMethods(false),
        fetchHeadmountContracts(false),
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

      if (contractsResult.error) {
        // Es lo esperable si la migracion 00058 todavia no esta aplicada: se avisa
        // por consola y la tabla sigue mostrando lo demas. Lo que NO se hace es
        // inventarse una columna vacia sin decir nada, que es como se
        // desplegaria una migracion a medias sin que nadie se entere.
        console.warn("No se pudieron cargar los contratos de comodato:", contractsResult.error);
        setContracts({});
      } else {
        const byRecruit: Record<string, HeadmountContractRow> = {};
        for (const row of contractsResult.data ?? []) {
          byRecruit[row.recruit_id] = row;
        }
        setContracts(byRecruit);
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
    (patch: Partial<{ status: string; recruiter: string; search: string; payment: string; contract: string }>) => {
      setFiltersState((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  /**
   * Abre el PDF firmado de un candidato.
   *
   * El bucket es privado, asi que no hay URL publica: hay que pedir una FIRMA
   * temporal cada vez. Se cachea en el estado para que abrir el modal dos veces
   * no pida dos enlaces, y se devuelve la URL para que quien llama la abra en
   * una pestana nueva.
   */
  const openContractPdf = useCallback(
    async (recruitId: string): Promise<{ url: string | null; error?: string }> => {
      const yaEsta = contractPdfUrls[recruitId];
      if (yaEsta) return { url: yaEsta };

      const row = contracts[recruitId];
      if (!row?.pdf_path) {
        return { url: null, error: "Este candidato todavía no tiene el PDF del contrato." };
      }
      const { url, error } = await signedContractUrl(row.pdf_path);
      if (error || !url) {
        return { url: null, error: error?.message || "No se pudo generar el enlace al PDF." };
      }
      setContractPdfUrls((prev) => ({ ...prev, [recruitId]: url }));
      return { url };
    },
    [contracts, contractPdfUrls]
  );

  /**
   * Pide la imagen de la firma de un candidato.
   *
   * Es una llamada aparte de la del PDF porque es lo que se mira seguido (la
   * columna de la tabla) y la imagen pesa una fraccion de lo que pesa el
   * documento. Tambien se cachea por la misma razon.
   */
  const resolveSignature = useCallback(
    async (recruitId: string): Promise<string | null> => {
      const yaEsta = signatureUrls[recruitId];
      if (yaEsta) return yaEsta;
      const row = contracts[recruitId];
      if (!row?.signature_path) return null;
      const { url, error } = await signedSignatureUrl(row.signature_path);
      if (error || !url) {
        console.warn("No se pudo firmar la imagen de la firma:", error);
        return null;
      }
      setSignatureUrls((prev) => ({ ...prev, [recruitId]: url }));
      return url;
    },
    [contracts, signatureUrls]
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
    contracts,
    contractPdfUrls,
    signatureUrls,
    loading,
    error,
    filters,
    setFilters,
    approveRecruit: approve,
    rejectRecruit: reject,
    toggleLock,
    regenerateLink,
    openContractPdf,
    resolveSignature,
    refetch,
  };
}
