"use client";

import { useEffect, useState } from "react";
import { Check, ChevronRight, Wallet, ShieldCheck } from "lucide-react";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL as
  | string
  | undefined;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY as
  | string
  | undefined;

type PaymentMethod = "binance" | "erc20" | null;

export default function RegistroComercialPage() {
  const [ownerName, setOwnerName] = useState("");
  const [email, setEmail] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [phone, setPhone] = useState("");
  const [referrer, setReferrer] = useState<string | null>(null);
  const [disclaimerAccepted, setDisclaimerAccepted] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>(null);
  const [binanceId, setBinanceId] = useState("");
  const [erc20Wallet, setErc20Wallet] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [status, setStatus] = useState<"idle" | "success" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const ref = params.get("r") || params.get("referrer") || null;
    if (ref) {
      setReferrer(ref);
    }
  }, []);

  function buildPago() {
    if (paymentMethod === "binance") {
      return { method: "binance", binanceId: binanceId.trim() };
    }
    if (paymentMethod === "erc20") {
      return { method: "erc20", wallet: erc20Wallet.trim() };
    }
    return {};
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setErrorMessage("");
    setStatus("idle");

    if (!ownerName.trim() || !email.trim() || !businessName.trim() || !phone.trim()) {
      setErrorMessage("Completa todos los campos obligatorios.");
      setSubmitting(false);
      return;
    }

    if (!disclaimerAccepted) {
      setErrorMessage("Debes aceptar el aviso de pago para continuar.");
      setSubmitting(false);
      return;
    }

    if (!paymentMethod) {
      setErrorMessage("Selecciona un método de pago.");
      setSubmitting(false);
      return;
    }

    if (paymentMethod === "binance" && !binanceId.trim()) {
      setErrorMessage("Ingresa tu Binance ID.");
      setSubmitting(false);
      return;
    }

    if (paymentMethod === "erc20" && !erc20Wallet.trim()) {
      setErrorMessage("Ingresa tu Wallet ERC20 (USDT).");
      setSubmitting(false);
      return;
    }

    if (!supabaseUrl || !supabaseAnonKey) {
      setErrorMessage("Configuración de base de datos no disponible.");
      setSubmitting(false);
      return;
    }

    const pago = buildPago();
    const answers = {
      owner_name: ownerName.trim(),
      email: email.trim(),
      business_name: businessName.trim(),
      phone: phone.trim(),
      referrer,
      disclaimerAccepted,
      paymentMethod,
      pago,
    };

    const row = {
      owner_name: ownerName.trim(),
      email: email.trim(),
      business_name: businessName.trim(),
      rif: "",
      address: "",
      motivation: "registro_comercial",
      situation: "registro_comercial",
      sector: "",
      activities: [] as string[],
      worker_count: 0,
      hours_per_worker: 0,
      estimated_hours: 0,
      estimated_revenue: 0,
      has_volume: false,
      guarantees_voluntary: false,
      guarantees_authenticity: false,
      fit_score: 0,
      qualified: false,
      status: "nuevo",
      fail_reason: null,
      call_day: null,
      call_window: null,
      phone: phone.trim(),
      referrer: referrer || null,
      answers,
      pago,
    };

    try {
      const response = await fetch(`${supabaseUrl}/rest/v1/leads_empresas_ia`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: supabaseAnonKey,
          Authorization: `Bearer ${supabaseAnonKey}`,
          Prefer: "return=minimal",
        },
        body: JSON.stringify(row),
      });

      if (!response.ok) {
        const text = await response.text().catch(() => "");
        throw new Error(`Error ${response.status}: ${text.slice(0, 300)}`);
      }

      setStatus("success");
    } catch (err: any) {
      console.error("Submit failed:", err);
      setErrorMessage(
        err?.message || "No pudimos guardar el registro. Intenta de nuevo."
      );
      setStatus("error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <header className="border-b border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto max-w-2xl px-4 py-4 flex items-center gap-3">
          <img
            src="https://bypsolutionsbpo.com/img/logo.png"
            alt="ByP Solutions"
            className="h-8 w-auto"
          />
          <div>
            <p className="text-sm font-semibold text-[var(--text)]">ByP Solutions</p>
            <p className="text-xs text-[var(--muted)]">Registro Comercial</p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-8">
        {status === "success" ? (
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-8 text-center shadow-sm">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50">
              <Check className="h-6 w-6 text-emerald-600" />
            </div>
            <h1 className="text-xl font-bold text-[var(--text)]">
              Registro recibido
            </h1>
            <p className="mt-2 text-sm text-[var(--muted)]">
              Guardamos la información de <strong>{businessName}</strong>. Nos
              comunicaremos al <strong>{phone}</strong> para continuar.
            </p>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-6 shadow-sm"
          >
            <h1 className="text-xl font-bold text-[var(--text)]">
              Registro Comercial
            </h1>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Completa los datos de tu negocio para comenzar.
            </p>

            <div className="mt-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-[var(--text)]">
                  Nombre del propietario <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={ownerName}
                  onChange={(e) => setOwnerName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--border)] bg-white px-4 py-2.5 text-sm outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200"
                  placeholder="Nombre completo"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[var(--text)]">
                  Email del propietario <span className="text-red-500">*</span>
                </label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--border)] bg-white px-4 py-2.5 text-sm outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200"
                  placeholder="correo@empresa.com"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[var(--text)]">
                  Nombre del comercio <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--border)] bg-white px-4 py-2.5 text-sm outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200"
                  placeholder="Nombre del negocio"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[var(--text)]">
                  Teléfono de contacto <span className="text-red-500">*</span>
                </label>
                <input
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="mt-1 w-full rounded-xl border border-[var(--border)] bg-white px-4 py-2.5 text-sm outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200"
                  placeholder="+58 414 000 0000"
                />
              </div>

              {referrer && (
                <input type="hidden" name="referrer" value={referrer} />
              )}

              <div className="rounded-xl border border-amber-200 bg-amber-50 p-4">
                <div className="flex items-start gap-3">
                  <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
                  <div>
                    <p className="text-sm font-semibold text-amber-900">
                      Aviso de pago
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-amber-800">
                      Entiendo que se paga el primer lunes de cada mes. El pago
                      corresponde a las horas de video aprobadas desde el último
                      día del mes anterior a las 8 de la noche hasta el último
                      día del mes en curso, a las 8 de la noche. El pago es $3
                      la hora aprobada.
                    </p>
                    <label className="mt-3 flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={disclaimerAccepted}
                        onChange={(e) =>
                          setDisclaimerAccepted(e.target.checked)
                        }
                        className="h-4 w-4 rounded border-gray-300 text-slate-900 focus:ring-slate-500"
                      />
                      <span className="text-xs font-medium text-amber-900">
                        Entiendo y acepto las condiciones de pago
                      </span>
                    </label>
                  </div>
                </div>
              </div>

              <div>
                <p className="block text-sm font-medium text-[var(--text)]">
                  Método de pago <span className="text-red-500">*</span>
                </p>
                <div className="mt-2 grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("binance")}
                    className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium transition ${
                      paymentMethod === "binance"
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-[var(--border)] bg-white hover:border-slate-300"
                    }`}
                  >
                    <Wallet className="h-4 w-4" />
                    Binance
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("erc20")}
                    className={`flex items-center justify-center gap-2 rounded-xl border px-4 py-3 text-sm font-medium transition ${
                      paymentMethod === "erc20"
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-[var(--border)] bg-white hover:border-slate-300"
                    }`}
                  >
                    <Wallet className="h-4 w-4" />
                    Wallet ERC20 (USDT)
                  </button>
                </div>

                {paymentMethod === "binance" && (
                  <div className="mt-3">
                    <label className="block text-sm font-medium text-[var(--text)]">
                      Binance ID <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={binanceId}
                      onChange={(e) => setBinanceId(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[var(--border)] bg-white px-4 py-2.5 text-sm outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200"
                      placeholder="ID de Binance"
                    />
                  </div>
                )}

                {paymentMethod === "erc20" && (
                  <div className="mt-3">
                    <label className="block text-sm font-medium text-[var(--text)]">
                      Wallet ERC20 (USDT) <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={erc20Wallet}
                      onChange={(e) => setErc20Wallet(e.target.value)}
                      className="mt-1 w-full rounded-xl border border-[var(--border)] bg-white px-4 py-2.5 text-sm outline-none focus:border-slate-400 focus:ring-2 focus:ring-slate-200 font-mono"
                      placeholder="0x..."
                    />
                  </div>
                )}
              </div>
            </div>

            {status === "error" && errorMessage && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
                {errorMessage}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-full bg-slate-900 px-5 py-3 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
            >
              {submitting ? (
                <span className="animate-pulse">Guardando...</span>
              ) : (
                <>
                  Registrarse
                  <ChevronRight className="h-4 w-4" />
                </>
              )}
            </button>

            <p className="mt-3 text-center text-xs text-[var(--muted)]">
              Tus datos se guardan de forma segura.
            </p>
          </form>
        )}
      </main>
    </div>
  );
}
