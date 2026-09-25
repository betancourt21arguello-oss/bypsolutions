// ============================================================
// Paso 5: el asistente que lleva al usuario por el alta en EmpowerLink.
//
// El portal va embebido en un iframe servido por nuestro propio proxy
// (/empowerlink/*). Eso es lo que hace posible dos cosas a la vez:
//
//   1. Que se pueda embeber. El portal real responde X-Frame-Options:
//      SAMEORIGIN y frame-ancestors 'self', asi que un iframe directo desde
//      nuestro dominio lo bloquearia el navegador.
//   2. Que sepamos cuando termino. El bridge inyectado por el proxy nos
//      avisa por postMessage, y entonces marcamos
//      empowerlink_account_created_at en nuestra base.
//
// Que el usuario sea quien registre su cuenta es el objetivo: el asistente
// rellena lo que ya sabemos y explica lo que falta, pero la contrasena, la
// politica y el envio son siempre del usuario.
// ============================================================

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Circle, Copy, ExternalLink, Loader2 } from "lucide-react";
import type { FormState } from "../types";
import { markEmpowerlinkAccountCreated } from "../supabaseClient";
import { buildPrefillSummary, buildPrefillValues } from "./prefill";
import { useEmpowerBridge } from "./useEmpowerBridge";
import { proxyUrlFor, type OrgResolution } from "./org";

interface Props {
  form: FormState;
  applicationId: string | null;
  org: OrgResolution;
  onDone: (result: { emailSent: boolean }) => void;
}

/** Hitos del proceso, en orden. Los dos primeros los detecta el bridge. */
const MILESTONES = [
  { key: "device", label: "Equipo verificado" },
  { key: "account", label: "Cuenta creada en EmpowerLink" },
  { key: "email", label: "Correo de confirmación" },
  { key: "training", label: "Capacitación" },
  { key: "exam", label: "Examen y firma" },
] as const;

type MilestoneKey = (typeof MILESTONES)[number]["key"];

/** Que hito se considera cumplido segun lo que reporta el bridge. */
function reachedMilestones(step: string, message: string): Set<MilestoneKey> {
  const done = new Set<MilestoneKey>();
  // Cualquier pantalla del portal que no sea la de elegir equipo significa
  // que el paso de validacion ya esta superado.
  if (step && !/elige tu equipo|confirma el modelo/i.test(step)) done.add("device");
  if (/correo a .+ para confirmar|listo! tus datos quedaron/i.test(message)) {
    done.add("account");
    done.add("email");
  }
  return done;
}

export default function EmpowerAssistant({ form, applicationId, org, onDone }: Props) {
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);

  const src = useMemo(() => proxyUrlFor(org.org, "validacion.html"), [org.org]);
  const prefillValues = useMemo(() => buildPrefillValues(form), [form]);
  const summary = useMemo(() => buildPrefillSummary(form), [form]);

  // Cuando el bridge confirma el alta, persistimos el timestamp UNA sola vez.
  // El RPC es idempotente, asi que un segundo evento no rompe nada.
  const handleSuccess = async (message: string) => {
    const emailSent = /correo/i.test(message);
    if (confirmed) return;
    setConfirmed(true);
    if (!applicationId) {
      onDone({ emailSent });
      return;
    }
    setSaving(true);
    setSaveError(null);
    try {
      await markEmpowerlinkAccountCreated(applicationId, emailSent);
      onDone({ emailSent });
    } catch (e) {
      console.error("markEmpowerlinkAccountCreated failed:", e);
      // La cuenta SI se creo en EmpowerLink aunque falle nuestro registro.
      // No bloquear al usuario por eso: lo avisamos y seguimos.
      setSaveError(
        "Tu cuenta se creó en EmpowerLink, pero no pudimos registrar el avance en nuestro sistema. Escribe a tu recruiter para avisarle."
      );
    } finally {
      setSaving(false);
    }
  };

  // El hook reenvia el prefill en cada 'ready' del iframe, que es cuando el
  // portal navega a registro.html y sus campos existen de verdad.
  const { state, sendPrefill } = useEmpowerBridge(frameRef, handleSuccess, prefillValues);

  // Red de seguridad: si el iframe ya estaba listo antes de montar este
  // efecto, el 'ready' se perdio. Este reintento lo cubre.
  useEffect(() => {
    const t = window.setTimeout(() => sendPrefill(), 700);
    return () => window.clearTimeout(t);
  }, [sendPrefill]);

  const milestones = reachedMilestones(state.step, state.message);
  const isError = state.status === "error";

  const copy = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(label);
      window.setTimeout(() => setCopied(null), 1600);
    } catch {
      /* clipboard bloqueado: el valor ya esta visible en pantalla */
    }
  };
  return (
    <div className="space-y-4">
      <div className="glass rounded-2xl p-5 fade-in">
        <div className="flex items-start gap-3 mb-4">
          <span className="text-3xl" aria-hidden>
            🤝
          </span>
          <div>
            <h2 className="text-lg font-bold grad-text">Crea tu cuenta en EmpowerLink</h2>
            <p className="text-sm mt-1" style={{ color: "var(--muted)" }}>
              Rellenamos lo que ya sabemos. Tú solo eliges tu contraseña y aceptas la política.
            </p>
          </div>
        </div>

        <ol className="space-y-2" aria-label="Progreso del registro">
          {MILESTONES.map((m) => {
            const isDone = milestones.has(m.key);
            const isCurrent =
              !isDone &&
              (m.key === "device"
                ? /equipo|modelo|elige/i.test(state.step)
                : m.key === "account"
                  ? /paso 1|paso 2|política|politica/i.test(state.step) || state.submitting
                  : false);
            return (
              <li key={m.key} className="flex items-center gap-2.5 text-sm">
                {isDone ? (
                  <Check size={16} className="shrink-0" style={{ color: "var(--good)" }} aria-hidden />
                ) : isCurrent ? (
                  <Loader2 size={16} className="shrink-0 animate-spin" style={{ color: "var(--warn)" }} aria-hidden />
                ) : (
                  <Circle size={16} className="shrink-0" style={{ color: "#98a2b3" }} aria-hidden />
                )}
                <span
                  style={{
                    color: isDone ? "var(--good)" : isCurrent ? "var(--text)" : "var(--muted)",
                    fontWeight: isCurrent ? 600 : 400,
                  }}
                >
                  {m.label}
                </span>
                {m.key === "device" && (
                  <span className="text-[10px] mono ml-auto" style={{ color: "var(--muted)" }}>
                    {org.org}
                  </span>
                )}
              </li>
            );
          })}
        </ol>

        {state.step && (
          <p className="mt-3 text-xs" style={{ color: "var(--muted)" }}>
            Estás en: <span style={{ color: "var(--text)" }}>{state.step}</span>
          </p>
        )}
      </div>

      {/* Error de validacion del portal. El texto es el real de #msg: es
          accionable ("Revisa tu cedula venezolana: son solo los numeros..."),
          asi que lo mostramos tal cual en vez de inventar otro. */}
      {isError && state.message && (
        <div
          className="p-4 rounded-xl text-sm"
          style={{
            background: "rgba(192,38,78,0.12)",
            border: "1px solid rgba(192,38,78,0.3)",
            color: "var(--bad)",
          }}
          role="alert"
        >
          <p className="font-semibold mb-1">Revisa este dato:</p>
          <p>{state.message}</p>
        </div>
      )}

      {saveError && (
        <div
          className="p-4 rounded-xl text-sm"
          style={{
            background: "rgba(199,119,0,0.12)",
            border: "1px solid rgba(199,119,0,0.3)",
            color: "var(--warn)",
          }}
          role="alert"
        >
          {saveError}
        </div>
      )}
      {/* Datos ya rellenados. Se muestran por si el usuario quiere copiarlos
          a mano (por ejemplo si el iframe no llego a cargar). */}
      <details className="glass rounded-2xl p-4">
        <summary className="text-sm font-semibold cursor-pointer" style={{ color: "var(--text)" }}>
          Ya rellenamos estos datos por ti
        </summary>
        <ul className="mt-3 space-y-1.5">
          {summary.map((item) => (
            <li key={item.label} className="flex items-center gap-2 text-sm">
              <span className="shrink-0" style={{ color: "var(--muted)" }}>
                {item.label}:
              </span>
              <span className="mono truncate" style={{ color: "var(--text)" }}>
                {item.value}
              </span>
              <button
                type="button"
                onClick={() => copy(item.label, item.value)}
                className="ml-auto shrink-0 text-xs underline"
                style={{ color: "var(--muted)" }}
                aria-label={`Copiar ${item.label}`}
              >
                {copied === item.label ? "¡Copiado!" : "copiar"}
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[11px]" style={{ color: "var(--muted)" }}>
          <Copy size={11} className="inline mr-1" aria-hidden />
          Tu contraseña, la política y el botón de envío los pones tú.
        </p>
      </details>

      {/* El portal embebido. sandbox NO se usa: registro.html necesita
          Supabase Auth (top-level navigation a app.html tras confirmar) y
          localStorage compartido con la pagina padre. El aislamiento real lo
          aporta el proxy, que solo sirve una allowlist de paginas. */}
      <div className="glass rounded-2xl overflow-hidden">
        <div className="px-4 py-2.5 flex items-center justify-between" style={{ borderBottom: "1px solid var(--line)" }}>
          <span className="text-xs font-semibold" style={{ color: "var(--muted)" }}>
            Portal de EmpowerLink
          </span>
          <a
            href={`https://app.empowerlinkbpo.com/validacion.html?org=${encodeURIComponent(org.org)}`}
            target="_blank"
            rel="noreferrer"
            className="text-xs inline-flex items-center gap-1"
            style={{ color: "var(--muted)" }}
          >
            Abrir aparte <ExternalLink size={12} />
          </a>
        </div>
        <iframe
          ref={frameRef}
          src={src}
          title="Registro en EmpowerLink"
          className="w-full border-0 bg-white"
          style={{ height: "min(72vh, 680px)", display: "block" }}
        />
      </div>

      {saving && (
        <p className="text-center text-xs" style={{ color: "var(--muted)" }}>
          Guardando tu registro…
        </p>
      )}
      {confirmed && !saveError && (
        <p className="text-center text-xs" style={{ color: "var(--good)" }}>
          ¡Listo! Tu cuenta quedó registrada.
        </p>
      )}
    </div>
  );
}
