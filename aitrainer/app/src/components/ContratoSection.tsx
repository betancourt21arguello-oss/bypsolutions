import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  ExternalLink,
  FileSignature,
  Loader2,
  Lock,
  RefreshCw,
} from "lucide-react";
import type { AppSession } from "../types";

const API_BASE = "/aitrainer/app/api";

export interface ContratoInfo {
  tipo: string;
  /** "vincular" | "registro" | "empowerlink" — decide cómo se firma. */
  modo: string;
  url: string;
  camino?: string | null;
  appUrl?: string;
  org?: string;
  reclutador?: string;
  pasos?: Record<string, string>;
}

export interface CuentaEmpowerlink {
  ok: boolean;
  email?: string;
  password?: string | null;
  ya_creada?: boolean;
  confirmacion_requerida?: boolean;
  url?: string;
  validacionUrl?: string;
  pasos?: Record<string, string>;
  needPassword?: boolean;
  message?: string;
  error?: string;
  retryable?: boolean;
}

export interface ContratoEstado {
  cargado: boolean;
  contrato: ContratoInfo | null;
  firmado_at: string | null;
  camino: string | null;
  estado: string | null;
  zero_touch: boolean;
  minute_listo: boolean;
  bloqueado: boolean;
  /** "listo" | "creando" | "error" | "pendiente" — alta de Minute en el backend. */
  minute_estado: string;
  /** true si la cuenta de Minute se acaba de crear en esta sesión. */
  minute_nueva: boolean;
}

const VACIO: ContratoEstado = {
  cargado: false,
  contrato: null,
  firmado_at: null,
  camino: null,
  estado: null,
  zero_touch: false,
  minute_listo: false,
  bloqueado: false,
  minute_estado: "pendiente",
  minute_nueva: false,
};

function cabecera(session: AppSession) {
  return { Authorization: `Bearer ${session.idToken}` };
}

/**
 * Estado del contrato del agente (paso final del onboarding).
 *
 * El enlace depende del camino asignado en Inicia — STRIKER → /vincular,
 * VANGUARDIA → /registro, OVERCLOCK → cuenta de EmpowerLink creada en el backend
 * — y la app se muestra bloqueada hasta que exista evidencia de la firma.
 */
/** Alta (o realinear) de la cuenta de Minute hecha por el backend. */
export async function asegurarCuentaMinute(session: AppSession): Promise<{ ok: boolean; ya_existe?: boolean; error?: string }> {
  const res = await fetch(`${API_BASE}/contrato/minute`, {
    method: "POST",
    headers: { ...cabecera(session), "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  const data = (await res.json().catch(() => null)) as { ok?: boolean; ya_existe?: boolean; error?: string } | null;
  if (!data) return { ok: false, error: `HTTP ${res.status}` };
  return { ok: data.ok === true, ya_existe: Boolean(data.ya_existe), error: data.error };
}

export function useContrato(session: AppSession | null) {
  const [estado, setEstado] = useState<ContratoEstado>(VACIO);
  const [marca, setMarca] = useState(0);
  const intentado = useRef("");

  const refrescar = useCallback(() => setMarca((m) => m + 1), []);

  useEffect(() => {
    if (!session) {
      setEstado(VACIO);
      return;
    }
    let vivo = true;
    fetch(`${API_BASE}/contrato`, { headers: cabecera(session) })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: Partial<ContratoEstado> | null) => {
        if (!vivo) return;
        const e = { ...VACIO, ...(data || {}), cargado: true };
        if (e.minute_listo) e.minute_estado = "listo";
        setEstado(e);
      })
      .catch(() => {
        if (vivo) setEstado({ ...VACIO, cargado: true });
      });
    return () => {
      vivo = false;
    };
  }, [session, marca]);

  // Cierre zero-touch garantizado: si el registro está aprobado y la cuenta de
  // Minute no quedó creada (Minute caído en el registro, lead histórico sin
  // organización), el backend la crea con la clave que el agente eligió. Se
  // intenta una sola vez por sesión para no golpear el servicio.
  useEffect(() => {
    if (!session || !estado.cargado || !estado.contrato) return;
    if (estado.estado !== "aprobado" && estado.estado !== "activo") return;
    const clave = `${session.email}|${estado.estado}|${estado.minute_listo ? 1 : 0}`;
    if (intentado.current === clave) return;
    intentado.current = clave;
    let vivo = true;
    if (!estado.minute_listo) setEstado((prev) => ({ ...prev, minute_estado: "creando" }));
    void asegurarCuentaMinute(session)
      .then((res) => {
        if (!vivo) return;
        if (res.ok) {
          const recien = !estado.minute_listo && !res.ya_existe;
          setEstado((prev) => ({
            ...prev,
            minute_listo: true,
            minute_estado: "listo",
            minute_nueva: recien,
          }));
        } else {
          setEstado((prev) => ({ ...prev, minute_estado: "error" }));
        }
      })
      .catch(() => {
        if (vivo) setEstado((prev) => ({ ...prev, minute_estado: "error" }));
      });
    return () => {
      vivo = false;
    };
  }, [session, estado.cargado, estado.minute_listo, estado.contrato, estado.estado]);

  return { estado, refrescar };
}

/** Alta de la cuenta de EmpowerLink hecha por el backend (OVERCLOCK). */
export async function crearCuentaEmpowerlink(session: AppSession): Promise<CuentaEmpowerlink> {
  const res = await fetch(`${API_BASE}/contrato/empowerlink`, {
    method: "POST",
    headers: { ...cabecera(session), "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  const data = (await res.json().catch(() => null)) as CuentaEmpowerlink | null;
  if (!data) return { ok: false, error: `HTTP ${res.status}` };
  return data;
}

function CopiarValor({ label, valor }: { label: string; valor: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="mt-2 rounded-xl border border-black/10 bg-black/[0.03] p-2.5 dark:border-white/15 dark:bg-white/[0.06]">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] uppercase tracking-wide opacity-60">{label}</span>
        <button
          type="button"
          onClick={() => {
            void navigator.clipboard
              ?.writeText(valor)
              .then(() => setCopiado(true))
              .catch(() => setCopiado(false));
          }}
          className="inline-flex items-center gap-1 text-[11px] font-semibold"
        >
          <Copy className="h-3.5 w-3.5" />
          {copiado ? "Copiado" : "Copiar"}
        </button>
      </div>
      <p className="mt-0.5 break-all font-mono text-sm">{valor}</p>
    </div>
  );
}

/** Tarjeta de credenciales de EmpowerLink entregada una sola vez. */
export function CredencialesEmpowerlink({ cuenta }: { cuenta: CuentaEmpowerlink }) {
  return (
    <div className="mt-3">
      <p className="text-xs opacity-70">
        {cuenta.ya_creada
          ? "Tu cuenta de EmpowerLink ya estaba creada. Entra con el correo que usaste en Inicia."
          : "Creamos tu cuenta de EmpowerLink. Guarda estos datos: es la única vez que se muestran."}
      </p>
      {cuenta.email && <CopiarValor label="Correo" valor={cuenta.email} />}
      {cuenta.password && <CopiarValor label="Contraseña" valor={cuenta.password} />}
      {cuenta.confirmacion_requerida && !cuenta.ya_creada && (
        <p className="mt-2 text-[11px] opacity-70">
          EmpowerLink puede pedirte confirmar el correo: abre tu bandeja (y spam) y toca el enlace antes de entrar.
        </p>
      )}
      <div className="mt-3 flex flex-wrap gap-2">
        <a
          href={cuenta.pasos?.app || cuenta.url || "https://app.empowerlinkbpo.com/app"}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded-xl bg-[var(--accent,#2563eb)] px-4 py-2 text-sm font-semibold text-white"
        >
          Entrar a EmpowerLink <ExternalLink className="h-4 w-4" />
        </a>
        {cuenta.pasos?.capacitacion && (
          <a
            href={cuenta.pasos.capacitacion}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-xl border border-black/10 px-3 py-2 text-sm font-semibold dark:border-white/15"
          >
            Capacitación <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
        {cuenta.pasos?.firma && (
          <a
            href={cuenta.pasos.firma}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-xl border border-black/10 px-3 py-2 text-sm font-semibold dark:border-white/15"
          >
            Firmar <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
        {cuenta.validacionUrl && (
          <a
            href={cuenta.validacionUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-xl border border-black/10 px-3 py-2 text-sm font-semibold dark:border-white/15"
          >
            Validación <ExternalLink className="h-3.5 w-3.5" />
          </a>
        )}
      </div>
    </div>
  );
}

interface SeccionProps {
  session: AppSession;
  estado: ContratoEstado;
  onRefrescar: () => void;
}

/** Sección "Firmar contrato" (perfil del agente). */
export function ContratoSection({ session, estado, onRefrescar }: SeccionProps) {
  const [cuenta, setCuenta] = useState<CuentaEmpowerlink | null>(null);
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!estado.cargado || !estado.contrato) return null;
  const { contrato, firmado_at: firmado } = estado;
  const esEmpowerlink = contrato.modo === "empowerlink";

  const crear = async () => {
    setError(null);
    setCreando(true);
    try {
      const res = await crearCuentaEmpowerlink(session);
      if (res.ok) {
        setCuenta(res);
        onRefrescar();
      } else {
        setCuenta(res.needPassword ? res : null);
        setError(res.error || res.message || "No pudimos crear tu cuenta de EmpowerLink. Inténtalo de nuevo.");
      }
    } catch {
      setError("Sin conexión con el servidor. Inténtalo de nuevo.");
    } finally {
      setCreando(false);
    }
  };

  return (
    <section className="glass p-4">
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl">
          {firmado ? (
            <CheckCircle2 className="h-5 w-5 text-emerald-600" />
          ) : (
            <FileSignature className="h-5 w-5" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">Contrato de agente</p>
          <p className="text-xs opacity-70">
            {firmado
              ? "Ya registraste tu firma. Puedes revisar tu contrato de nuevo."
              : esEmpowerlink
                ? "Un último paso: creamos tu cuenta de EmpowerLink y firmas ahí tu contrato."
                : "Falta firmar tu contrato para completar tu registro."}
          </p>

          {!esEmpowerlink && (
            <a
              href={contrato.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-2 rounded-xl bg-[var(--accent,#2563eb)] px-4 py-2 text-sm font-semibold text-white"
            >
              {firmado ? "Ver contrato" : "Firmar contrato"} <ExternalLink className="h-4 w-4" />
            </a>
          )}

          {esEmpowerlink && !cuenta && (
            <button
              type="button"
              onClick={() => void crear()}
              disabled={creando}
              className="mt-3 inline-flex items-center gap-2 rounded-xl bg-[var(--accent,#2563eb)] px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
            >
              {creando ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSignature className="h-4 w-4" />}
              {creando ? "Creando tu cuenta..." : firmado ? "Ver mi cuenta" : "Crear mi cuenta y firmar"}
            </button>
          )}

          {esEmpowerlink && cuenta && <CredencialesEmpowerlink cuenta={cuenta} />}

          {!firmado && estado.minute_estado === "creando" && (
            <p className="mt-2 flex items-center gap-1.5 text-xs opacity-70">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Preparando tu cuenta de Minute...
            </p>
          )}
          {!firmado && estado.minute_estado === "error" && (
            <p className="mt-2 flex items-center gap-1.5 text-xs opacity-70">
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              No pudimos completar tu cuenta de Minute. Puedes firmar igual y lo resolvemos por WhatsApp.
            </p>
          )}
          {estado.minute_nueva && (
            <p className="mt-2 text-xs opacity-70">
              Creamos tu cuenta de Minute con el correo y la contraseña que usaste en tu registro.
            </p>
          )}

          {error && (
            <p className="mt-2 flex items-start gap-1.5 text-xs text-red-600">
              <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" />
              {error}
            </p>
          )}

          {firmado && esEmpowerlink && !cuenta && (
            <a
              href={contrato.appUrl || contrato.url}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-2 rounded-xl border border-black/10 px-3 py-2 text-sm font-semibold dark:border-white/15"
            >
              Entrar a EmpowerLink <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </div>
    </section>
  );
}

/**
 * Pantalla bloqueada: el agente ya está aprobado pero no firmó su contrato.
 * La app no muestra métricas hasta la firma (diseño de bloqueo explícito).
 */
export function ContratoBloqueado({ session, estado, onRefrescar, onLogout }: SeccionProps & { onLogout: () => void }) {
  const [cuenta, setCuenta] = useState<CuentaEmpowerlink | null>(null);
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const contrato = estado.contrato;
  const esEmpowerlink = contrato?.modo === "empowerlink";

  const crear = async () => {
    setError(null);
    setCreando(true);
    try {
      const res = await crearCuentaEmpowerlink(session);
      if (res.ok) {
        setCuenta(res);
        onRefrescar();
      } else {
        setCuenta(res.needPassword ? res : null);
        setError(res.error || res.message || "No pudimos crear tu cuenta de EmpowerLink. Inténtalo de nuevo.");
      }
    } catch {
      setError("Sin conexión con el servidor. Inténtalo de nuevo.");
    } finally {
      setCreando(false);
    }
  };

  return (
    <div className="rise mx-auto flex min-h-[100dvh] w-full max-w-[540px] flex-col justify-center px-4 py-10">
      <div className="glass relative overflow-hidden p-6 text-center">
        <div
          className="pointer-events-none absolute inset-x-0 -top-16 h-40 opacity-40"
          style={{ background: "radial-gradient(closest-side, rgba(37,99,235,.35), transparent)" }}
          aria-hidden="true"
        />
        <div
          className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl"
          style={{ background: "var(--grad, linear-gradient(135deg,#2563eb,#22d3ee))", boxShadow: "var(--glow)" }}
        >
          <Lock className="h-7 w-7 text-white" />
        </div>
        <h2 className="mt-4 text-xl font-extrabold">Falta un paso: firma tu contrato</h2>
        <p className="mt-2 text-sm opacity-75">
          Tu registro fue aprobado y tu cuenta de captura ya existe. Para desbloquear tus métricas, tu turno y tus
          pagos, firma el contrato. Toma menos de 2 minutos.
        </p>

        {!esEmpowerlink && contrato && (
          <a
            href={contrato.url}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent,#2563eb)] px-4 py-3 text-sm font-bold text-white"
          >
            Firmar contrato <ExternalLink className="h-4 w-4" />
          </a>
        )}

        {esEmpowerlink && !cuenta && (
          <button
            type="button"
            onClick={() => void crear()}
            disabled={creando}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[var(--accent,#2563eb)] px-4 py-3 text-sm font-bold text-white disabled:opacity-60"
          >
            {creando ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileSignature className="h-4 w-4" />}
            {creando ? "Creando tu cuenta..." : "Crear mi cuenta de EmpowerLink y firmar"}
          </button>
        )}

        {esEmpowerlink && cuenta && (
          <div className="text-left">
            <CredencialesEmpowerlink cuenta={cuenta} />
          </div>
        )}

        {error && (
          <p className="mt-3 flex items-start justify-center gap-1.5 text-xs text-red-600">
            <AlertCircle className="mt-px h-3.5 w-3.5 shrink-0" />
            {error}
          </p>
        )}

        <div className="mt-4 flex items-center justify-center gap-4 text-xs">
          <button type="button" onClick={onRefrescar} className="inline-flex items-center gap-1.5 font-semibold">
            <RefreshCw className="h-3.5 w-3.5" /> Ya firmé, actualizar
          </button>
          <button type="button" onClick={onLogout} className="opacity-60">
            Cerrar sesión
          </button>
        </div>
      </div>
    </div>
  );
}
