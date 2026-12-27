import { useCallback, useEffect, useState } from "react";
import { RotateCcw } from "lucide-react";
import CedulaStep from "./steps/CedulaStep";
import EmailStep from "./steps/EmailStep";
import DeviceStep from "./steps/DeviceStep";
import DetailsStep from "./steps/DetailsStep";
import EntornoStep from "./steps/EntornoStep";
import PopupStep from "./steps/PopupStep";
import CreandoStep from "./steps/CreandoStep";
import HeadmountStep from "./steps/HeadmountStep";
import ComprarStep from "./steps/ComprarStep";
import ComodatoStep from "./steps/ComodatoStep";
import RevisionStep from "./steps/RevisionStep";
import { ONBOARDING_API, SANDBOX } from "./flow/mode";
import type { HeadmountChoice, LeadDraft, Paso, Referrer, ResumeLead } from "./flow/types";

const DRAFT_KEY = "byp_onboarding_draft";
const TOKEN_KEY = "byp_onboarding_token";
const PASSWORD_KEY = "byp_onboarding_password";

const EMPTY_DRAFT: LeadDraft = {
  nombre: "", email: "", nacionalidad: "V", cedula: "", telefono: "", fechaNacimiento: "",
  referidoPor: "", equipo: "iphone", equipoVerificacion: "no_verificable", entorno: "residencial",
  paso: "cedula", updatedAt: new Date().toISOString(),
};

const FLOW: Paso[] = ["cedula", "email", "device", "details", "entorno", "popup", "creando", "headmount", "comprar", "comodato", "revision"];
const FORM_STEPS: Paso[] = ["cedula", "email", "device", "details", "entorno", "popup", "headmount", "comprar", "comodato"];

const STEP_TITLE: Record<Paso, string> = {
  cedula: "Cédula de identidad",
  email: "Confirma tus datos",
  device: "Verificación de dispositivo",
  details: "Tus datos",
  entorno: "Entorno de trabajo",
  popup: "Verificación de cuenta",
  creando: "Creando tu cuenta",
  headmount: "Headmount",
  comprar: "Compra de headmount",
  comodato: "Contrato de comodato",
  revision: "Revisión",
};

function mapResumeStep(lead: ResumeLead): Paso {
  const estado = String(lead.estado || "");
  if (estado === "revision" || estado === "aprobado" || estado === "rechazado") return "revision";
  const paso = String(lead.paso || "");
  if (paso === "creando" && lead.minute_created_at) return "headmount";
  if ((FLOW as string[]).includes(paso)) return paso as Paso;
  if (estado === "headmount_pregunta" || estado === "cuenta_creada") {
    return lead.headmount_choice ? "revision" : "headmount";
  }
  if (estado === "en_popup") return "popup";
  if ((FLOW as string[]).includes(estado)) return estado as Paso;
  return "popup";
}

function leadToDraft(lead: ResumeLead): LeadDraft {
  return {
    ...EMPTY_DRAFT,
    nombre: lead.nombre || "",
    email: lead.email || "",
    nacionalidad: lead.nacionalidad || "V",
    cedula: lead.cedula || "",
    telefono: lead.telefono || "",
    fechaNacimiento: lead.fecha_nacimiento || "",
    referidoPor: lead.referido_por || "",
    equipo: lead.equipo || "iphone",
    equipoVerificacion: lead.equipo_verificacion || "no_verificable",
    entorno: lead.entorno || "residencial",
    headmountChoice: lead.headmount_choice || undefined,
    headmountOrder: lead.headmount_order || undefined,
    headmountPaid: lead.headmount_paid ?? undefined,
    orderVerified: Boolean(lead.headmount_paid),
    office: lead.oficina || undefined,
    paso: mapResumeStep(lead),
    updatedAt: lead.creado_at || new Date().toISOString(),
  };
}

export default function App() {
  const [boot, setBoot] = useState<"loading" | "ready" | "error">("loading");
  const [bootError, setBootError] = useState("");
  const [step, setStep] = useState<Paso>("cedula");
  const [draft, setDraft] = useState<LeadDraft>(EMPTY_DRAFT);
  const [password, setPasswordState] = useState("");
  const [confirm, setConfirm] = useState("");
  const [leadToken, setLeadTokenState] = useState("");
  const [minuto, setMinuto] = useState<{ email?: string; password?: string } | null>(null);
  const [referrers, setReferrers] = useState<Referrer[]>([]);

  const setLeadToken = useCallback((t: string) => {
    setLeadTokenState(t);
    try { localStorage.setItem(TOKEN_KEY, t); } catch { /* ignore */ }
  }, []);

  const setPassword = useCallback((v: string) => {
    setPasswordState(v);
    try { sessionStorage.setItem(PASSWORD_KEY, v); } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const params = new URLSearchParams(window.location.search);
        const token = params.get("lead") || localStorage.getItem(TOKEN_KEY) || "";
        let lead: ResumeLead | null = null;
        if (token) {
          try { lead = await ONBOARDING_API.get(token); } catch { lead = null; }
        }

        if (lead) {
          const d = leadToDraft(lead);
          if (!alive) return;
          setLeadToken(lead.token);
          setDraft(d);
          setStep(d.paso);
          setReanudado(d.paso === "comprar");
          if (lead.minute_email) setMinuto({ email: lead.minute_email, password: lead.minute_password || undefined });
          const savedPass = lead.minute_password || sessionStorage.getItem(PASSWORD_KEY) || "";
          if (savedPass) setPasswordState(savedPass);
        } else {
          const saved = localStorage.getItem(DRAFT_KEY);
          if (saved) {
            try {
              const parsed = JSON.parse(saved) as Partial<LeadDraft>;
              if (alive) setDraft({ ...EMPTY_DRAFT, ...parsed });
            } catch { /* ignore */ }
          }
          const savedPass = sessionStorage.getItem(PASSWORD_KEY) || "";
          if (savedPass) setPasswordState(savedPass);
        }

        const refs = await ONBOARDING_API.referrers().catch(() => []);
        if (alive) setReferrers(refs);
      } catch (e) {
        if (alive) {
          setBootError(e instanceof Error ? e.message : "No pudimos cargar tu solicitud.");
          setBoot("error");
          return;
        }
      } finally {
        if (alive) setBoot("ready");
      }
    })();
    return () => { alive = false; };
  }, [setLeadToken]);

  useEffect(() => {
    if (boot !== "ready") return;
    try { localStorage.setItem(DRAFT_KEY, JSON.stringify(draft)); } catch { /* ignore */ }
  }, [draft, boot]);

  const patch = useCallback((p: Partial<LeadDraft>) => {
    setDraft((prev) => ({ ...prev, ...p, updatedAt: new Date().toISOString() }));
  }, []);

  const navigate = useCallback((next: Paso, updateDraft = true) => {
    if (updateDraft) patch({ paso: next });
    setStep(next);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }, [patch]);

  const [reanudado, setReanudado] = useState(false);

  const cargarLead = useCallback(async (token: string) => {
    const lead = await ONBOARDING_API.get(token);
    if (!lead) throw new Error("No encontramos tu registro. Intenta nuevamente.");
    const d = leadToDraft(lead);
    setLeadToken(lead.token);
    setDraft(d);
    setStep(d.paso);
    setReanudado(d.paso === "comprar");
    if (lead.minute_email) setMinuto({ email: lead.minute_email, password: lead.minute_password || undefined });
    if (lead.minute_password) setPasswordState(lead.minute_password);
    window.scrollTo({ top: 0 });
  }, [setLeadToken]);

  const onEmailNext = useCallback(async (datos: { nombre: string; email: string }): Promise<string | null> => {
    try {
      const res = await ONBOARDING_API.iniciar({ ...datos, cedula: draft.cedula, nacionalidad: draft.nacionalidad });
      if (res.paso && res.paso !== "device") {
        await cargarLead(res.token);
        return null;
      }
      setLeadToken(res.token);
      patch({ nombre: datos.nombre, email: datos.email });
      navigate("device");
      return null;
    } catch (e) {
      return e instanceof Error ? e.message : "No pudimos guardar tu avance. Intenta nuevamente.";
    }
  }, [cargarLead, draft.cedula, draft.nacionalidad, navigate, patch, setLeadToken]);

  useEffect(() => {
    if (boot !== "ready" || !leadToken) return;
    if (step === "cedula" || step === "email") return;
    if (minuto && ["device", "details", "entorno", "popup"].includes(step)) return;
    void ONBOARDING_API.guardarPaso(leadToken, step, {
      nombre: draft.nombre,
      telefono: draft.telefono,
      fechaNacimiento: draft.fechaNacimiento,
      referidoPor: draft.referidoPor,
      equipo: draft.equipo,
      equipoVerificacion: draft.equipoVerificacion,
      entorno: draft.entorno,
    }).catch(() => {});
  }, [step, leadToken, boot]);

  const onChooseHeadmount = useCallback((choice: HeadmountChoice) => {
    patch({ headmountChoice: choice });
    if (choice === "propio") navigate("revision");
    else if (choice === "comprar") navigate("comprar");
    else navigate("comodato");
  }, [navigate, patch]);

  function reiniciarSandbox() {
    ONBOARDING_API.reset();
    try { sessionStorage.removeItem(PASSWORD_KEY); } catch { /* ignore */ }
    window.location.href = window.location.pathname + "?sandbox=1";
  }

  if (boot === "loading") {
    return (
      <main className="ob-shell">
        <div className="ob-boot">
          <img className="ob-brand-logo" src={`${import.meta.env.BASE_URL}img/logo.png`} alt="BYP Solutions BPO" />
          <p>Cargando tu registro…</p>
        </div>
      </main>
    );
  }

  if (boot === "error") {
    return (
      <main className="ob-shell">
        <div className="ob-card">
          <h1>No pudimos cargar tu registro</h1>
          <p className="ob-hint">{bootError}</p>
          <button type="button" className="btn-primary" onClick={() => window.location.reload()}>Reintentar</button>
        </div>
      </main>
    );
  }

  const formIdx = FORM_STEPS.indexOf(step);
  const fill = step === "revision" ? 100 : formIdx >= 0 ? Math.round((formIdx / FORM_STEPS.length) * 100) : 0;

  return (
    <main className="ob-shell">
      <header className="ob-topbar">
        <div className="ob-brand">
          <img className="ob-brand-logo" src={`${import.meta.env.BASE_URL}img/logo.png`} alt="BYP Solutions BPO" />
          <div>
            <strong>ByP Solutions BPO</strong>
            <small>Registro de operador</small>
          </div>
        </div>
        {SANDBOX && <span className="ob-sandbox-badge">Sandbox</span>}
      </header>

      <div className="ob-progress-wrap">
        <div className="ob-progress-head">
          <span>{step === "revision" && draft.headmountChoice !== "comodato" ? "Registro completo" : STEP_TITLE[step]}</span>
          {formIdx >= 0 && <small>Paso {formIdx + 1} de {FORM_STEPS.length}</small>}
          {step === "revision" && <small>{draft.headmountChoice === "comodato" ? "Último paso" : "Listo para grabar"}</small>}
        </div>
        <div className="ob-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={fill} aria-label="Progreso del registro">
          <span style={{ width: `${Math.max(fill, 4)}%` }} />
        </div>
      </div>

      <section className={`ob-card ${step === "creando" ? "ob-card--flush" : ""}`}>
        {step === "cedula" && (
          <CedulaStep draft={draft} patch={patch} onNext={() => navigate("email")} onResume={cargarLead} api={ONBOARDING_API} sandbox={SANDBOX} />
        )}
        {step === "email" && (
          <EmailStep draft={draft} onNext={onEmailNext} onBack={() => navigate("cedula")} />
        )}
        {step === "device" && (
          <DeviceStep draft={draft} patch={patch} onNext={() => navigate("details")} onBack={() => navigate("email")} sandbox={SANDBOX} />
        )}
        {step === "details" && (
          <DetailsStep
            draft={draft}
            patch={patch}
            password={password}
            setPassword={setPassword}
            confirm={confirm}
            setConfirm={setConfirm}
            referrers={referrers}
            onNext={() => navigate("entorno")}
            onBack={() => navigate("device")}
          />
        )}
        {step === "entorno" && (
          <EntornoStep draft={draft} patch={patch} onNext={() => navigate("popup")} onBack={() => navigate("details")} />
        )}
        {step === "popup" && (
          <PopupStep
            draft={draft}
            api={ONBOARDING_API}
            leadToken={leadToken}
            sandbox={SANDBOX}
            onDone={() => navigate("creando")}
            onBack={() => navigate("entorno")}
          />
        )}
        {step === "creando" && (
          <CreandoStep
            draft={draft}
            password={password}
            leadToken={leadToken}
            api={ONBOARDING_API}
            onDone={({ email, password: p }) => {
              setMinuto({ email, password: p });
              setPassword(p);
              navigate("headmount");
            }}
            onBack={() => navigate("details")}
          />
        )}
        {step === "headmount" && <HeadmountStep onChoose={onChooseHeadmount} />}
        {step === "comprar" && (
          <ComprarStep
            draft={draft}
            api={ONBOARDING_API}
            leadToken={leadToken}
            sandbox={SANDBOX}
            yaCompro={reanudado}
            onVerified={() => {
              patch({
                headmountChoice: "comprar",
                headmountOrder: undefined,
                headmountPaid: true,
                orderVerified: true,
                office: undefined,
                contratoHash: undefined,
                contratoFirmadoAt: undefined,
              });
              navigate("revision");
            }}
            onComodato={() => {
              patch({
                headmountChoice: "comodato",
                headmountOrder: undefined,
                headmountPaid: false,
                orderVerified: false,
              });
              navigate("comodato");
            }}
            onBack={() => navigate("headmount")}
          />
        )}
        {step === "comodato" && (
          <ComodatoStep draft={draft} patch={patch} onDone={() => navigate("revision")} onBack={() => navigate("comprar")} />
        )}
        {step === "revision" && (
          <RevisionStep
            draft={draft}
            minuto={minuto}
            api={ONBOARDING_API}
            leadToken={leadToken}
            onModify={() => navigate("headmount")}
          />
        )}
      </section>

      <footer className="ob-footer">
        <span>ByP Solutions BPO · {SANDBOX ? "Entorno de pruebas, no se envían datos reales" : "Registro oficial"}</span>
        {SANDBOX && (
          <button type="button" className="ob-reset" onClick={reiniciarSandbox}>
            <RotateCcw size={13} aria-hidden /> Reiniciar sandbox
          </button>
        )}
      </footer>
    </main>
  );
}
