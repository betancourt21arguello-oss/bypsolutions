// ============================================================
// Portal suelto de metodo de pago
// ------------------------------------------------------------
// Ruta: /aitrainer/apply/addpaymentmethod?id=<uuid>&t=<token>
//
// Cuando el candidato marca "lo lleno en otro momento" en el paso 5, el
// reclutador le manda este link. Es la UNICA forma de que el candidato
// escriba su Binance ID despues, asi que la pantalla tiene que resolver bien
// los cinco estados posibles:
//
//   1. Link sin id o sin token  -> invalido. No se escribe nada.
//   2. Cargando                 -> skeleton.
//   3. Link valido, sin valor   -> formulario normal.
//   4. Link valido, con valor y SIN candado -> formulario en modo "actualizar".
//   5. Link valido, con candado -> no se puede editar. "Contacta a tu
//                                   reclutador". ESTE es el estado pedido.
//
// El candado NO se decide aqui: lo decide el servidor. Esta pantalla solo
// refleja lo que dice `get_payment_method`. Aunque alguien manipulase el
// codigo del navegador para mostrar el campo, el RPC rechazaria la escritura
// igual, asi que la garantia es del servidor y no del formulario.
// ============================================================

import { useCallback, useEffect, useState } from "react";
import { ArrowLeft, CheckCircle2, Lock, ShieldCheck } from "lucide-react";
import {
  getPaymentMethod,
  submitPaymentMethod,
  HAS_SUPABASE,
  type PaymentState,
} from "./supabaseClient";
import {
  BinanceIdField,
  PAYMENT_COPY,
  PaymentRules,
  normalizeBinanceId,
  validateBinanceId,
} from "./paymentInfo";

type Phase = "loading" | "form" | "saved" | "invalid" | "locked" | "error";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readLink(): { id: string; token: string } {
  const params = new URLSearchParams(window.location.search);
  return {
    id: (params.get("id") || "").trim(),
    token: (params.get("t") || "").trim(),
  };
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen pb-12">
      <header className="pt-8 pb-4 px-5 text-center">
        <img
          src="https://bypsolutionsbpo.com/img/logo.png"
          alt="ByP Solutions"
          className="mx-auto h-14 w-auto object-contain mb-2"
        />
        <p className="text-xs" style={{ color: "var(--muted)" }}>
          Registro de método de pago
        </p>
      </header>
      <main className="px-4 max-w-lg mx-auto">{children}</main>
      <div
        className="text-center mt-6 text-[10px]"
        style={{ color: "var(--muted)" }}
      >
        Tus datos están cifrados · Cumple GDPR
      </div>
    </div>
  );
}

export default function AddPaymentMethod() {
  const [phase, setPhase] = useState<Phase>("loading");
  const [state, setState] = useState<PaymentState | null>(null);
  const [value, setValue] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { id, token } = readLink();

  // El link tiene que traer las dos mitades. Si falta cualquiera, no se
  // consulta nada: no tiene sentido gastar una llamada si ya sabemos que el
  // servidor la va a rechazar. Y el "if" del render es solo de UX, la
  // garantia real la da el RPC.
  useEffect(() => {
    if (!HAS_SUPABASE) {
      setPhase("error");
      return;
    }
    if (!UUID_RE.test(id) || token.length < 16) {
      setPhase("invalid");
      return;
    }

    let active = true;
    getPaymentMethod(id, token)
      .then((res) => {
        if (!active) return;
        if (!res.ok) {
          setPhase("invalid");
          return;
        }
        setState(res);
        // Con candado no hay nada que hacer aqui. Sin candado, es un alta o una
        // actualizacion, y en los dos casos se muestra el formulario.
        setPhase(res.locked ? "locked" : "form");
      })
      .catch(() => {
        if (active) setPhase("error");
      });

    return () => {
      active = false;
    };
  }, [id, token]);

  const submit = useCallback(async () => {
    const problem = validateBinanceId(value);
    if (problem) {
      setError(problem);
      return;
    }
    if (!confirmed) {
      setError(PAYMENT_COPY.confirmLabel);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const res = await submitPaymentMethod(id, token, normalizeBinanceId(value));
      if (res.ok) {
        setPhase("saved");
        return;
      }
      // Si el servidor dice 'locked', el candidato tiene que enterarse aunque
      // la pantalla se hubiera refrescado: es la unica pista que tiene.
      if (res.reason === "locked") {
        setPhase("locked");
        return;
      }
      setPhase("invalid");
    } catch (e: any) {
      setError(
        "No pudimos guardar tu método de pago. Revisa tu conexión a internet y vuelve a intentarlo."
      );
      console.error("submitPaymentMethod failed:", e);
    } finally {
      setSubmitting(false);
    }
  }, [confirmed, id, token, value]);

  // ---------------------------------------------------------------- carga
  if (phase === "loading") {
    return (
      <Shell>
        <div className="glass rounded-2xl p-10 text-center fade-in">
          <div className="w-8 h-8 mx-auto border-4 border-violet-400 border-t-transparent rounded-full animate-spin" />
          <p className="mt-4 text-sm" style={{ color: "var(--muted)" }}>
            Verificando tu enlace…
          </p>
        </div>
      </Shell>
    );
  }

  // ------------------------------------------------------------ link malo
  if (phase === "invalid") {
    return (
      <Shell>
        <div className="glass rounded-2xl p-8 text-center fade-in">
          <div className="text-5xl mb-4">🔒</div>
          <h1 className="text-xl font-bold mb-2">Enlace no válido</h1>
          <p
            className="text-sm mb-6"
            style={{ color: "var(--muted)", lineHeight: 1.6 }}
          >
            Este enlace no está completo o ya no sirve. Pídele a tu reclutador
            que te mande uno nuevo y ábrelo desde el mensaje de WhatsApp.
          </p>
          <a
            className="btn btn-ghost"
            href="/aitrainer/apply"
            style={{ textDecoration: "none" }}
          >
            <ArrowLeft size={15} aria-hidden /> Volver al formulario
          </a>
        </div>
      </Shell>
    );
  }

  // ------------------------------------------------------------ bloqueado
  // El estado que pediste: el dato esta ahi, pero no se puede editar. No es un
  // error, es el resultado correcto, asi que se explica en vez de mostrar un
  // mensaje rojo de "algo fallo".
  if (phase === "locked") {
    const nombre = state?.full_name?.split(/\s+/)[0];
    return (
      <Shell>
        <div className="glass rounded-2xl p-8 text-center fade-in">
          <div
            className="w-14 h-14 mx-auto mb-4 rounded-full flex items-center justify-center"
            style={{ background: "rgba(22,163,107,0.14)", color: "var(--good)" }}
          >
            <Lock size={26} aria-hidden />
          </div>
          <h1 className="text-xl font-bold mb-2">
            {nombre ? `Ya está todo listo, ${nombre}` : "Ya está todo listo"}
          </h1>
          <p
            className="text-sm mb-4"
            style={{ color: "var(--muted)", lineHeight: 1.6 }}
          >
            {state?.has_value
              ? `Tu método de pago quedó registrado y confirmado: ${
                  state.binance_masked || "tu Binance ID"
                }.`
              : "Tu método de pago quedó confirmado."}
          </p>

          <div
            className="p-4 rounded-2xl text-sm text-left mb-5"
            style={{
              background: "rgba(199,119,0,0.1)",
              border: "1px solid rgba(199,119,0,0.28)",
              color: "var(--text)",
            }}
          >
            <p className="font-semibold mb-1">¿Necesitas cambiarlo?</p>
            <p style={{ color: "var(--muted)" }}>
              Por seguridad el dato queda bloqueado una vez enviado. Escríbele
              a tu reclutador, desbloquea tu registro y entras de nuevo por este
              mismo enlace.
            </p>
          </div>

          <a className="btn btn-ghost" href="/aitrainer/apply">
            <ArrowLeft size={15} aria-hidden /> Volver al formulario
          </a>
        </div>
      </Shell>
    );
  }

  // ------------------------------------------------------------------ exito
  if (phase === "saved") {
    const nombre = state?.full_name?.split(/\s+/)[0];
    return (
      <Shell>
        <div className="glass rounded-2xl p-8 text-center fade-in">
          <div className="text-5xl mb-4">✅</div>
          <h1 className="text-xl font-bold mb-2">
            {nombre ? `Listo, ${nombre}` : "¡Listo!"}
          </h1>
          <p
            className="text-sm mb-6"
            style={{ color: "var(--muted)", lineHeight: 1.6 }}
          >
            Tu método de pago quedó registrado. Te pagamos por Binance entre el
            5 y el 10 de cada mes.
          </p>

          <div
            className="p-4 rounded-2xl text-sm text-left mb-5"
            style={{
              background: "rgba(22,163,107,0.1)",
              border: "1px solid rgba(22,163,107,0.24)",
            }}
          >
            <p className="font-semibold mb-1 flex items-center gap-1.5">
              <CheckCircle2
                size={15}
                aria-hidden
                style={{ color: "var(--good)" }}
              />
              Guardado y bloqueado
            </p>
            <p style={{ color: "var(--muted)" }}>
              Tu Binance ID quedó confirmado. Si necesitas cambiarlo, escríbele
              a tu reclutador.
            </p>
          </div>

          <a
            className="btn btn-primary"
            href="https://app.empowerlinkbpo.com/app"
            target="_blank"
            rel="noreferrer"
            style={{ textDecoration: "none" }}
          >
            Ir al portal de EmpowerLink
          </a>
        </div>
      </Shell>
    );
  }

  // ------------------------------------------------------------------ error
  if (phase === "error") {
    return (
      <Shell>
        <div className="glass rounded-2xl p-8 text-center fade-in">
          <div className="text-5xl mb-4">⚠️</div>
          <h1 className="text-xl font-bold mb-2">Algo salió mal</h1>
          <p className="text-sm mb-6" style={{ color: "var(--muted)" }}>
            No pudimos conectarnos. Revisa tu conexión a internet y recarga la
            página.
          </p>
        </div>
      </Shell>
    );
  }

  // ------------------------------------------------------------ formulario
  const isUpdate = Boolean(state?.has_value);
  const nombre = state?.full_name?.split(/\s+/)[0];

  return (
    <Shell>
      <div className="glass rounded-2xl p-5 fade-in">
        <h1 className="text-lg font-bold mb-1">{PAYMENT_COPY.title}</h1>
        <p className="text-sm mb-4" style={{ color: "var(--muted)" }}>
          {isUpdate ? (
            <>
              {nombre ? `Hola ${nombre}, ` : ""}ya registraste un método de
              pago. Escríbelo de nuevo si quieres cambiarlo.
            </>
          ) : (
            PAYMENT_COPY.intro
          )}
        </p>

        {isUpdate && (
          <div
            className="p-3 rounded-xl text-xs mb-4 flex items-center gap-2"
            style={{
              background: "rgba(154,215,229,0.18)",
              border: "1px solid rgba(8,121,143,0.18)",
            }}
          >
            <ShieldCheck
              size={14}
              aria-hidden
              style={{ color: "var(--good)", flexShrink: 0 }}
            />
            <span>
              Ahora mismo tenés{" "}
              <span className="mono font-bold">{state?.binance_masked}</span>{" "}
              registrado.
            </span>
          </div>
        )}

        <div className="space-y-4">
          <BinanceIdField
            id="binance-id-portal"
            value={value}
            onChange={(next) => {
              setValue(next);
              if (error) setError(null);
            }}
            error={error}
            disabled={submitting}
          />

          <label className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              checked={confirmed}
              onChange={(e) => {
                setConfirmed(e.target.checked);
                if (error) setError(null);
              }}
              className="mt-1 h-4 w-4 accent-[#7257c7]"
              disabled={submitting}
            />
            <span>{PAYMENT_COPY.confirmLabel}</span>
          </label>
        </div>

        <div className="mt-4">
          <PaymentRules />
        </div>

        <button
          onClick={() => void submit()}
          disabled={submitting}
          className="btn btn-primary w-full justify-center mt-5"
        >
          {submitting ? <span className="animate-spin">◌</span> : PAYMENT_COPY.submit}
        </button>
      </div>
    </Shell>
  );
}
