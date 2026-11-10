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
import clsx from "clsx";
import { Copy, ExternalLink } from "lucide-react";
import type { FormState } from "../types";
import { markEmpowerlinkAccountCreated, updateEmpowerlinkRegistration } from "../supabaseClient";
import { buildPrefillSummary, buildPrefillValues } from "./prefill";
import { EJEMPLO_CONTRASENA, RESUMEN_REGLAS, explicarErrorPortal, textosDe } from "./portalCoach";
import { useEmpowerBridge } from "./useEmpowerBridge";
import { proxyUrlFor, type OrgResolution } from "./org";

/**
 * Pantallas donde el portal esta pidiendo la cuenta: la clave, la politica y el
 * envio. El bridge reporta `screenPassword` mientras el campo de contrasena esta
 * a la vista, y `data-paso=1` / `gateCk` en el resto de ese bloque.
 */
function esPantallaDeCuenta(step: string): boolean {
  return /screenpassword|paso 1|pol.tica/i.test(step);
}

/** El campo de contrasena esta a la vista: hay que poder recordar la regla. */
function esPantallaDeContrasena(step: string): boolean {
  return /screenpassword/i.test(step);
}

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
      // Guardar todos los campos de seguimiento de EmpowerLink. El RPC ya
      // escribio empowerlink_account_created_at y empowerlink_email_sent_at;
      // aqui rellenamos los campos de auditoria que el RPC no toca.
      try {
        await updateEmpowerlinkRegistration(applicationId, {
          status: "ok",
          org: org.org,
          error: null,
          attempts: 1,
          emailSentAt: emailSent ? new Date().toISOString() : null,
          accountCreatedAt: new Date().toISOString(),
        });
      } catch (trackErr) {
        // El marcado critico ya ocurrio. Un fallo de tracking no debe bloquear
        // al usuario ni impedir que vea la pantalla final.
        console.error("updateEmpowerlinkRegistration (ok) failed:", trackErr);
      }
      onDone({ emailSent });
    } catch (e) {
      console.error("markEmpowerlinkAccountCreated failed:", e);
      // Intentar registrar el error de tracking aunque el RPC haya fallado.
      try {
        await updateEmpowerlinkRegistration(applicationId, {
          status: "error",
          org: org.org,
          error: e instanceof Error ? e.message : String(e),
          attempts: 1,
        });
      } catch (trackErr) {
        console.error("updateEmpowerlinkRegistration (error) failed:", trackErr);
      }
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
  //
  // Desde el arreglo del 2026-09-27 esto es inofensivo pero casi nunca hace
  // falta: `push` no escribe hasta que el bridge se presento, y a los 700 ms el
  // iframe casi siempre sigue cargando (o sea, este intento se descarta sin
  // ruido en consola). El handshake real es el 'ping'/'ready' del bridge, que si
  // llega tarde. Se conserva por si el bridge no cargara.
  useEffect(() => {
    const t = window.setTimeout(() => sendPrefill(), 700);
    return () => window.clearTimeout(t);
  }, [sendPrefill]);

  // Marcar el inicio del registro de EmpowerLink cuando el usuario entra al
  // asistente. Idempotente: si el componente se monta dos veces (recarga), el
  // segundo intento puede actualizar started_at pero no duplica nada.
  useEffect(() => {
    if (!applicationId) return;
    let started = false;
    const iniciar = async () => {
      try {
        await updateEmpowerlinkRegistration(applicationId, {
          status: "started",
          org: org.org,
          attempts: 1,
          startedAt: new Date().toISOString(),
        });
        started = true;
      } catch (e) {
        // No bloquear la UI por un fallo de tracking de inicio.
        console.error("updateEmpowerlinkRegistration (start) failed:", e);
      }
    };
    iniciar();
    return () => {
      // Al desmontar, si nunca se inicio, no hacer nada. Si se inicio y el
      // usuario se fue sin terminar, started_at queda como marca de abandono.
    };
  }, [applicationId, org.org]);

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
  const doneCount = MILESTONES.filter((m) => milestones.has(m.key)).length;
  // Que hito esta en curso. La pantalla de la contrasena cuenta como "cuenta",
  // porque el bridge la reporta aparte para poder recordar la regla.
  const isCurrentKey = (key: MilestoneKey) =>
    !milestones.has(key) &&
    (key === "device"
      ? /equipo|modelo|elige|confirma/i.test(state.step)
      : key === "account"
        ? esPantallaDeCuenta(state.step) || state.submitting
        : false);

  /**
   * Que le toca hacer al usuario ahora.
   *
   * En la pantalla de la contrasena se le da la regla, porque el portal solo
   * anuncia "Mínimo 8 caracteres" y la complejidad la descubre el usuario cuando
   * le rechazan la clave con un texto en ingles. El hint del portal ya esta bajo
   * el campo; esto es el mismo recordatorio aqui arriba, que es donde se mira
   * primero.
   */
  const accion = (() => {
    if (confirmed) return null;
    if (esPantallaDeContrasena(state.step)) {
      return `Elige tu contraseña: ${RESUMEN_REGLAS}. Ejemplo: ${EJEMPLO_CONTRASENA}`;
    }
    if (esPantallaDeCuenta(state.step)) {
      return "Elige tu contraseña, acepta la política y pulsa «Crear mi cuenta».";
    }
    if (/equipo|modelo|elige|confirma/i.test(state.step)) {
      return "Confirma que tu equipo es el que vas a usar para grabar.";
    }
    if (state.step) return "Continúa en el formulario de abajo.";
    return "Empieza abajo: confirma tu equipo para crear la cuenta.";
  })();

  /**
   * Que dice el error del portal, en palabras del usuario.
   *
   * El portal responde en ingles y esconde la causa real entre parentesis
   * ("... (Detalle: Password is known to be weak and easy to guess)"). Con la
   * traduccion, lo importante va arriba; el texto crudo queda plegado para
   * soporte. Si no se reconoce el error, `explicacion` es null y se muestra
   * tal cual: mejor el original en ingles que inventar una causa.
   */
  const explicacion = useMemo(() => explicarErrorPortal(state.message), [state.message]);

  /**
   * Que le falta a la contrasena, en palabras.
   *
   * Derivado durante el render con useMemo: depende solo de los ids, y asi el
   * array mantiene la misma referencia entre renders mientras no cambie nada.
   * De ahi sale el texto de la puerta, sin duplicar la lista de requisitos.
   */
  const faltan = useMemo(() => textosDe(state.contrasenaFaltan), [state.contrasenaFaltan]);

  return (
    <div className="space-y-3">
      {/* ---- Cabecera compacta: el progreso no debe robar altura al
             formulario, que es lo que el usuario tiene que operar. ---- */}
      <div className="glass rounded-2xl p-4 fade-in">
        <div className="flex items-center gap-2 mb-3">
          <span className="text-xl leading-none" aria-hidden>
            🤝
          </span>
          <h2 className="text-[15px] font-bold grad-text flex-1 min-w-0 truncate">
            Crea tu cuenta en EmpowerLink
          </h2>
          <span className="text-[9px] mono shrink-0" style={{ color: "var(--muted)" }}>
            {org.org}
          </span>
        </div>

        {/* Barra de 5 segmentos: intuitiva de un vistazo, sin ocupar 5 filas. */}
        <div
          className="flex gap-1.5"
          role="img"
          aria-label={`Progreso: ${doneCount} de ${MILESTONES.length} pasos`}
        >
          {MILESTONES.map((m) => {
            const isDone = milestones.has(m.key);
            const isCurrent = !isDone && isCurrentKey(m.key);
            return (
              <div
                key={m.key}
                title={m.label}
                className={clsx(
                  "h-1.5 flex-1 rounded-full transition-all duration-300",
                  isDone && "step-done",
                  isCurrent && "step-active",
                  !isDone && !isCurrent && "step-dot"
                )}
              />
            );
          })}
        </div>

        <p className="text-xs mt-2" style={{ color: "var(--muted)" }}>
          {doneCount}/{MILESTONES.length}
          {state.step && <> · {state.step}</>}
        </p>
      </div>

      {/* ---- EL FORMULARIO, PRIMERO Y CON MAYOR PESO VISUAL ---- */}
      <div className="glass rounded-2xl overflow-hidden fade-in">
        <div
          className="px-3.5 py-2 flex items-center justify-between"
          style={{ borderBottom: "1px solid var(--line)" }}
        >
          <span className="text-[11px] font-semibold" style={{ color: "var(--text)" }}>
            Formulario de registro
          </span>
          <a
            href={`https://app.empowerlinkbpo.com/validacion.html?org=${encodeURIComponent(org.org)}`}
            target="_blank"
            rel="noreferrer"
            className="text-[11px] inline-flex items-center gap-1"
            style={{ color: "var(--muted)" }}
          >
            Abrir aparte <ExternalLink size={11} />
          </a>
        </div>
        <iframe
          ref={frameRef}
          src={src}
          title="Registro en EmpowerLink"
          className="w-full border-0 bg-white block"
          style={{ height: "min(74vh, 760px)" }}
        />
      </div>

      {/* ---- Lo que el usuario tiene que hacer, justo debajo del campo ---- */}
      {accion && (
        <div
          className="px-4 py-3 rounded-2xl text-[13px] flex items-start gap-2.5"
          style={{
            background: "rgba(183,156,255,0.14)",
            border: "1px solid rgba(114,87,199,0.2)",
            color: "#44337a",
          }}
        >
          <span aria-hidden>👆</span>
          <span>{accion}</span>
        </div>
      )}

      {/* ---- La contrasena: puerta ------------------------------------------
          Mientras falte un requisito NO se deja continuar. El bridge ya
          intercepta el envio dentro del iframe, asi que esto no es solo
          decoracion: es el aviso de por que el boton no avanzaba.

          Se enumeran los requisitos que faltan EN CONCRETO ("te falta una
          minuscula"), no un "contrasena invalida" generico: el problema que
          motivo todo esto era no saber que corregir. Los textos salen de
          REGLAS_CONTRASENA, la misma lista que se pinta bajo el campo. */}
      {esPantallaDeContrasena(state.step) && state.contrasenaCumple === true && (
        <p className="text-[13px] font-semibold" style={{ color: "var(--good)" }}>
          ✓ Tu contraseña cumple los requisitos. Ya puedes crear la cuenta.
        </p>
      )}
      {esPantallaDeContrasena(state.step) && state.contrasenaCumple === false && faltan.length > 0 && (
        <div
          className="p-3.5 rounded-2xl text-[13px]"
          style={{
            background: "rgba(192,38,78,0.10)",
            border: "1px solid rgba(192,38,78,0.28)",
            color: "var(--bad)",
          }}
          role="alert"
        >
          <p className="font-semibold">Todavía no puedes continuar</p>
          <p className="mt-0.5">
            {faltan.length === 1 ? "Te falta:" : "Te faltan:"} {faltan.join(", ")}.
          </p>
          <p className="mt-1 text-[12px]" style={{ color: "var(--muted)" }}>
            El portal no avisaba qué pedía, así que se bloqueó el envío para
            dejarte adivinar. Corrige la contraseña y vuelve a intentar.
          </p>
        </div>
      )}

      {/* ---- Errores del portal -------------------------------------------
          Cuando se reconoce la causa, se explica arriba y el texto crudo del
          portal queda plegado: el usuario no tiene que leer ingles ni adivinar,
          y soporte sigue teniendo la frase exacta. Si no se reconoce, se
          muestra el original tal cual (nunca inventamos una causa). */}
      {isError && state.message && (
        <div
          className="p-4 rounded-2xl text-[13px]"
          style={{
            background: "rgba(192,38,78,0.12)",
            border: "1px solid rgba(192,38,78,0.3)",
            color: "var(--bad)",
          }}
          role="alert"
        >
          <p className="font-semibold mb-1">
            {explicacion ? explicacion.titulo : "Revisa este dato:"}
          </p>
          {explicacion ? (
            <>
              <p>{explicacion.detalle}</p>
              {explicacion.pasos.length > 0 && (
                <ul className="mt-1.5 space-y-0.5 list-disc pl-4">
                  {explicacion.pasos.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
              )}
              {explicacion.ejemplo && (
                <p className="mt-1.5">
                  Ejemplo: <code className="mono px-1 rounded">{explicacion.ejemplo}</code>
                </p>
              )}
              <details className="mt-2">
                <summary className="cursor-pointer text-xs" style={{ color: "var(--muted)" }}>
                  Texto que escribió el portal
                </summary>
                <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                  {state.message}
                </p>
              </details>
            </>
          ) : (
            <p>{state.message}</p>
          )}
        </div>
      )}

      {saveError && (
        <div
          className="p-4 rounded-2xl text-[13px]"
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

      {/* ---- Datos de respaldo: PLEGADO. Es la red de seguridad para cuando
             el iframe no carga o algun campo no se relleno, no la vista
             principal. Por eso va debajo del formulario. ---- */}
      <details className="glass rounded-2xl p-4">
        <summary
          className="text-[13px] font-semibold cursor-pointer flex items-center gap-1.5"
          style={{ color: "var(--muted)" }}
        >
          <Copy size={12} aria-hidden />
          ¿No se rellenó algún campo? Copiar mis datos aquí
        </summary>
        <ul className="mt-3 space-y-1.5">
          {summary.map((item) => (
            <li key={item.label} className="flex items-center gap-2 text-[13px]">
              <span className="shrink-0" style={{ color: "var(--muted)" }}>
                {item.label}:
              </span>
              <span className="mono truncate" style={{ color: "var(--text)" }}>
                {item.value}
              </span>
              <button
                type="button"
                onClick={() => copy(item.label, item.value)}
                className="ml-auto shrink-0 text-[11px] underline"
                style={{ color: "var(--muted)" }}
                aria-label={`Copiar ${item.label}`}
              >
                {copied === item.label ? "¡Copiado!" : "copiar"}
              </button>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-[11px]" style={{ color: "var(--muted)" }}>
          Tu contraseña, la política y el botón de envío los pones tú.
        </p>
      </details>
    </div>
  );
}
