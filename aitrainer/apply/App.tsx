import { useState, useEffect, useRef, useCallback } from "react";
import clsx from "clsx";
import { ArrowRight, Loader2 } from "lucide-react";
import {
  supabase,
  HAS_SUPABASE,
  saveApplication,
} from "./supabaseClient";
import { FormState } from "./types";
import {
  detectEquipo,
  mensajeBloqueo,
  pistaEquipo,
  type DeviceDetection,
  type PhoneChoice,
  verificarSeleccion,
} from "./device-check";
import { getRecruiterFromQuery, getReferrerFromQuery, searchRecruits, Recruit } from "./recruiters";
import { VENEZUELA } from "./venezuela";
import { ZOOM_OFFICES } from "./zoomOffices";
import EmpowerAssistant from "./assistant/EmpowerAssistant";
import { resolveEmpowerlinkOrg, type OrgResolution } from "./assistant/org";

type Step = 0 | 1 | 2 | 3 | "empowerlink" | "submitting" | "done" | "closed";

const I18N: Record<string, string> = {
  brand: "ByP Solutions",
  tagline: "Postúlate para unirte a nuestra red élite de talento virtual",
  welcomeTitle: "¡Bienvenid@ a ByP Solutions!",
  welcomeSubtitle:
    "Estamos emocionados de que quieras formar parte de nuestra red élite de talento virtual.",
  allianceNote: "Este es un proyecto en Alianza con EmpowerLink BPO",
  deviceDisclaimerTitle: "Aviso de Dispositivo",
  deviceDisclaimerBody:
    "Este formulario debe ser llenado desde el dispositivo que usarás para el trabajo. ¿Estás ingresando desde el dispositivo que usarás para el trabajo?",
  deviceYesOption:
    "Si, estoy utilizando el dispositivo que planeo utilizar en mi jornada de trabajo.",
  deviceNoOption: "No, no estoy en el dispositivo de trabajo",
  deviceSelectPh: "Selecciona tu modelo de dispositivo",
  deviceNotAdequate: "No estoy ingresando desde el dispositivo adecuado",
  deviceInvalid: "Este dispositivo no cumple con los requisitos (iPhone 12+, Galaxy S21+, Pixel 6+).",
  personalTitle: "Datos Personales",
  fullName: "Nombre y Apellido",
  fullNamePh: "ej. María Rodríguez",
  idNumber: "Cédula de Identidad",
  idNumberPh: "Ej: V-12345678",
  whatsapp: "Teléfono de Contacto",
  whatsappPh: "+58 414 555 1234",
  referredBy: "Referido Por",
  referredByPh: "Quién te refirió? (opcional)",
  locationTitle: "Ubicación",
  estado: "Estado",
  estadoPh: "Selecciona tu estado",
  municipio: "Municipio",
  municipioPh: "Selecciona tu municipio",
  parroquia: "Parroquia",
  parroquiaPh: "Selecciona tu parroquia",
  environmentType: "Tipo de Entorno",
  domesticEnv: "Entorno Doméstico (Casa)",
  commercialEnv: "Entorno Comercial / Negocio",
  businessName: "Nombre y Rubro del Negocio",
  businessNamePh: "Ej: Tienda el Sol - Retail",
  zoomOfficeTitle: "Oficina de Retiro ZOOM",
  zoomOfficeInstruction: "Indica la oficina ZOOM donde retirarás tu equipo de grabación (head mount). Puedes escribirla o seleccionarla de la lista.",
  zoomOfficeModeWrite: "Escribe la oficina de ZOOM",
  zoomOfficeModeSelect: "Selecciona la oficina de Zoom",
  zoomOfficeLabel: "Escribe la oficina de ZOOM",
  zoomOfficePh: "Escribe la oficina ZOOM...",
  zoomOfficeSelectLabel: "Selecciona la oficina de Zoom",
  zoomOfficeSelectPh: "Selecciona tu oficina de Zoom",
  summaryTitle: "Confirma tu contacto interno",
  summarySubtitle: "Revisa tus datos antes de continuar al portal oficial de EmpowerLink.",
  submitting: "Guardando tu solicitud, por favor espera...",
  redirecting: "Te llevamos al portal de EmpowerLink...",
  submittedTitle: "¡Cuenta creada!",
  submittedMsg:
    "Tu cuenta de EmpowerLink quedó creada. Revisa el correo que te enviaron para confirmarla y después completa la capacitación, el examen y la firma.",
  accountCreatedTitle: "¡Todo listo!",
  accountCreatedMsg:
    "Tu solicitud quedó registrada y tu cuenta de EmpowerLink está creada. Revisa el correo que te enviaron para confirmarla y sigue con la capacitación, el examen y la firma.",
  emailPendingMsg:
    "Tu solicitud quedó registrada. Te enviamos un correo para que confirmes tu cuenta y poder seguir con la capacitación.",
  backHome: "Regresar al Inicio",
  closedTitle: "Formulario Cerrado",
  closedMsg: "Tu solicitud no cumple con los requisitos técnicos mínimos para este rol.",
  fieldRequired: "Este campo es obligatorio",
  invalidEmail: "Ingresa un correo válido",
  invalidWhatsapp: "Debe comenzar con +58 seguido con el número de teléfono (ej: +58 414 555 1234)",
  step: "Paso",
  of: "de",
  next: "Continuar",
  back: "Atrás",
  optional: "Opcional",
  saveAndContinue: "Continuar",
};

const emptyForm = (): FormState => ({
  step0_accepted: false,
  step0_phone_model: "",
  step0_device_brand: "",
  step0_iphone_12_plus: null,
  step0_device_verification: "",
  step0_detected_model: "",
  step0_device_platform: "",
  step0_device_source: "",
  step2_full_name: "",
  step2_id_number: "",
  step2_whatsapp: "",
  step2_email: "",
  step2_birth_date: "",
  step2_adult_confirmed: false,
  step2_address: "",
  step2_estado: "",
  step2_municipio: "",
  step2_parroquia: "",
  step2_zoom_office: "",
  step2_environment_type: "domestic",
  step2_business_name: "",
  step2_referred_by: "",
  step2_refer_id: null,
  step2_recruiter_id: null,
  step2_consent_accepted: false,
  step2_commitment_accepted: false,
  ip_address: "",
  user_agent: "",
});

// ============================================================
// Recruiter redirect-URL caching
// ============================================================
const RECRUITER_URL_STORAGE_KEY = "byp_apply_recruiter_url";

function cacheRecruiterUrl(url: string | null): void {
  if (!url) return;
  try {
    localStorage.setItem(RECRUITER_URL_STORAGE_KEY, url);
  } catch {
    /* ignore */
  }
}

export default function App() {
  const [step, setStep] = useState<Step>(0);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [zoomOfficeSearch, setZoomOfficeSearch] = useState("");
  const [showZoomOfficeOptions, setShowZoomOfficeOptions] = useState(false);
  const [zoomOfficeMode, setZoomOfficeMode] = useState<"write" | "select">("write");
  const zoomOfficeRef = useRef<HTMLDivElement>(null);
  const [referrerSearch, setReferrerSearch] = useState("");
  const [showReferrerOptions, setShowReferrerOptions] = useState(false);
  const [referrerResults, setReferrerResults] = useState<Recruit[]>([]);
  const referrerRef = useRef<HTMLDivElement>(null);
  const [deviceDetection, setDeviceDetection] = useState<DeviceDetection | null>(null);
  const [deviceHint, setDeviceHint] = useState<string | null>(null);
  const [deviceChecking, setDeviceChecking] = useState(false);
  const [applicationId, setApplicationId] = useState<string | null>(null);
  // Codigo de organizacion de EmpowerLink. Se resuelve una vez al arrancar
  // desde el Sup_URL del recruiter / fallbackUrls.ts / cache / default.
  const [org, setOrg] = useState<OrgResolution>({ org: "EQUIPO-DANIELA", source: "default" });
  // Confirmacion de que el correo de alta llego: lo reporta el bridge.
  const [accountCreated, setAccountCreated] = useState(false);
  const [emailSent, setEmailSent] = useState(false);
  const applicationStorageKey = "byp_apply_application_id";

  useEffect(() => {
    const ua = navigator.userAgent;
    setForm((f) => ({ ...f, user_agent: ua }));
    detectEquipo().then((detection) => {
      setDeviceDetection(detection);
      setDeviceHint(pistaEquipo(detection));
    });
    fetch("https://api.ipify.org?format=json")
      .then((r) => r.json())
      .then((d) => setForm((f) => ({ ...f, ip_address: d.ip || "" })))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!HAS_SUPABASE || !supabase) return;
    getRecruiterFromQuery(supabase)
      .then((r) => {
        if (r) {
          setForm((f) => ({ ...f, step2_recruiter_id: r.id }));
          cacheRecruiterUrl(r.Sup_URL || null);
        }
      })
      .catch(() => {});
    getReferrerFromQuery(supabase)
      .then((r) => {
        if (r) {
          setForm((f) => ({
            ...f,
            step2_referred_by: r.full_name,
            step2_refer_id: r.id,
          }));
        }
      })
      .catch(() => {});
  }, []);

  // Resolver el `org` de EmpowerLink. El Sup_URL que devuelve Supabase tiene
  // prioridad (es la fuente editable por el equipo de recruiters); si no hay
  // red, resolveEmpowerlinkOrg cae a fallbackUrls.ts, luego a la URL cacheada
  // en este navegador y por ultimo al default. Nunca lanza.
  useEffect(() => {
    let active = true;
    if (!HAS_SUPABASE || !supabase) {
      setOrg(resolveEmpowerlinkOrg(null));
      return;
    }
    getRecruiterFromQuery(supabase)
      .then((r) => {
        if (active) setOrg(resolveEmpowerlinkOrg(r?.Sup_URL || null));
      })
      .catch(() => {
        if (active) setOrg(resolveEmpowerlinkOrg(null));
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (zoomOfficeRef.current && !zoomOfficeRef.current.contains(event.target as Node)) {
        setShowZoomOfficeOptions(false);
      }
      if (referrerRef.current && !referrerRef.current.contains(event.target as Node)) {
        setShowReferrerOptions(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const update = useCallback(
    (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch })),
    []
  );

  const handleDeviceChoice = useCallback(async (choice: PhoneChoice) => {
    setDeviceChecking(true);
    setError(null);
    const detection = await detectEquipo();
    const verdict = verificarSeleccion(choice, detection);
    setDeviceDetection(detection);
    if (verdict.veredicto !== "ok") {
      setError(mensajeBloqueo(choice, verdict));
      setDeviceChecking(false);
      return;
    }
    if (verdict.requiereConfirmacionIphone) {
      update({
        step0_device_brand: choice,
        step0_phone_model: "",
        step0_detected_model: detection.modelo || "iPhone (modelo no expuesto)",
        step0_device_platform: detection.plataforma,
        step0_device_source: detection.fuente,
        step0_iphone_12_plus: null,
      });
    } else {
      update({
        step0_device_brand: choice,
        step0_phone_model: detection.modelo || "",
        step0_detected_model: detection.modelo || "",
        step0_device_platform: detection.plataforma,
        step0_device_source: detection.fuente,
        step0_device_verification: verdict.verificacion,
        step0_iphone_12_plus: null,
      });
    }
    setDeviceChecking(false);
  }, [update]);

  const validateStep0 = useCallback((): boolean => {
    if (!form.step0_accepted) {
      setError("Debes confirmar que usas el dispositivo de trabajo.");
      return false;
    }
    if (!form.step0_device_brand) {
      setError("Selecciona el tipo de dispositivo que usarás para trabajar.");
      return false;
    }
    if (form.step0_device_brand === "iphone" && form.step0_iphone_12_plus !== true) {
      setError("Confirma que tu iPhone es 12 o más nuevo para continuar.");
      return false;
    }
    if (form.step0_device_verification === "bloqueado") {
      setError(I18N.deviceInvalid);
      return false;
    }
    if (!form.step0_device_platform) {
      setError("No pudimos verificar el dispositivo. Recarga la página desde tu celular.");
      return false;
    }
    return true;
  }, [form]);

  const confirmIphone12 = useCallback((confirmed: boolean) => {
    update({
      step0_iphone_12_plus: confirmed,
      step0_phone_model: confirmed ? "iPhone 12 o superior" : "",
      step0_device_verification: confirmed ? "no_verificable" : "bloqueado",
    });
    if (!confirmed) setError("Tu iPhone no cumple el requisito mínimo. Debes usar un iPhone 12 o más nuevo.");
  }, [update]);

  const validateStep1 = useCallback((): boolean => {
    if (form.step2_full_name.trim().split(/\s+/).filter(Boolean).length < 2) {
      setError("Ingresa tu nombre y al menos un apellido.");
      return false;
    }
    if (!form.step2_id_number.trim()) {
      setError(I18N.fieldRequired);
      return false;
    }
    if (!form.step2_whatsapp.trim() || !form.step2_whatsapp.startsWith("+58")) {
      setError(I18N.invalidWhatsapp);
      return false;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.step2_email.trim())) {
      setError(I18N.invalidEmail);
      return false;
    }
    if (!form.step2_birth_date) {
      setError("Selecciona tu fecha de nacimiento.");
      return false;
    }
    if (!form.step2_adult_confirmed) {
      setError("Debes confirmar que tienes 18 años o más.");
      return false;
    }
    if (!form.step2_address.trim()) {
      setError("Ingresa la dirección donde se enviará tu equipo.");
      return false;
    }
    return true;
  }, [form]);

  const validateStep2 = useCallback((): boolean => {
    if (!form.step2_estado) {
      setError("Selecciona tu estado.");
      return false;
    }
    if (!form.step2_municipio) {
      setError("Selecciona tu municipio.");
      return false;
    }
    if (!form.step2_parroquia) {
      setError("Selecciona tu parroquia.");
      return false;
    }
    if (form.step2_environment_type !== "domestic") {
      setError("Este registro es para grabación en entorno residencial.");
      return false;
    }
    return true;
  }, [form]);

  const validateStep3 = useCallback((): boolean => {
    if (!form.step2_zoom_office) {
      setError("Selecciona tu oficina de retiro ZOOM.");
      return false;
    }
    if (!form.step2_commitment_accepted) {
      setError("Confirma que puedes cumplir el compromiso de grabación.");
      return false;
    }
    if (!form.step2_consent_accepted) {
      setError("Acepta la política de tratamiento de datos y el contacto por WhatsApp.");
      return false;
    }
    return true;
  }, [form]);

  const submitForm = useCallback(async () => {
    setSubmitting(true);
    setError(null);

    const payload: Record<string, any> = {
      full_name: form.step2_full_name,
      id_number: form.step2_id_number,
      whatsapp: form.step2_whatsapp,
      email: form.step2_email,
      birth_date: form.step2_birth_date,
      adult_confirmed: form.step2_adult_confirmed,
      address: form.step2_address,
      empowerlink_consent_accepted: form.step2_consent_accepted,
      empowerlink_commitment_accepted: form.step2_commitment_accepted,
      empowerlink_consent_version: "cookies-v4-a1",
      estado: form.step2_estado,
      municipio: form.step2_municipio,
      parroquia: form.step2_parroquia,
      zoom_office: form.step2_zoom_office,
      environment_type: "domestic",
      business_name: form.step2_business_name || null,
      referred_by: form.step2_referred_by || null,
      refer_id: form.step2_refer_id || null,
      recruiter_id: form.step2_recruiter_id,
      device_brand: form.step0_device_brand,
      detected_device_model: form.step0_detected_model,
      device_platform: form.step0_device_platform,
      device_detection_source: form.step0_device_source,
      device_verification: form.step0_device_verification,
      phone_model: form.step0_phone_model,
      ip_address: form.ip_address,
      user_agent: form.user_agent,
      created_at: new Date().toISOString(),
    };

    try {
      const savedId = await saveApplication(payload);
      if (!savedId) {
        throw new Error("La solicitud se envió pero no se recibió confirmación de guardado.");
      }
      localStorage.setItem(applicationStorageKey, savedId);
      setApplicationId(savedId);
      setRegistrationStatus("pending");
      setRegistrationEmailSent(false);
    } catch (e: any) {
      const detail = e && typeof e.message === "string" ? e.message.slice(0, 180) : "error desconocido";
      console.error("saveApplication failed:", e);
      setSubmitting(false);
      setError("No pudimos guardar tu solicitud. Verifica tu conexión a internet y vuelve a intentarlo. Detalle: " + detail);
      return;
    }

    setSubmitting(false);
    setStep("done");
  }, [form]);

  const next = useCallback(async () => {
    setError(null);
    if (step === 0) {
      if (!validateStep0()) return;
      setStep(1);
    } else if (step === 1) {
      if (!validateStep1()) return;
      setStep(2);
    } else if (step === 2) {
      if (!validateStep2()) return;
      setStep(3);
    } else if (step === 3) {
      if (!validateStep3()) return;
      await submitForm();
    }
  }, [step, form, validateStep0, validateStep1, validateStep2, validateStep3, submitForm]);

  const back = useCallback(() => {
    setError(null);
    if ((step as number) > 0) setStep(((step as number) - 1) as Step);
  }, [step]);

  const totalSteps = 4;
  const currentStepNum =
    step === "submitting" || step === "done" || step === "closed"
      ? totalSteps
      : Number(step);

  // Derived data for cascading selects
  const selectedEstado = VENEZUELA.find((e) => e.nombre === form.step2_estado);
  const selectedMunicipio = selectedEstado?.municipios.find(
    (m) => m.nombre === form.step2_municipio
  );
  const PROXIMITY_MAP: Record<string, string[]> = {
    "Miranda|Sucre": ["Distrito Capital"],
    "Miranda|Baruta": ["Distrito Capital"],
    "Miranda|Chacao": ["Distrito Capital"],
    "Miranda|El Hatillo": ["Distrito Capital"],
    "Miranda|Guaicaipuro": ["Distrito Capital"],
    "Vargas|La Guaira": ["Distrito Capital"],
    "Vargas|Catia La Mar": ["Distrito Capital"],
    "Vargas|Maiquetía": ["Distrito Capital"],
    "Vargas|Caraballeda": ["Distrito Capital"],
    "Vargas|Carayaca": ["Distrito Capital"],
  };

  const filteredZoomOffices = form.step2_estado
    ? (() => {
        const proximityKey = form.step2_municipio
          ? `${form.step2_estado}|${form.step2_municipio}`
          : null;
        const proximityEstados = proximityKey
          ? PROXIMITY_MAP[proximityKey] || []
          : [];

        if (proximityEstados.length > 0) {
          const sameEstado = ZOOM_OFFICES.filter(
            (o) => o.estado === form.step2_estado
          );
          const proximityOffices = ZOOM_OFFICES.filter(
            (o) =>
              proximityEstados.includes(o.estado) &&
              o.estado !== form.step2_estado
          );
          return [...sameEstado, ...proximityOffices];
        }

        return ZOOM_OFFICES.filter((o) => o.estado === form.step2_estado);
      })()
    : ZOOM_OFFICES;

  const searchedZoomOffices = filteredZoomOffices.filter((o) =>
    o.nombre.toLowerCase().includes(zoomOfficeSearch.toLowerCase())
  );

  return (
    <div className="min-h-screen pb-12">

      <header className="pt-8 pb-4 px-5 text-center">
        <img
          src="https://bypsolutionsbpo.com/img/logo.png"
          alt={I18N.brand}
          className="mx-auto h-14 w-auto object-contain mb-2"
        />
        <p className="text-xs" style={{ color: "var(--muted)" }}>
          {I18N.tagline}
        </p>
      </header>

      {step !== "submitting" && step !== "done" && step !== "closed" && (
        <div className="flex items-center justify-center gap-2 px-6 mb-6">
          {Array.from({ length: totalSteps }).map((_, i) => (
            <div
              key={i}
              className={clsx(
                "step-dot h-2 flex-1 max-w-[40px] rounded-full",
                i < currentStepNum && "step-done",
                i === currentStepNum && "step-active"
              )}
            />
          ))}
        </div>
      )}

      <main className="px-4 max-w-lg mx-auto">
        {step === 0 && (
          <div className="glass rounded-2xl p-5 fade-in">
            <div className="text-center mb-5">
              <div className="text-4xl mb-2">👋</div>
              <h2 className="text-xl font-bold grad-text">
                {I18N.welcomeTitle}
              </h2>
              <p className="text-sm mt-2" style={{ color: "var(--muted)" }}>
                {I18N.welcomeSubtitle}
              </p>
              <div
                className="mt-3 inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-semibold"
                style={{
                  background: "rgba(183,156,255,0.16)",
                  border: "1px solid rgba(114,87,199,0.22)",
                  color: "#44337a",
                }}
              >
                🤝 {I18N.allianceNote}
              </div>
            </div>

            <h3 className="text-lg font-bold mb-1">
              {I18N.deviceDisclaimerTitle}
            </h3>
            <p className="text-sm mb-4" style={{ color: "var(--muted)" }}>
              {I18N.deviceDisclaimerBody}
            </p>

            <div className="space-y-3">
              {[true, false].map((accepted) => (
                <label
                  key={String(accepted)}
                  className="flex items-start gap-3 p-4 rounded-xl cursor-pointer"
                  style={{
                    background: "rgba(255,255,255,0.6)",
                    border: "1px solid var(--line)",
                  }}
                >
                  <input
                    type="radio"
                    name="device_accept"
                    checked={form.step0_accepted === accepted}
                    onChange={() => {
                      update({ step0_accepted: accepted });
                      if (!accepted) setError("Debes completar este formulario desde el dispositivo que usarás para trabajar.");
                    }}
                    className="mt-1 h-5 w-5 accent-[#7257c7]"
                  />
                  <span className="text-sm font-medium">
                    {accepted ? I18N.deviceYesOption : I18N.deviceNoOption}
                  </span>
                </label>
              ))}
            </div>

            {form.step0_accepted && (
              <div className="mt-5 space-y-4 fade-in">
                {deviceHint && (
                  <p className="text-xs text-center" style={{ color: "var(--muted)" }}>{deviceHint}</p>
                )}
                {!form.step0_device_brand && (
                  <div className="grid gap-3 sm:grid-cols-3">
                    {([
                      ["iphone", "iPhone 12+", "🍎"],
                      ["samsung", "Galaxy S21+", "📱"],
                      ["pixel", "Google Pixel 6+", "🤖"],
                    ] as const).map(([choice, label, icon]) => (
                      <button
                        key={choice}
                        type="button"
                        disabled={deviceChecking}
                        onClick={() => void handleDeviceChoice(choice)}
                        className="card-select text-center py-4 text-sm font-semibold disabled:opacity-60"
                      >
                        <span className="block text-2xl">{icon}</span>
                        <span className="mt-1 block">{label}</span>
                      </button>
                    ))}
                  </div>
                )}
                {deviceChecking && (
                  <p className="text-center text-sm" style={{ color: "var(--muted)" }}>Verificando tu equipo…</p>
                )}
                {form.step0_device_brand === "iphone" && (
                  <div className="rounded-xl border p-4" style={{ borderColor: "var(--line)", background: "rgba(255,255,255,0.7)" }}>
                    <p className="text-sm font-semibold">¿Tu iPhone es 12 o más nuevo?</p>
                    <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>El navegador no muestra el modelo exacto del iPhone.</p>
                    <div className="mt-3 grid gap-2 sm:grid-cols-2">
                      <button type="button" onClick={() => confirmIphone12(true)} className="btn btn-primary justify-center">Sí, es iPhone 12+</button>
                      <button type="button" onClick={() => confirmIphone12(false)} className="btn btn-ghost justify-center">No, es más antiguo</button>
                    </div>
                    <button type="button" onClick={() => update({ step0_device_brand: "", step0_phone_model: "", step0_device_verification: "" })} className="mt-3 text-xs underline" style={{ color: "var(--muted)" }}>Cambiar equipo</button>
                  </div>
                )}
                {form.step0_device_brand && form.step0_device_brand !== "iphone" && (
                  <p className="text-center text-sm font-semibold" style={{ color: "var(--good)" }}>
                    Equipo verificado: {form.step0_detected_model || `detectado: ${deviceDetection?.plataforma || "dispositivo compatible"}`}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {step === 1 && (
          <div className="glass rounded-2xl p-5 fade-in">
            <h2 className="text-lg font-bold mb-4">{I18N.personalTitle}</h2>
            <div className="space-y-4">
              <div>
                <label className="label block mb-1">{I18N.fullName}</label>
                <input
                  className="field"
                  placeholder={I18N.fullNamePh}
                  value={form.step2_full_name}
                  onChange={(e) => update({ step2_full_name: e.target.value })}
                />
              </div>
              <div>
                <label className="label block mb-1">{I18N.idNumber}</label>
                <input
                  className="field"
                  placeholder={I18N.idNumberPh}
                  value={form.step2_id_number}
                  onChange={(e) => update({ step2_id_number: e.target.value })}
                />
              </div>
              <div>
                <label className="label block mb-1">{I18N.whatsapp}</label>
                <input
                  className="field"
                  placeholder={I18N.whatsappPh}
                  value={form.step2_whatsapp}
                  onChange={(e) => update({ step2_whatsapp: e.target.value })}
                />
              </div>
              <div>
                <label className="label block mb-1">Correo electrónico</label>
                <input
                  className="field"
                  type="email"
                  placeholder="tu@correo.com"
                  value={form.step2_email}
                  onChange={(e) => update({ step2_email: e.target.value })}
                />
              </div>
              <div>
                <label className="label block mb-1">Fecha de nacimiento</label>
                <input
                  className="field"
                  type="date"
                  value={form.step2_birth_date}
                  onChange={(e) => update({ step2_birth_date: e.target.value })}
                />
              </div>
              <div>
                <label className="label block mb-1">Dirección de entrega</label>
                <input
                  className="field"
                  placeholder="Calle, número, apartamento o referencia"
                  value={form.step2_address}
                  onChange={(e) => update({ step2_address: e.target.value })}
                />
              </div>
              <label className="flex items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={form.step2_adult_confirmed}
                  onChange={(e) => update({ step2_adult_confirmed: e.target.checked })}
                  className="mt-1 h-4 w-4 accent-[#7257c7]"
                />
                <span>Confirmo que tengo 18 años o más.</span>
              </label>
              <div ref={referrerRef} className="relative">
                <label className="label block mb-1">
                  {I18N.referredBy}{" "}
                  <span className="normal-case">({I18N.optional})</span>
                </label>
                <input
                  className="field"
                  placeholder={I18N.referredByPh}
                  value={form.step2_referred_by}
                  onChange={(e) => {
                    const value = e.target.value;
                    update({ step2_referred_by: value, step2_refer_id: null });
                    setReferrerSearch(value);
                    setShowReferrerOptions(true);
                    searchRecruits(supabase, value)
                      .then(setReferrerResults)
                      .catch(() => setReferrerResults([]));
                  }}
                  onFocus={() => {
                    if (referrerSearch.trim()) setShowReferrerOptions(true);
                  }}
                />
                {showReferrerOptions && referrerSearch.trim() && referrerResults.length > 0 && (
                  <div
                    className="absolute z-10 mt-1 w-full bg-white border rounded-xl shadow-lg overflow-hidden"
                    style={{ maxHeight: "240px", overflowY: "auto" }}
                  >
                    {referrerResults.map((r, i) => (
                      <div
                        key={`${r.id}-${i}`}
                        className="px-4 py-2.5 cursor-pointer hover:bg-gray-50 text-sm"
                        style={{ borderBottom: "1px solid var(--line)" }}
                        onClick={() => {
                          update({ step2_referred_by: r.full_name, step2_refer_id: r.id });
                          setReferrerSearch("");
                          setShowReferrerOptions(false);
                        }}
                      >
                        <p className="font-medium">{r.full_name}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {step === 2 && (
          <div className="glass rounded-2xl p-5 fade-in">
            <h2 className="text-lg font-bold mb-4">{I18N.locationTitle}</h2>
            <div className="space-y-4">
              <div>
                <label className="label block mb-1">{I18N.estado}</label>
                <select
                  className="field"
                  value={form.step2_estado}
                  onChange={(e) =>
                    update({ step2_estado: e.target.value, step2_municipio: "", step2_parroquia: "", step2_zoom_office: "" })
                  }
                >
                  <option value="">{I18N.estadoPh}</option>
                  {VENEZUELA.map((e) => (
                    <option key={e.nombre} value={e.nombre}>
                      {e.nombre}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label block mb-1">{I18N.municipio}</label>
                <select
                  className="field"
                  value={form.step2_municipio}
                  disabled={!form.step2_estado}
                  onChange={(e) =>
                    update({ step2_municipio: e.target.value, step2_parroquia: "" })
                  }
                >
                  <option value="">{I18N.municipioPh}</option>
                  {selectedEstado?.municipios.map((m) => (
                    <option key={m.nombre} value={m.nombre}>
                      {m.nombre}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label block mb-1">{I18N.parroquia}</label>
                <select
                  className="field"
                  value={form.step2_parroquia}
                  disabled={!form.step2_municipio}
                  onChange={(e) => update({ step2_parroquia: e.target.value })}
                >
                  <option value="">{I18N.parroquiaPh}</option>
                  {selectedMunicipio?.parroquias.map((p) => (
                    <option key={p.nombre} value={p.nombre}>
                      {p.nombre}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label block mb-2">{I18N.environmentType}</label>
                <div className="rounded-xl border p-4 text-sm" style={{ borderColor: "var(--line)", background: "rgba(255,255,255,0.7)" }}>
                  <p className="font-semibold">{I18N.domesticEnv}</p>
                  <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>La cuenta EmpowerLink de este proceso se registra únicamente para grabación en casa.</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="glass rounded-2xl p-5 fade-in">
            <h2 className="text-lg font-bold mb-1">{I18N.zoomOfficeTitle}</h2>
            <p className="text-sm mb-4" style={{ color: "var(--muted)" }}>
              {I18N.zoomOfficeInstruction}
            </p>

            <div className="grid grid-cols-2 gap-3 mb-4">
              <button
                type="button"
                onClick={() => {
                  setZoomOfficeMode("write");
                  update({ step2_zoom_office: "" });
                }}
                className={clsx(
                  "card-select text-center py-3 text-sm font-semibold",
                  zoomOfficeMode === "write" && "active"
                )}
              >
                ✍️ {I18N.zoomOfficeModeWrite}
              </button>
              <button
                type="button"
                onClick={() => {
                  setZoomOfficeMode("select");
                  update({ step2_zoom_office: "" });
                }}
                className={clsx(
                  "card-select text-center py-3 text-sm font-semibold",
                  zoomOfficeMode === "select" && "active"
                )}
              >
                📋 {I18N.zoomOfficeModeSelect}
              </button>
            </div>

            {zoomOfficeMode === "write" ? (
              <div ref={zoomOfficeRef} className="relative">
                <label className="label block mb-1">{I18N.zoomOfficeLabel}</label>
                <input
                  className="field"
                  placeholder={I18N.zoomOfficePh}
                  value={zoomOfficeSearch}
                  onChange={(e) => {
                    setZoomOfficeSearch(e.target.value);
                    setShowZoomOfficeOptions(true);
                  }}
                  onFocus={() => setShowZoomOfficeOptions(true)}
                />
                {showZoomOfficeOptions && zoomOfficeSearch && searchedZoomOffices.length > 0 && (
                  <div
                    className="absolute z-10 mt-1 w-full bg-white border rounded-xl shadow-lg overflow-hidden"
                    style={{ maxHeight: "240px", overflowY: "auto" }}
                  >
                    {searchedZoomOffices.map((o, i) => (
                      <div
                        key={`${o.nombre}-${i}`}
                        className="px-4 py-2.5 cursor-pointer hover:bg-gray-50 text-sm"
                        style={{ borderBottom: "1px solid var(--line)" }}
                        onClick={() => {
                          update({ step2_zoom_office: o.nombre });
                          setZoomOfficeSearch("");
                          setShowZoomOfficeOptions(false);
                        }}
                      >
                        <p className="font-medium">{o.nombre}</p>
                        <p className="text-xs" style={{ color: "var(--muted)" }}>
                          {o.ciudad}, {o.estado}
                        </p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div>
                <label className="label block mb-1">{I18N.zoomOfficeSelectLabel}</label>
                <select
                  className="field"
                  value={form.step2_zoom_office}
                  onChange={(e) => update({ step2_zoom_office: e.target.value })}
                >
                  <option value="">{I18N.zoomOfficeSelectPh}</option>
                  {filteredZoomOffices.map((o, i) => (
                    <option key={`${o.nombre}-${i}`} value={o.nombre}>
                      {o.nombre} — {o.ciudad}, {o.estado}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {form.step2_zoom_office && (
                <div
                  className="mt-3 p-3 rounded-xl text-xs"
                  style={{
                    background: "rgba(183,156,255,0.12)",
                    border: "1px solid rgba(114,87,199,0.18)",
                    color: "var(--text)",
                  }}
                >
                  {(() => {
                    const office = filteredZoomOffices.find(
                      (o) => o.nombre === form.step2_zoom_office
                    );
                    if (!office) return null;
                    return (
                      <>
                        <p className="font-semibold">{office.nombre}</p>
                        <p style={{ color: "var(--muted)" }}>{office.direccion}</p>
                        <p style={{ color: "var(--muted)" }}>{office.ciudad}, {office.estado}</p>
                        <p style={{ color: "var(--muted)" }}>📞 {office.telefono}</p>
                      </>
                    );
                  })()}
                </div>
              )}

              <div className="space-y-3">
                <label className="flex items-start gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={form.step2_commitment_accepted}
                    onChange={(e) => update({ step2_commitment_accepted: e.target.checked })}
                    className="mt-1 h-4 w-4 accent-[#7257c7]"
                  />
                  <span>Confirmo que puedo cumplir el compromiso mínimo de 50 horas mensuales de grabación.</span>
                </label>
                <label className="flex items-start gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={form.step2_consent_accepted}
                    onChange={(e) => update({ step2_consent_accepted: e.target.checked })}
                    className="mt-1 h-4 w-4 accent-[#7257c7]"
                  />
                  <span>Acepto la Política de Tratamiento de Datos y autorizo el contacto por WhatsApp para coordinar mi participación.</span>
                </label>
              </div>
              <div className="mt-6 pt-4" style={{ borderTop: "1px solid var(--line)" }}>
              <h3 className="text-sm font-bold mb-2">{I18N.summaryTitle}</h3>
              <p className="text-xs mb-3" style={{ color: "var(--muted)" }}>
                {I18N.summarySubtitle}
              </p>
              <div className="space-y-1 text-sm">
                <p><span className="font-semibold">Nombre:</span> {form.step2_full_name}</p>
                <p><span className="font-semibold">Cédula:</span> {form.step2_id_number}</p>
                <p><span className="font-semibold">Teléfono:</span> {form.step2_whatsapp}</p>
                <p><span className="font-semibold">Ubicación:</span> {form.step2_parroquia}, {form.step2_municipio}, {form.step2_estado}</p>
                <p><span className="font-semibold">Correo:</span> {form.step2_email}</p>
                <p><span className="font-semibold">Fecha de nacimiento:</span> {form.step2_birth_date}</p>
                <p><span className="font-semibold">Dirección:</span> {form.step2_address}</p>
                <p><span className="font-semibold">Entorno:</span> Residencial</p>
                <p><span className="font-semibold">Oficina ZOOM:</span> {form.step2_zoom_office}</p>
              </div>
            </div>
          </div>
        )}

        {step === "submitting" && (
          <div className="glass rounded-2xl p-8 text-center fade-in">
            <div className="flex flex-col items-center justify-center py-10">
              <div className="relative w-16 h-16 mb-6">
                <div
                  className="absolute inset-0 rounded-full border-4"
                  style={{ borderColor: "rgba(114,87,199,0.15)" }}
                />
                <div
                  className="absolute inset-0 rounded-full border-4 border-transparent animate-spin"
                  style={{ borderTopColor: "#7257c7", borderRightColor: "#9ad7e5" }}
                />
              </div>
              <h2 className="text-xl font-bold mb-2 grad-text">
                {I18N.submitting}
              </h2>
              <p className="text-sm" style={{ color: "var(--muted)" }}>
                {I18N.redirecting}
              </p>
              <div className="mt-6 w-full max-w-[240px]">
                <div className="pbar">
                  <div className="pbar-fill" style={{ width: "100%" }} />
                </div>
              </div>
            </div>
          </div>
        )}

        {step === "done" && (
          <div className="glass rounded-2xl p-8 text-center fade-in">
            <div className="text-5xl mb-4">
              {registrationStatus === "created" ? "✅" : registrationStatus === "failed" || registrationStatus === "already-existing" || registrationStatus === "needs-review" ? "⚠️" : "⏳"}
            </div>
            <h2 className="text-xl font-bold mb-2">
              {registrationStatus === "created"
                ? "Tu cuenta de EmpowerLink fue creada"
                : registrationStatus === "failed"
                  ? "Tu cuenta todavía no pudo crearse"
                  : registrationStatus === "needs-review"
                    ? "Tu solicitud necesita revisión"
                    : registrationStatus === "already-existing"
                    ? "Ese correo ya tiene una cuenta"
                    : "Estamos creando tu cuenta"}
            </h2>
            <p className="text-sm mb-6" style={{ color: "var(--muted)" }}>
              {registrationStatus === "created"
                ? registrationEmailSent
                  ? "Revisa el correo que te envió EmpowerLink para confirmar tu cuenta. Después ingresa al portal para hacer la capacitación, el examen y la firma."
                  : "Tu cuenta fue creada. Ingresa al portal de EmpowerLink para hacer la capacitación, el examen y la firma."
                : registrationStatus === "failed"
                  ? "Tu solicitud quedó guardada y nuestro equipo podrá revisarla. No continúes en EmpowerLink hasta recibir una actualización."
                  : registrationStatus === "needs-review"
                    ? "Tu solicitud quedó guardada, pero falta información para crear la cuenta. Nuestro equipo la revisará."
                    : registrationStatus === "already-existing"
                    ? "Ingresa a EmpowerLink con ese correo e intenta iniciar sesión. No se creará una cuenta duplicada."
                    : "La solicitud está guardada. El procesamiento se realiza en segundo plano; no cierres esta página si quieres ver el estado."}
            </p>
            {registrationStatus === "created" && (
              <a className="btn btn-primary" href="https://app.empowerlinkbpo.com/app" target="_blank" rel="noreferrer">
                Entrar al portal de EmpowerLink
              </a>
            )}
            <p className="mt-5 text-xs" style={{ color: "var(--muted)" }}>
              Estado: {registrationStatus || "pending"}
            </p>
          </div>
        )}

        {step === "closed" && (
          <div className="glass rounded-2xl p-8 text-center fade-in">
            <div className="text-5xl mb-4">⚠️</div>
            <h2 className="text-xl font-bold mb-2">{I18N.closedTitle}</h2>
            <p className="text-sm mb-6" style={{ color: "var(--muted)" }}>
              {I18N.closedMsg}
            </p>
          </div>
        )}

        {error && (
          <div
            className="mt-4 p-4 rounded-xl text-sm"
            style={{
              background: "rgba(192,38,78,0.12)",
              border: "1px solid rgba(192,38,78,0.3)",
              color: "var(--bad)",
            }}
          >
            {error}
          </div>
        )}

        {(step as number) >= 0 && (step as number) < totalSteps && (
          <div
            className="mt-8 pt-6 flex flex-col gap-3"
            style={{ borderTop: "1px solid var(--line)" }}
          >
            <div className="flex items-center justify-between gap-4">
              <button
                onClick={back}
                disabled={step === 0}
                className={clsx(
                  "btn btn-ghost",
                  step === 0 && "opacity-40 pointer-events-none"
                )}
              >
                ← {I18N.back}
              </button>
              <span className="text-xs mono" style={{ color: "var(--muted)" }}>
                {I18N.step} {currentStepNum + 1} {I18N.of} {totalSteps}
              </span>
              <button
                onClick={next}
                disabled={submitting}
                className={clsx(
                  "btn btn-primary",
                  submitting && "opacity-60 pointer-events-none"
                )}
              >
                {submitting ? (
                  <span className="animate-spin">◌</span>
                ) : step === 3 ? (
                  <>
                    {I18N.saveAndContinue} <ExternalLink size={16} />
                  </>
                ) : (
                  <>
                    {I18N.next} <ArrowRight size={16} />
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        <div className="text-center mt-6 text-[10px]" style={{ color: "var(--muted)" }}>
          Todos los campos están cifrados · Cumple GDPR
        </div>
      </main>
    </div>
  );
}
