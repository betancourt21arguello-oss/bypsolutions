import { useEffect, useRef, useState } from "react";
import { Eye, EyeOff, Wallet, X } from "lucide-react";
import type { AppSession } from "../types";
import { fetchDashboard } from "../api";

const API_BASE = "/aitrainer/app/api";

export interface PaymentState {
  encontrado: boolean;
  metodo: "binance";
  tiene_dato: boolean;
  falta: boolean;
  binance_id: string | null;
  binance_masked: string | null;
  estado: string | null;
  locked: boolean;
  source: string | null;
  updated_at: string | null;
}

function normalizeBinanceId(value: string): string {
  return String(value || "").replace(/[\s-]+/g, "").trim();
}

function validateBinanceId(value: string): string | null {
  const id = normalizeBinanceId(value);
  if (!id) return "Ingresa tu Binance ID.";
  if (id.length < 6) return "Tu Binance ID es demasiado corto. Verifícalo en la app de Binance.";
  if (!/^[a-zA-Z0-9@._-]+$/.test(id)) {
    return "El Binance ID solo puede tener letras, números y el símbolo @.";
  }
  return null;
}

function maskBinanceId(value: string | null): string | null {
  const id = normalizeBinanceId(value || "");
  return id ? `******* ${id.slice(-4)}` : null;
}

class SessionExpiredError extends Error {
  constructor() {
    super("SESSION_EXPIRED");
    this.name = "SessionExpiredError";
  }
}

async function callPayment(session: AppSession, method: "GET" | "POST", body?: unknown) {
  const res = await fetch(`${API_BASE}/payment`, {
    method,
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${session.idToken}`,
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) throw new SessionExpiredError();
    throw new Error(data.error || "No se pudo actualizar tu método de pago.");
  }
  return data as { ok: true; email: string; payment: PaymentState };
}

interface PaymentSectionProps {
  session: AppSession;
  onSession?: (session: AppSession) => void;
}

export function PaymentSection({ session, onSession }: PaymentSectionProps) {
  const [payment, setPayment] = useState<PaymentState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const [msg, setMsg] = useState<{ kind: "err" | "ok"; text: string } | null>(null);

  const sessionRef = useRef(session);
  sessionRef.current = session;

  const refresh = async (): Promise<AppSession> => {
    const refreshed = await fetchDashboard(sessionRef.current);
    onSession?.(refreshed.session);
    return refreshed.session;
  };

  const load = async (s: AppSession) => {
    setLoading(true);
    setError(null);
    try {
      const data = await callPayment(s, "GET");
      setPayment(data.payment || null);
    } catch (e) {
      if (e instanceof SessionExpiredError) {
        try {
          const fresh = await refresh();
          const data = await callPayment(fresh, "GET");
          setPayment(data.payment || null);
        } catch (e2) {
          setError(
            e2 instanceof Error
              ? e2.message
              : "Tu sesión expiró. Inicia sesión de nuevo.",
          );
        }
      } else {
        setError(e instanceof Error ? e.message : "No pudimos cargar tu método de pago.");
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load(session);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.idToken, session.refreshToken]);

  const openModal = () => {
    setValue(payment?.binance_id || "");
    setConfirmed(false);
    setMsg(null);
    setOpen(true);
  };

  const closeModal = () => {
    if (saving) return;
    setOpen(false);
    setMsg(null);
  };

  const save = async () => {
    const problem = validateBinanceId(value);
    if (problem) {
      setMsg({ kind: "err", text: problem });
      return;
    }
    if (!confirmed) {
      setMsg({
        kind: "err",
        text: "Confirma que el Binance ID es tuyo y que está verificado con tu número de teléfono.",
      });
      return;
    }

    setSaving(true);
    setMsg(null);
    try {
      const data = await callPayment(session, "POST", {
        binance_id: normalizeBinanceId(value),
      });
      setPayment(data.payment || null);
      setOpen(false);
      setValue("");
      setConfirmed(false);
      setRevealed(false);
    } catch (e) {
      if (e instanceof SessionExpiredError) {
        try {
          const fresh = await refresh();
          const data = await callPayment(fresh, "POST", {
            binance_id: normalizeBinanceId(value),
          });
          setPayment(data.payment || null);
          setOpen(false);
          setValue("");
          setConfirmed(false);
          setRevealed(false);
        } catch (e2) {
          setMsg({
            kind: "err",
            text:
              e2 instanceof Error
                ? e2.message
                : "Tu sesión expiró. Inicia sesión de nuevo.",
          });
        }
      } else {
        setMsg({
          kind: "err",
          text: e instanceof Error ? e.message : "No se pudo guardar tu método de pago.",
        });
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <section className="glass divide-y divide-[var(--border)] p-2">
        <div className="flex items-center gap-3 p-3">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
            style={{ background: "rgba(96,165,250,0.14)", color: "var(--blue)" }}
          >
            <Wallet className="h-4 w-4" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-medium" style={{ color: "var(--text-3)" }}>
              Método de pago
            </p>
            <p className="text-sm font-semibold" style={{ color: "var(--text)" }}>
              {payment?.binance_id ? "Binance" : "Sin método configurado"}
            </p>
          </div>
          <button
            type="button"
            onClick={openModal}
            className="rounded-xl border-0 px-3 py-1.5 text-xs font-bold text-white transition hover:opacity-90"
            style={{ background: "var(--grad)" }}
          >
            {payment?.binance_id ? "Ajustar" : "Agregar"}
          </button>
        </div>

        {payment?.binance_id && (
          <div className="px-3 pb-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mono text-sm font-semibold" style={{ color: "var(--text)" }}>
                {revealed ? payment.binance_id : payment.binance_masked}
              </span>
              <button
                type="button"
                onClick={() => setRevealed((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border-0 bg-transparent px-1.5 py-1 text-[11px] font-semibold transition hover:opacity-80"
                style={{ color: "var(--text-3)" }}
                aria-label={revealed ? "Ocultar Binance ID" : "Mostrar Binance ID"}
              >
                {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {revealed ? "Ocultar" : "Mostrar"}
              </button>
            </div>
            <p className="mt-1 text-[11px]" style={{ color: "var(--text-3)" }}>
              Te pagamos por Binance entre el 5 y el 10 de cada mes.
            </p>
          </div>
        )}

        {loading && !payment && (
          <p className="px-3 pb-3 text-xs" style={{ color: "var(--text-3)" }}>
            Cargando...
          </p>
        )}

        {error && (
          <div className="flex items-center justify-between gap-2 px-3 pb-3">
            <p className="text-xs" style={{ color: "var(--amber)" }}>
              {error}
            </p>
            <button
              type="button"
              onClick={() => void load(session)}
              className="rounded-lg border-0 bg-transparent px-2 py-1 text-[11px] font-bold"
              style={{ color: "var(--blue)" }}
            >
              Reintentar
            </button>
          </div>
        )}
      </section>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-4 backdrop-blur-sm sm:items-center"
          onClick={closeModal}
          role="dialog"
          aria-modal="true"
          aria-label="Método de pago"
        >
          <div
            className="rise relative w-full max-w-sm rounded-3xl border p-5 shadow-2xl"
            style={{ background: "var(--surface-solid)", borderColor: "var(--border-strong)" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold" style={{ color: "var(--text)" }}>
                  Método de pago
                </h3>
                <p className="mt-0.5 text-xs" style={{ color: "var(--text-2)" }}>
                  Te pagamos por Binance. Registra tu Binance ID para recibir los pagos.
                </p>
              </div>
              <button
                type="button"
                onClick={closeModal}
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border-0 bg-transparent transition hover:opacity-80"
                style={{ color: "var(--text-3)" }}
                aria-label="Cerrar"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void save();
              }}
              className="space-y-4"
            >
              <div>
                <label htmlFor="binance-id" className="field-label">
                  Binance ID
                </label>
                <div className="relative">
                  <Wallet className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2" style={{ color: "var(--text-3)" }} />
                  <input
                    id="binance-id"
                    type="text"
                    value={value}
                    onChange={(e) => {
                      setValue(e.target.value);
                      if (msg) setMsg(null);
                    }}
                    placeholder="Ej: 43803038"
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    inputMode="numeric"
                    disabled={saving}
                    className="field-input w-full pl-10 pr-3"
                  />
                </div>
                <p className="mt-1.5 text-xs" style={{ color: "var(--text-3)" }}>
                  En la app de Binance: Wallet → Pay → Binance ID. Es el número que aparece arriba, no tu correo.
                </p>
              </div>

              {payment?.binance_id && (
                <p className="text-xs" style={{ color: "var(--text-2)" }}>
                  Ahora tienes registrado:{" "}
                  <span className="mono font-bold">
                    {revealed ? payment.binance_id : payment.binance_masked}
                  </span>
                </p>
              )}

              <label className="flex cursor-pointer items-start gap-2.5 text-xs" style={{ color: "var(--text-2)" }}>
                <input
                  type="checkbox"
                  checked={confirmed}
                  onChange={(e) => {
                    setConfirmed(e.target.checked);
                    if (msg) setMsg(null);
                  }}
                  className="mt-0.5 h-4 w-4 rounded accent-[#f43f5e]"
                  disabled={saving}
                />
                <span>
                  Confirmo que este Binance ID es mío y que está verificado con mi número de teléfono.
                </span>
              </label>

              {msg && (
                <p
                  role="alert"
                  className="text-xs font-semibold"
                  style={{ color: msg.kind === "err" ? "var(--accent-2)" : "var(--green)" }}
                >
                  {msg.text}
                </p>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="btn-primary flex-1"
                  style={{ background: "var(--surface-2)", color: "var(--text)" }}
                >
                  Cancelar
                </button>
                <button type="submit" disabled={saving} className="btn-primary flex-1">
                  {saving ? (
                    <>
                      <span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />
                      Guardando...
                    </>
                  ) : (
                    "Guardar Binance ID"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}