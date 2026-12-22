// ============================================================
// Onboarding nuevo — ByP Solutions BPO (con sandbox)
// Ruta: /aitrainer/onboarding/  y  /aitrainer/onboarding/?sandbox=1
// ============================================================

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";
import { CheckCircle2, Loader2, ShieldAlert, Sparkles } from "lucide-react";
import TaskCatalog from "./components/TaskCatalog";
import ContractStep from "./components/ContractStep";
import { ZOOM_OFFICES } from "../../apply/zoomOffices";
import { sandboxAPI } from "./flow/sandbox";
import { realAPI } from "./flow/api";
import type { API, Entorno, Equipo, LeadDraft, Paso, Referrer, Task, Verificacion } from "./flow/types";

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL as string | undefined) || "https://gqairkxdsezjodrlvsue.supabase.co";
const SUPABASE_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || "";

const search = new URLSearchParams(window.location.search);
const SANDBOX = search.get("sandbox") === "1" || window.location.pathname.endsWith("/sandbox");
const API: API = SANDBOX ? sandboxAPI : realAPI;

const EMPTY_DRAFT: LeadDraft = {
  nombre: "", email: "", nacionalidad: "V", cedula: "", telefono: "", fechaNacimiento: "",
  referidoPor: "", equipo: "iphone", equipoVerificacion: "no_verificable", entorno: "residencial",
  password: "", paso: "cedula", updatedAt: new Date().toISOString(),
};

function emptyInvite() {
  return { id: "", token: "", email: "", inviteUrl: undefined, statusToken: undefined, onRoster: false, invitationComplete: false };
}

export default function App() {
  const [boot, setBoot] = useState<"loading" | "ready" | "error">("loading");
  const [step, setStep] = useState<Paso>("cedula");
  const [draft, setDraft] = useState<LeadDraft>(EMPTY_DRAFT);
  const [office, setOffice] = useState<any>(null);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [invite, setInvite] = useState<ReturnType<typeof emptyInvite>>(emptyInvite);
  const [status, setStatus] = useState<{ estado: string; en_roster?: boolean } | null>(null);
  const [popup, setPopup] = useState<Window | null>(null);
  const [minuto, setMinuto] = useState<{ email?: string; password?: string; created?: boolean } | null>(null);
  const [orderVerified, setOrderVerified] = useState(false);
  const [contratoHash, setContratoHash] = useState("");
  const [signature, setSignature] = useState<string | null>(null);
  const [showTasks, setShowTasks] = useState(false);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [referrers, setReferrers] = useState<Referrer[]>([]);
  const [selectedOffice, setSelectedOffice] = useState<any>(null);

  const popupRef = useRef<Window | null>(null);
  const pollRef = useRef<number | undefined>(undefined);
  const apiRef = useRef<API>(API);

  useEffect(() => {
    apiRef.current = API;
  }, [API]);

  // --- boot / resume ----------------------------------------------------
  useEffect(() => {
    (async () => {
      try {
        const token = search.get("lead") || localStorage.getItem("byp_onboarding_token");
        let lead: any = null;
        if (token) {
          lead = await apiRef.current.get(token);
        }
        if (lead) {
          localStorage.setItem("byp_onboarding_token", lead.token);
          const d: LeadDraft = {
            nombre: lead.nombre, email: lead.email, nacionalidad: lead.nacionalidad, cedula: lead.cedula,
            telefono: lead.telefono, fechaNacimiento: lead.fecha_nacimiento || "", referidoPor: lead.referido_por || "",
            equipo: lead.equipo, equipoVerificacion: lead.equipo_verificacion, entorno: lead.entorno,
            password: "", paso: (lead.estado as Paso) || "cedula",
            headmountChoice: lead.headmount_choice, headmountOrder: lead.headmount_order, headmountPaid: lead.headmount_paid,
            orderVerified: lead.headmount_paid ? true : false, office: lead.oficina, contratoHash: lead.contrato_hash,
            updatedAt: lead.creado_at,
          };
          setDraft(d);
          setStep(d.paso);
          if (lead.minute_email) setMinuto({ email: lead.minute_email, password: lead.minute_password, created: true });
          if (lead.headmount_choice === "propio") setMinuto({ email: lead.minute_email, password: lead.minute_password, created: true });
          setOffice(lead.oficina);
          setContratoHash(lead.contrato_hash || "");
        } else {
          const saved = localStorage.getItem("byp_onboarding_draft");
          if (saved) {
            try { setDraft({ ...EMPTY_DRAFT, ...JSON.parse(saved) }); } catch { /* ignore */ }
          }
        }
        if (SANDBOX) {
          const { referrers, tasks } = await Promise.all([apiRef.current.referrers(), apiRef.current.tasks(draft.entorno)]);
          setReferrers(referrers);
          setTasks(tasks);
        }
      } catch (e) {
        setError("No se pudo cargar tu solicitud. Intenta de nuevo.");
      } finally {
        setBoot("ready");
      }
    })();
  }, []);

  // --- persist draft ----------------------------------------------------
  useEffect(() => {
    if (draft.paso === "cedula") return;
    localStorage.setItem("byp_onboarding_draft", JSON.stringify({ ...draft, updatedAt: new Date().toISOString() }));
  }, [draft]);

  // --- helpers ----------------------------------------------------------
  const setErrorMsg = useCallback((m: string) => { setError(m); setNotice(""); }, []);
  const setNoticeMsg = useCallback((m: string) => { setNotice(m); setError(""); }, []);

  const stepLabel = (p: Paso) => ({
    cedula: "Cédula de identidad", email: "Correo electrónico", device: "Verificación de dispositivo",
    details: "Tus datos", entorno: "Entorno de trabajo", popup: "Verificación de cuenta",
    creando: "Creando tu cuenta", headmount: "Headmount", comprar: "Compra de headmount",
    comodato: "Contrato de comodato", revision: "Revisión",
  }[p]);

  const steps: Paso[] = ["cedula","email","device","details","entorno","popup","creando","headmount","comprar","comodato","revision"];

  const validarCedulaVE = async (nacionalidad: "V" | "E", cedula: string) => {
    const { validateCedulaVE } = await import("../../apply/cedulaVE");
    return validateCedulaVE(nacionalidad, cedula);
  };

  // --- steps ------------------------------------------------------------
  const renderCedula = () => {
    const [nacionalidad, setNacionalidad] = useState(draft.nacionalidad);
    const [cedula, setCedula] = useState(draft.cedula);
    const [nombre, setNombre] = useState(draft.nombre);
    const [lookupDone, setLookupDone] = useState(false);
    const [lookupError, setLookupError] = useState(false);

    const consultar = async () => {
      const dig = cedula.replace(/\D/g, "").slice(0, 8);
      if (dig.length < 6) { setLookupError(true); return; }
      setBusy(true);
      try {
        const res = await validarCedulaVE(nacionalidad as "V" | "E", cedula);
        if (res.success && res.data) {
          setNombre(res.data.fullName || nombre);
          setDraft({ ...draft, nombre: res.data.fullName || nombre, nacionalidad, cedula: dig });
          setLookupDone(true);
          setLookupError(false);
        } else {
          setLookupError(true);
        }
      } catch { setLookupError(true); } finally { setBusy(false); }
    };

    return (
      <section className="space-y-3">
        <label className="block text-sm font-bold text-slate-700">Nacionalidad</label>
        <select value={nacionalidad} onChange={(e) => setNacionalidad(e.target.value as "V" | "E")} className="w-full rounded-lg border p-2">
          <option value="V">Venezolano (V)</option>
          <option value="E">Extranjero (E)</option>
        </select>
        <label className="block text-sm font-bold text-slate-700 mt-2">Número de cédula</label>
        <input value={cedula} onChange={(e) => setCedula(e.target.value)} placeholder="V-12345678" className="w-full rounded-lg border p-2" />
        <button onClick={consultar} disabled={busy} className="w-full rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {busy ? "Consultando…" : "Consultar cédula"}
        </button>
        {lookupError && <p className="text-sm text-red-600">No se encontró en el padrón. Puedes escribir tu nombre y continuar.</p>}
        {lookupDone && <p className="text-sm text-green-600">Datos consultados del padrón electoral.</p>}
        <label className="block text-sm font-bold text-slate-700 mt-2">Nombre completo</label>
        <input value={nombre} onChange={(e) => { setNombre(e.target.value); setDraft({ ...draft, nombre: e.target.value }); }} placeholder="Tu nombre completo" className="w-full rounded-lg border p-2" required />
        <p className="text-xs text-slate-500">Paso 1 de 10 · Tu cédula solo se usa para autocompletar tu nombre.</p>
        <div className="flex justify-end">
          <button onClick={() => { if (nombre.trim()) { setDraft({ ...draft, nombre }); setStep("email"); } }} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">Continuar</button>
        </div>
      </section>
    );
  };

  const renderEmail = () => {
    const [email, setEmail] = useState(draft.email);
    return (
      <section className="space-y-3">
        <label className="block text-sm font-bold text-slate-700">Correo electrónico</label>
        <input type="email" value={email} onChange={(e) => { setEmail(e.target.value); setDraft({ ...draft, email: e.target.value.toLowerCase() }); }} placeholder="tucorreo@ejemplo.com" className="w-full rounded-lg border p-2" />
        <p className="text-xs text-slate-500">Paso 2 de 10 · Usa el correo que usarás como operador.</p>
        <div className="flex justify-between">
          <button onClick={() => setStep("cedula")} className="text-sm text-slate-500">← Volver</button>
          <button onClick={() => { if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setStep("device"); } else setErrorMsg("Correo inválido"); }} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">Continuar</button>
        </div>
      </section>
    );
  };

  const renderDevice = () => {
    const [equipo, setEquipo] = useState<Equipo>("iphone");
    const [verificado, setVerificado] = useState<Verificacion>("no_verificable");
    const [detalle, setDetalle] = useState("");
    const [blocked, setBlocked] = useState(false);

    const elegir = async (e: Equipo) => {
      setBusy(true);
      try {
        const { detectEquipo, verificarSeleccion, pistaEquipo, clasificarEquipo } = await import("../../apply/device-check");
        const det = await detectEquipo();
        const v = verificarSeleccion(e, det);
        setEquipo(e);
        setVerificado(v.verificacion);
        setDetalle(v.detalle);
        setBlocked(v.veredicto === "bloqueo");
        setDraft({ ...draft, equipo: e, equipoVerificacion: v.verificacion });
      } catch { setBlocked(true); } finally { setBusy(false); }
    };

    return (
      <section className="space-y-3">
        <label className="block text-sm font-bold text-slate-700">¿Qué dispositivo usarás para trabajar?</label>
        <div className="grid grid-cols-3 gap-2">
          {["iphone","samsung","pixel"].map((e) => (
            <button key={e} onClick={() => elegir(e as Equipo)} disabled={busy} className={`rounded-lg border p-3 text-left ${equipo === e ? "bg-indigo-50 border-indigo-200" : "bg-white border-slate-200 hover:border-indigo-300"}`}>
              <div className="font-semibold text-slate-800">{e === "iphone" ? "iPhone" : e === "samsung" ? "Samsung Galaxy" : "Google Pixel"}</div>
              <div className="text-xs text-slate-500">Seleccionar</div>
            </button>
          ))}
        </div>
        {detalle && <p className="text-sm text-slate-600">{detalle}</p>}
        {blocked && <div className="rounded-lg border p-3" style={{ borderColor: "#fca5a5", background: "#fef2f2" }}><ShieldAlert size={16} className="mr-2" style={{ color: "#dc2626" }} /><span className="text-sm text-red-700">Dispositivo no compatible. Usa iPhone 12+, Pixel 6+ o Galaxy S21+.</span></div>}
        <p className="text-xs text-slate-500">Paso 3 de 10 · Verificamos que tu equipo cumpla el requisito mínimo.</p>
        <div className="flex justify-between">
          <button onClick={() => setStep("email")} className="text-sm text-slate-500">← Volver</button>
          <button onClick={() => { if (verificado !== "bloqueado") setStep("details"); else setErrorMsg("Corrige el dispositivo para continuar"); }} disabled={verificado === "bloqueado"} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Continuar</button>
        </div>
      </section>
    );
  };

  const renderDetails = () => {
    const [telefono, setTelefono] = useState(draft.telefono);
    const [fecha, setFecha] = useState(draft.fechaNacimiento);
    const [referido, setReferido] = useState(draft.referidoPor);
    const [pass1, setPass1] = useState(password);
    const [pass2, setPass2] = useState(confirmPassword);

    const hoy = new Date().toISOString().slice(0, 10);
    const dieciochoAtras = new Date(); dieciochoAtras.setFullYear(dieciochoAtras.getFullYear() - 18);
    const max18 = dieciochoAtras.toISOString().slice(0, 10);

    return (
      <section className="space-y-3">
        <label className="block text-sm font-bold text-slate-700">Teléfono de contacto</label>
        <input value={telefono} onChange={(e) => { setTelefono(e.target.value); setDraft({ ...draft, telefono: e.target.value }); }} placeholder="+58 412 000 0000" className="w-full rounded-lg border p-2" />
        <label className="block text-sm font-bold text-slate-700 mt-2">Fecha de nacimiento</label>
        <input type="date" value={fecha} onChange={(e) => { setFecha(e.target.value); setDraft({ ...draft, fechaNacimiento: e.target.value }); }} max={max18} className="w-full rounded-lg border p-2" required />
        <label className="block text-sm font-bold text-slate-700 mt-2">Referido por (opcional)</label>
        <select value={referido} onChange={(e) => { setReferido(e.target.value); setDraft({ ...draft, referidoPor: e.target.value }); }} className="w-full rounded-lg border p-2">
          <option value="">Ninguno</option>
          {referrers.map((r) => <option key={r.email} value={r.email}>{r.nombre} ({r.email})</option>)}
        </select>
        <label className="block text-sm font-bold text-slate-700 mt-2">Define tu contraseña para Minute</label>
        <input type={draft.showPassword ? "text" : "password"} value={pass1} onChange={(e) => { setPass1(e.target.value); setPassword(e.target.value); }} placeholder="Mínimo 8 caracteres" className="w-full rounded-lg border p-2" />
        <label className="block text-sm font-bold text-slate-700 mt-2">Confirma tu contraseña</label>
        <input type={draft.showPassword ? "text" : "password"} value={pass2} onChange={(e) => setPass2(e.target.value)} placeholder="Repite la contraseña" className="w-full rounded-lg border p-2" />
        <button type="button" onClick={() => setDraft({ ...draft, showPassword: !draft.showPassword })} className="text-xs text-indigo-600">{draft.showPassword ? "Ocultar" : "Mostrar"} contraseña</button>
        <p className="text-xs text-slate-500">Esta clave solo la usas tú para entrar a la app de Minute. No se comparte con nadie.</p>
        <p className="text-xs text-slate-500">Paso 4 de 10 · Debes ser mayor de 18 años.</p>
        <div className="flex justify-between">
          <button onClick={() => setStep("device")} className="text-sm text-slate-500">← Volver</button>
          <button onClick={() => {
            if (telefono.length < 7) return setErrorMsg("Teléfono inválido");
            if (!fecha || new Date(fecha) > new Date(max18)) return setErrorMsg("Debes ser mayor de 18 años");
            if (pass1.length < 8) return setErrorMsg("La contraseña debe tener al menos 8 caracteres");
            if (pass1 !== pass2) return setErrorMsg("Las contraseñas no coinciden");
            setDraft({ ...draft, telefono, fechaNacimiento: fecha, referidoPor: referido });
            setStep("entorno");
          }} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">Continuar</button>
        </div>
      </section>
    );
  };

  const renderEntorno = () => {
    const [ent, setEnt] = useState(draft.entorno);
    return (
      <section className="space-y-3">
        <label className="block text-sm font-bold text-slate-700">Entorno comercial</label>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {["residencial","comercial"].map((e) => (
            <button key={e} onClick={() => { setEnt(e as Entorno); setDraft({ ...draft, entorno: e as Entorno }); }} className={`rounded-lg border p-4 text-left ${ent === e ? "bg-indigo-50 border-indigo-200" : "bg-white border-slate-200 hover:border-indigo-300"}`}>
              <div className="font-semibold text-slate-800">{e === "residencial" ? "Residencial" : "Comercial"}</div>
              <div className="text-xs text-slate-500">{e === "residencial" ? "Tareas en hogares y zonas residenciales" : "Tareas en comercios y locales"}</div>
            </button>
          ))}
        </div>
        <TaskCatalog type={ent as Entorno} />
        <p className="text-xs text-slate-500">Paso 5 de 10 · Solo es informativo: no se muestran tarifas aquí.</p>
        <div className="flex justify-between">
          <button onClick={() => setStep("details")} className="text-sm text-slate-500">← Volver</button>
          <button onClick={() => setStep("popup")} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">Continuar</button>
        </div>
      </section>
    );
  };

  const renderPopup = () => {
    const abrir = async () => {
      setBusy(true);
      try {
        const res = await apiRef.current.fieldmotionStart(draft.nombre, draft.email);
        setInvite(res);
        localStorage.setItem("byp_onboarding_status_token", res.statusToken || "");
        const popup = window.open("about:blank", "_blank", "popup=yes,width=520,height=760,resizable=yes,scrollbars=yes");
        if (!popup) { setNotice("Tu navegador bloqueó la ventana. Permite las ventanas emergentes y vuelve a intentarlo."); setBusy(false); return; }
        popupRef.current = popup;
        setPopup(popup);
        popup.document.write('<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>BYP · Verificación</title><style>body{font-family:system-ui;background:#0b1020;color:#f4f6fb;display:grid;place-items:center;height:100vh;margin:0}</style></head><body><div style="text-align:center"><strong style="color:#65d9bf">BYP SOLUTIONS</strong><p style="margin-top:12px">Completa tu registro en esta ventana.</p><p style="margin-top:8px">Cuando termines, cierra esta ventana y volveremos aquí automáticamente.</p><button onclick="window.close()" style="margin-top:16px;padding:10px 18px;background:#7257c7;border:none;color:#fff;border-radius:8px;cursor:pointer">Cerrar cuando hayas terminado</button></div></body></html>');
        popup.document.close();
        if (res.inviteUrl) { try { popup.location.replace(res.inviteUrl); } catch { popup.location.href = res.inviteUrl; } }
        setNotice("Completa el registro en la ventana nueva. BYP cerrará la ventana cuando confirme tu alta.");
        startPolling();
      } catch (e: any) { setErrorMsg(e.message || "No se pudo abrir la verificación"); } finally { setBusy(false); }
    };

    const startPolling = () => {
      window.clearInterval(pollRef.current);
      pollRef.current = window.setInterval(async () => {
        if (!invite.external_id) return;
        try {
          const s = await apiRef.current.fieldmotionStatus(invite.statusToken || "", invite.external_id);
          setStatus({ estado: s.estado, en_roster: s.en_roster });
          if (s.en_roster || s.invite_complete) {
            window.clearInterval(pollRef.current);
            pollRef.current = undefined;
            try { if (popup && !popup.closed) popup.close(); } catch {}
            setPopup(null);
            setStep("creando");
          }
        } catch { /* retry silently */ }
      }, 2000);
    };

    return (
      <section className="space-y-3">
        <p className="text-sm text-slate-600">Para continuar, verifica tu identidad en la plataforma de registro. Se abrirá una ventana nueva; al terminar, vuelve aquí y crearás tu cuenta automáticamente.</p>
        <div className="flex justify-between">
          <button onClick={() => setStep("entorno")} className="text-sm text-slate-500">← Volver</button>
          <button onClick={abrir} disabled={busy} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Abriendo…" : "Abrir verificación de cuenta"}</button>
        </div>
        {status && (
          <div className="rounded-lg border p-3" style={{ borderColor: "#bbf7d0", background: "#f0fdf4" }}>
            <CheckCircle2 size={16} className="mr-2" style={{ color: "#15803d" }} /><span className="text-sm text-green-700">{status.en_roster ? "Cuenta verificada en el roster" : `Estado: ${status.estado}`}</span>
          </div>
        )}
        <p className="text-xs text-slate-500">Paso 6 de 10 · Esta verificación nunca pide tu contraseña de Minute.</p>
      </section>
    );
  };

  const renderCreando = () => {
    const crear = async () => {
      setBusy(true);
      try {
        const res = await apiRef.current.minuteCreate(invite.token || draft.email, draft.email, password, draft.entorno);
        if (res.ok) {
          setMinuto({ email: res.email, password: res.password, created: true });
          setDraft({ ...draft, minutoCreado: true });
          setStep("headmount");
        } else {
          setErrorMsg(res.error || "No se pudo crear la cuenta de Minute");
        }
      } catch (e: any) { setErrorMsg(e.message || "Error creando la cuenta"); } finally { setBusy(false); }
    };

    return (
      <section className="space-y-3 p-4" style={{ background: "#0f172a", borderRadius: "12px", color: "#fff" }}>
        <div className="flex items-center gap-2 mb-2"><Sparkles size={20} style={{ color: "#a78bfa" }} /><span className="font-semibold">Configurando tu cuenta</span></div>
        <p className="text-sm text-slate-300 mb-4">Por favor espera mientras creamos tu cuenta de Minute en segundo plano.</p>
        <div className="space-y-2">
          <div className="flex items-center gap-2"><span className="text-[11px] text-slate-400">✓</span><span className="text-sm">Cuenta de Field Motion verificada</span></div>
          <div className="flex items-center gap-2"><span className="text-[11px] text-indigo-400">{busy ? <Loader2 className="animate-spin" size={16} /> : "⚡"}</span><span className="text-sm">Creando tu cuenta de Minute</span></div>
          <div className="flex items-center gap-2"><span className="text-[11px] text-slate-400">○</span><span className="text-sm">Preparando tus accesos</span></div>
        </div>
        <button onClick={crear} disabled={busy || !password} className="mt-4 w-full rounded-lg bg-indigo-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {busy ? "Creando…" : "Crear mi cuenta de Minute"}
        </button>
        {!password && <p className="text-xs text-slate-400 mt-2">Define tu contraseña en el paso anterior para continuar.</p>}
      </section>
    );
  };

  const renderHeadmount = () => {
    const elegir = (c: any) => {
      setDraft({ ...draft, headmountChoice: c });
      setStep(c === "propio" ? "revision" : c === "comprar" ? "comprar" : "comodato");
    };
    return (
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-slate-800">¿Tienes ya un soporte para la cabeza (arnes / headmount)?</h2>
        <p className="text-sm text-slate-600">Esta decisión no se puede cambiar después de enviar la solicitud.</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <button onClick={() => elegir("propio")} className="rounded-lg border p-4 text-left bg-indigo-50 border-indigo-200">
            <div className="font-semibold text-slate-800">Sí, ya tengo uno propio</div>
            <div className="text-xs text-slate-500">Te mostramos tus credenciales de Minute al terminar</div>
          </button>
          <button onClick={() => elegir("comprar")} className="rounded-lg border p-4 text-left bg-white border-slate-200 hover:border-indigo-300">
            <div className="font-semibold text-slate-800">No, adquirir uno en ByP</div>
            <div className="text-xs text-slate-500">Compra en Mercado Libre y aplica a comodato</div>
          </button>
        </div>
        <p className="text-xs text-slate-500">Paso 7 de 10</p>
      </section>
    );
  };

  const renderComprar = () => {
    const [order, setOrder] = useState(draft.headmountOrder || "");
    const comprar = async () => {
      setBusy(true);
      try {
        const res = await apiRef.current.verifyOrder(order, draft.email);
        if (res.verified) {
          setOrderVerified(true);
          setDraft({ ...draft, headmountOrder: order, headmountPaid: true });
          setNotice("Orden verificada. Ahora aplica a comodato.");
        } else {
          setErrorMsg(res.reason || "No se pudo verificar la orden");
        }
      } catch (e: any) { setErrorMsg(e.message || "Error verificando la orden"); } finally { setBusy(false); }
    };

    return (
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-slate-800">Compra tu headmount</h2>
        <p className="text-sm text-slate-600">Compra el soporte de cabeza en Mercado Libre. Al completar 51 horas de producción en tu primer mes, se te reembolsa el valor del headmount ($20) en USDt junto con tu cobro, en la fecha de pago correspondiente. Pagas $20 BCV, recuperas $20 USDt.</p>
        <div className="border rounded-lg p-3 mb-3">
          <a href="https://articulo.mercadolibre.com.ve/MLV-1036389314-soporte-para-la-cabeza-headmount-arnes-para-celular-ajustable-y-comodo-_JM?searchVariation=209013145153" target="_blank" rel="noopener noreferrer" className="block text-indigo-600 hover:underline text-sm font-semibold">Abrir Mercado Libre (popup recomendado)</a>
          <p className="text-xs text-slate-500 mt-1">Cierra la ventana de compra y vuelve aquí para continuar.</p>
        </div>
        <label className="block text-sm font-bold text-slate-700">Número de orden de Mercado Libre</label>
        <input value={order} onChange={(e) => setOrder(e.target.value)} placeholder="MLV-12345678" className="w-full rounded-lg border p-2" />
        <p className="text-xs text-slate-500">Ejemplo: MLV-1036389314</p>
        <div className="flex justify-between">
          <button onClick={() => setStep("headmount")} className="text-sm text-slate-500">← Volver</button>
          <button onClick={comprar} disabled={busy || !order} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Verificando…" : "Ya hice mi compra"}</button>
        </div>
        {orderVerified && (
          <>
            <p className="text-sm text-green-600">Orden verificada.</p>
            <button onClick={() => setStep("comodato")} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white">Aplicar a comodato</button>
          </>
        )}
      </section>
    );
  };

  const renderComodato = () => {
    const hoy = new Date();
    const inicio = `${hoy.getDate()} de ${["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"][hoy.getMonth()]} de ${hoy.getFullYear()}`;
    const fin = new Date(hoy); fin.setMonth(fin.getMonth() + 1);
    const finStr = `${fin.getDate()} de ${["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"][fin.getMonth()]} de ${fin.getFullYear()}`;

    const vars = { nombre: draft.nombre, cedula: draft.nacionalidad + "-" + draft.cedula, direccion: (office?.oficina || "") + " - " + (office?.ciudad || ""), oficina: office?.oficina || "", inicio, fin };

    return (
      <section className="space-y-3 p-2">
        <h2 className="text-lg font-bold text-slate-800">Contrato de comodato</h2>
        <label className="block text-sm font-bold text-slate-700 mt-2">Oficina ZOOM para retirar el headmount</label>
        <select value={office?.oficina || ""} onChange={(e) => {
          const o = ZOOM_OFFICES.find((x) => x.nombre === e.target.value);
          setOffice(o ?? null);
        }} className="w-full rounded-lg border p-2">
          <option value="">Selecciona una oficina</option>
          {ZOOM_OFFICES.map((o) => (
            <option key={o.nombre} value={o.nombre}>{o.nombre} — {o.ciudad}, {o.estado}</option>
          ))}
        </select>
        {office && <p className="text-xs text-slate-500">{office.direccion}</p>}
        <ContractStep vars={vars} onSign={(png) => {
          setSignature(png);
          if (SANDBOX) {
            setDraft({ ...draft, office, contratoHash: "sandbox-hash-" + draft.email, contratoFirmadoAt: new Date().toISOString() });
            setContratoHash("sandbox-hash-" + draft.email);
            setStep("revision");
          }
        }} />
        <p className="text-xs text-slate-500">Paso 9 de 10 · Firma el contrato para finalizar tu solicitud.</p>
      </section>
    );
  };

  const renderRevision = () => {
    const finalizar = async () => {
      setBusy(true);
      try {
        const d = { ...draft, office, contratoHash, contratoFirmadoAt: new Date().toISOString() };
        const res = await apiRef.current.submit(d, invite.token || localStorage.getItem("byp_onboarding_token") || "");
        setNotice("Solicitud enviada. Está en revisión; un supervisor la aprobará.");
        setStep("revision");
      } catch (e: any) { setErrorMsg(e.message || "No se pudo enviar la solicitud"); } finally { setBusy(false); }
    };

    return (
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-slate-800">Tu solicitud está en revisión</h2>
        <p className="text-sm text-slate-600">Un supervisor revisará tus datos y aprobará el envío del headmount. Puedes cerrar y volver más tarde; tu progreso se guarda.</p>
        {minuto && (
          <div className="rounded-lg border p-3 mb-3" style={{ borderColor: "#bbf7d0", background: "#f0fdf4" }}>
            <CheckCircle2 size={16} className="mr-2" style={{ color: "#15803d" }} /><span className="text-sm text-green-700">Cuenta de Minute creada: {minuto.email}</span>
            <p className="text-xs text-slate-600 mt-1">Descarga la app de Minute (App Store o Google Play) e inicia sesión con tu correo y la contraseña que definiste.</p>
          </div>
        )}
        <div className="flex justify-between">
          <button onClick={() => setStep("headmount")} className="text-sm text-slate-500">← Modificar</button>
          <button onClick={finalizar} disabled={busy || !minuto?.created} className="rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{busy ? "Enviando…" : "Enviar solicitud"}</button>
        </div>
      </section>
    );
  };

  const renderStep = () => {
    switch (step) {
      case "cedula": return renderCedula();
      case "email": return renderEmail();
      case "device": return renderDevice();
      case "details": return renderDetails();
      case "entorno": return renderEntorno();
      case "popup": return renderPopup();
      case "creando": return renderCreando();
      case "headmount": return renderHeadmount();
      case "comprar": return renderComprar();
      case "comodato": return renderComodato();
      case "revision": return renderRevision();
    }
  };

  if (boot === "loading") return <div className="p-6">Cargando…</div>;
  if (boot === "error") return <div className="p-6 text-red-600">{error}</div>;

  return (
    <main className="max-w-[460px] mx-auto p-4 min-h-screen" style={{ fontFamily: "system-ui, -apple-system, Segoe UI, Roboto, sans-serif" }}>
      <header className="mb-4 flex items-center gap-2">
        <span style={{ fontWeight: "800", fontSize: "18px", color: "#172033" }}>BYP</span>
        <span style={{ fontSize: "13px", color: "#6b7280" }}>Solutions BPO · Registro de operador</span>
        {SANDBOX && <span className="ml-auto text-[10px] uppercase tracking-wider text-red-500 font-bold">SANDBOX</span>}
      </header>
      <div className="mb-2 text-xs text-slate-500">{stepLabel(step)}</div>
      <div className="flex gap-1 mb-3">
        {steps.map((s, i) => (
          <div key={s} className={`h-1.5 rounded-full ${steps.indexOf(step) > i ? "bg-indigo-200" : steps.indexOf(step) === i ? "bg-indigo-600" : "bg-slate-200"}`} style={{ flex: 1 }}></div>
        ))}
      </div>
      <div className="rounded-xl border p-5" style={{ borderColor: "rgba(0,0,0,0.08)", background: "#fff" }}>
        {error && <p className="mb-3 text-sm text-red-600" role="alert">{error}</p>}
        {notice && <p className="mb-3 text-sm text-green-600">{notice}</p>}
        {renderStep()}
      </div>
      <footer className="mt-4 text-xs text-slate-500 text-center">ByP Solutions BPO · {SANDBOX ? "Entorno de pruebas (no envía datos reales)" : "Producción"}</footer>
    </main>
  );
}
