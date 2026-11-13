import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, CheckCircle2, ShieldCheck, Smartphone } from "lucide-react";
import { clsx } from "clsx";
import {
  HAS_SUPABASE,
  supabase,
  checkRoster,
  tier2Start,
} from "./supabaseClient";
import { emptyForm, type FormState, type Tier2Status } from "./types";
import { I18N } from "./strings";
import { validateCedulaVE } from "../apply/cedulaVE";
import {
  detectEquipo,
  mensajeBloqueo,
  pistaEquipo,
  type DeviceDetection,
} from "../apply/device-check";

const LOGO = "https://bypsolutionsbpo.com/img/logo.png";

const SESSION_KEY = "nueva-cuenta:solicitud:v1";

interface StoredSession {
  id: string;
  token: string;
  digitos: string;
}

function readStoredSession(): StoredSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSession>;
    if (typeof parsed.id !== "string" || typeof parsed.token !== "string" || typeof parsed.digitos !== "string") {
      return null;
    }
    return parsed as StoredSession;
  } catch {
    return null;
  }
}

function writeStoredSession(session: StoredSession): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SESSION_KEY, JSON.stringify(session));
  } catch {}
}

function clearStoredSession(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SESSION_KEY);
  } catch {}
}

export default function NuevaCuentaApp() {
  const [form, setForm] = useState<FormState>(emptyForm());
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ id: string; token: string } | null>(null);
  const [busy, setBusy] = useState(false);

  // Dispositivo
  const [deviceDetection, setDeviceDetection] = useState<DeviceDetection | null>(null);
  const [deviceHint, setDeviceHint] = useState<string | null>(null);
  const [deviceBlocked, setDeviceBlocked] = useState(false);

  // Fila creada
  const [applicationId, setApplicationId] = useState<string | null>(null);
  const [formToken, setFormToken] = useState<string | null>(null);
  const applicationIdRef = useRef<string | null>(null);
  const formTokenRef = useRef<string | null>(null);

  const [fechaHoy] = useState(() => new Date().toLocaleDateString("es-VE", { weekday: "long", year: "numeric", month: "long", day: "numeric" }));

  const digitos = form.step0_cedula.replace(/\D/g, "");
  const cedulaCanonical = `${form.step0_cedula_nacionalidad}-${digitos}`;
  const email = form.step1_email.trim().toLowerCase();

  const update = useCallback((patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch })), []);

  const mostrarError = useCallback((msg: string) => {
    setError(msg);
  }, []);

  const mostrarExito = useCallback((id: string, token: string) => {
    setSuccess({ id, token });
    applicationIdRef.current = id;
    formTokenRef.current = token;
    setApplicationId(id);
    setFormToken(token);
    writeStoredSession({ id, token, digitos });
    clearStoredSession();
  }, [digitos]);

  useEffect(() => {
    setForm((f) => ({ ...f, user_agent: navigator.userAgent }));
    detectEquipo().then((d) => {
      setDeviceDetection(d);
      setDeviceHint(pistaEquipo(d));
    });
    fetch("https://api.ipify.org?format=json")
      .then((r) => r.json())
      .then((d) => setForm((f) => ({ ...f, ip_address: d.ip || "" })))
      .catch(() => {});
  }, []);

  // Validación CNE (complemento, nunca bloquea)
  useEffect(() => {
    if (digitos.length < 6) return;
    validateCedulaVE(form.step0_cedula_nacionalidad, digitos).then((r) => {
      if (r.success && r.data) {
        // Solo informativo; nunca bloquea el flujo
      }
    });
  }, [digitos, form.step0_cedula_nacionalidad]);

  const validarDispositivo = useCallback(() => {
    const det = deviceDetection;
    if (!det) return true;
    if (det.plataforma === "otro" || det.plataforma === "iphone_escritorio") {
      setDeviceBlocked(true);
      mostrarError(I18N.deviceBlocked);
      return false;
    }
    setDeviceBlocked(false);
    return true;
  }, [deviceDetection, mostrarError]);

  const crearCuenta = useCallback(async () => {
    setError(null);
    setSuccess(null);

    if (digitos.length < 6) {
      mostrarError(I18N.cedulaTooShort);
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      mostrarError(I18N.emailInvalid);
      return;
    }
    if (!validarDispositivo()) return;

    setBusy(true);
    try {
      const start = await tier2Start({
        idNumber: cedulaCanonical,
        email,
        recruiterId: null,
        reclutadorAlias: "",
        supervisor: "",
      });

      if (!start.ok || !start.id || !start.token) {
        const motivos: Record<string, string> = {
          invalid_cedula: I18N.invalidCedula,
          invalid_email: I18N.emailInvalid,
          email_taken: I18N.emailTakenOtherCedula,
          cedula_taken: I18N.cedulaTaken,
          already_complete: I18N.alreadyComplete,
        };
        mostrarError(motivos[start.reason || ""] || I18N.errorGeneric);
        setBusy(false);
        return;
      }

      applicationIdRef.current = start.id;
      formTokenRef.current = start.token;
      setApplicationId(start.id);
      setFormToken(start.token);

      // Roster check (mejor esfuerzo, nunca bloquea)
      await checkRoster(start.id, start.token).catch(() => {});

      mostrarExito(start.id, start.token);
    } catch (e) {
      console.error("tier2_start failed:", e);
      mostrarError(I18N.errorGeneric);
    } finally {
      setBusy(false);
    }
  }, [cedulaCanonical, email, digitos, form.step0_cedula, validarDispositivo, mostrarError, mostrarExito]);

  if (success) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4" style={{ background: "radial-gradient(1200px 650px at 85% -10%, rgba(183, 156, 255, 0.32), transparent 62%), radial-gradient(900px 520px at 0% 15%, rgba(154, 215, 229, 0.30), transparent 62%), radial-gradient(900px 700px at 50% 120%, rgba(255, 215, 186, 0.28), transparent 60%), linear-gradient(180deg, #fbfdff 0%, #f7fbff 52%, #fffaf6 100%)" }}>
        <div className="glass-strong p-8 max-w-md w-full text-center">
          <CheckCircle2 className="mx-auto w-12 h-12 text-emerald-400 mb-4" />
          <h1 className="text-2xl font-bold text-172033 mb-2">{I18N.successTitle}</h1>
          <p className="text-zinc-600 mb-6">{I18N.successMsg}</p>
          <button
            onClick={() => {
              setSuccess(null);
              setError(null);
              setForm(emptyForm());
              setDeviceDetection(null);
              setDeviceBlocked(false);
              applicationIdRef.current = null;
              formTokenRef.current = null;
              setApplicationId(null);
              setFormToken(null);
            }}
            className="btn btn-primary w-full"
          >
            Crear otra cuenta
          </button>
        </div>
      </div>
    );
  }

  const pasos = useMemo(
    () => [],
    []
  );

  return (
    <div className="min-h-screen flex items-center justify-center p-4" style={{ background: "radial-gradient(1200px 650px at 85% -10%, rgba(183, 156, 255, 0.32), transparent 62%), radial-gradient(900px 520px at 0% 15%, rgba(154, 215, 229, 0.30), transparent 62%), radial-gradient(900px 700px at 50% 120%, rgba(255, 215, 186, 0.28), transparent 60%), linear-gradient(180deg, #fbfdff 0%, #f7fbff 52%, #fffaf6 100%)" }}>
      <div className="glass-strong p-8 max-w-md w-full">
        <div className="flex items-center gap-3 mb-6">
          <ShieldCheck className="w-6 h-6 text-violet-300" />
          <span className="font-bold text-lg text-172033 grad-text">{I18N.brand}</span>
        </div>
        <h2 className="text-xl font-bold text-172033 mb-2">{I18N.welcomeTitle}</h2>
        <p className="text-zinc-600 mb-8">{I18N.welcomeSubtitle}</p>

        {error && (
          <div className="mb-6 p-4 rounded-12 bg-rose-400/10 border border-rose-400/20 text-rose-400 text-sm">
            {error}
          </div>
        )}

        <div className="space-y-4">
          <div>
            <label className="label block mb-2">{I18N.cedulaLabel}</label>
            <div className="flex gap-2">
              <select
                className="field flex-1"
                value={form.step0_cedula_nacionalidad}
                onChange={(e) => update({ step0_cedula_nacionalidad: e.target.value as "V" | "E" })}
              >
                <option value="V">V</option>
                <option value="E">E</option>
              </select>
              <input
                className="field flex-2 mono"
                type="text"
                placeholder={I18N.cedulaPh}
                value={form.step0_cedula}
                onChange={(e) => update({ step0_cedula: e.target.value })}
                maxLength="8"
              />
            </div>
            <p className="text-xs text-zinc-500 mt-1">{I18N.cedulaIntro}</p>
          </div>

          <div>
            <label className="label block mb-2">{I18N.emailLabel}</label>
            <input
              className="field"
              type="email"
              placeholder={I18N.emailPh}
              value={form.step1_email}
              onChange={(e) => update({ step1_email: e.target.value })}
            />
            <p className="text-xs text-zinc-500 mt-1">{I18N.emailIntro}</p>
          </div>

          {busy ? (
            <button disabled className="btn w-full py-3 font-bold btn-ghost opacity-50 cursor-not-allowed">
              <Smartphone className="w-4 h-4 mr-2 animate-spin" /> {I18N.creating}
            </button>
          ) : deviceBlocked ? (
            <button disabled className="btn w-full py-3 font-bold btn-ghost opacity-50 cursor-not-allowed">
              <ShieldCheck className="w-4 h-4 mr-2" /> {I18N.deviceBlocked}
            </button>
          ) : (
            <button
              onClick={crearCuenta}
              className="btn w-full py-3 font-bold btn-primary"
            >
              {I18N.createAccount} <ArrowRight className="w-4 h-4 ml-2" />
            </button>
          )}

          {deviceHint && !deviceBlocked && (
            <p className="text-xs text-zinc-500 mt-3 text-center">{deviceHint}</p>
          )}
        </div>

        <div className="mt-6 pt-6 border-t border-line/30 text-xs text-zinc-500 text-center">
          {I18N.deviceInvalid}
        </div>
      </div>
    </div>
  );
}
