import { useState, useEffect, useRef, useCallback } from "react";
import { GoogleMap, LoadScript, Autocomplete, Marker } from "@react-google-maps/api";
import clsx from "clsx";
import { ArrowRight, ExternalLink } from "lucide-react";

const GOOGLE_MAPS_LIBRARIES = ["places"] as any;
import {
  supabase,
  HAS_SUPABASE,
  saveApplication,
  validateDeviceModel,
} from "./supabaseClient";
import {
  FormState,
  ALLOWED_DEVICE_MODELS,
} from "./types";
import { getRecruiterFromQuery } from "./recruiters";
import { getFallbackRecruiterUrl } from "./fallbackUrls";
import { VENEZUELA } from "./venezuela";
import { ZOOM_OFFICES } from "./zoomOffices";

type Step = 0 | 1 | 2 | 3 | 4 | "submitting" | "done" | "closed";

const I18N: Record<string, string> = {
  googleMapsApiKey: "AIzaSyDmyZYgJ484fpqULE8KIwHrBhUq7NYH-Wk",
  addressNotFound: "Dirección no encontrada. Por favor, verifica la dirección ingresada.",
  addressNotValid: "La dirección no es válida. Por favor, selecciona una dirección válida del mapa.",
  addressPickFromMap: "También puedes escribir y elegir tu dirección en las sugerencias, o hacer clic en el mapa para seleccionar tu ubicación exacta.",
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
  deviceInvalid: "Este dispositivo no cumple con los requisitos mínimos (iPhone 12+, Samsung S22+, Pixel 6+).",
  ndaTitle: "Acuerdo de Confidencialidad (NDA)",
  ndaText: `ACUERDO DE CONFIDENCIALIDAD Y TÉRMINOS DE SERVICIO

Al registrarte como Entrenador de Visión Robótica e IA en ByP Solutions y Empowerlink BPO, aceptas los siguientes términos:

1. CONFIDENCIALIDAD
Te comprometes a no divulgar, reproducir ni utilizar fuera del proyecto cualquier información, datos, instrucciones o materiales proporcionados por ByP Solutions o sus clientes.

2. PROPIEDAD INTELECTUAL
Todo el trabajo generado (grabaciones, anotaciones, clasificaciones) es propiedad exclusiva de ByP Solutions y/o del cliente final.

3. COMPROMISO DE CALIDAD
Te obligas a seguir las instrucciones técnicas al pie de la letra, incluyendo formato, duración, resolución y cualquier estándar de captura definido.

4. PAGOS
Los pagos se realizan según la calidad y volumen aprobado. No se garantiza pago por trabajo rechazado por incumplimiento de estándares.

5. PRIVACIDAD Y DATOS
No capturarás ni almacenarás información personal sensible (rostros, documentos, datos financieros) durante las grabaciones.

6. TERMINACIÓN
ByP Solutions se reserva el derecho de suspender el acceso en cualquier momento sin previo aviso en caso de incumplimiento.

Al marcar la casilla y continuar, confirmas que has leído, entendido y aceptas estos términos.`,
  ndaCheckbox:
    "He leído, entiendo y acepto los Términos y Condiciones, el Acuerdo de Confidencialidad (NDA) y las políticas de pago basadas en calidad establecidas por ByP Solutions y Empowerlink BPO.",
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
  address: "Dirección General",
  addressPh: "Ej: Calle Principal, Caracas, Venezuela",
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
  submitting: "Analizando solicitud, por favor espera...",
  redirecting: "Redirigiéndote a la siguiente etapa...",
  submittedTitle: "Mantente en línea",
  submittedMsg:
    "Gracias por la paciencia, serás redirigido a la siguiente etapa en breve. Si no ocurre, haz clic en el botón de abajo.",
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
  saveAndContinue: "Guardar y Continuar a EmpowerLink",
};

const emptyForm = (): FormState => ({
  step0_accepted: false,
  step0_phone_model: "",
  step1_nda_accepted: false,
  step2_full_name: "",
  step2_id_number: "",
  step2_whatsapp: "",
  step2_email: "",
  step2_address: "",
  step2_address_components: "",
  step2_lat: null,
  step2_lng: null,
  step2_estado: "",
  step2_municipio: "",
  step2_parroquia: "",
  step2_zoom_office: "",
  step2_environment_type: "",
  step2_business_name: "",
  step2_referred_by: "",
  step2_recruiter_id: null,
  ip_address: "",
  user_agent: "",
});

// ============================================================
// Recruiter redirect-URL caching
// ============================================================
const RECRUITER_URL_STORAGE_KEY = "byp_apply_recruiter_url";

const DEFAULT_RECRUITER_URL =
  "https://app.empowerlinkbpo.com/validacion.html?org=EQUIPO-DANIELA";

function cacheRecruiterUrl(url: string | null): void {
  if (!url) return;
  try {
    localStorage.setItem(RECRUITER_URL_STORAGE_KEY, url);
  } catch {
    /* ignore */
  }
}

function getCachedRecruiterUrl(): string | null {
  try {
    return localStorage.getItem(RECRUITER_URL_STORAGE_KEY);
  } catch {
    return null;
  }
}

function toJsonbSafe(value: string | null | undefined): unknown {
  if (!value || typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    return JSON.parse(trimmed);
  } catch {
    return null;
  }
}

export default function App() {
  const [step, setStep] = useState<Step>(0);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [mapCenter, setMapCenter] = useState<{ lat: number; lng: number } | null>({ lat: 8.0, lng: -66.0 });
  const autocompleteRef = useRef<google.maps.places.Autocomplete | null>(null);
  const [recruiterSupUrl, setRecruiterSupUrl] = useState<string | null>(null);
  const [zoomOfficeSearch, setZoomOfficeSearch] = useState("");
  const [showZoomOfficeOptions, setShowZoomOfficeOptions] = useState(false);
  const [zoomOfficeMode, setZoomOfficeMode] = useState<"write" | "select">("write");
  const zoomOfficeRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const ua = navigator.userAgent;
    setForm((f) => ({ ...f, user_agent: ua }));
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
          setRecruiterSupUrl(r.Sup_URL || null);
          cacheRecruiterUrl(r.Sup_URL || null);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (zoomOfficeRef.current && !zoomOfficeRef.current.contains(event.target as Node)) {
        setShowZoomOfficeOptions(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const update = useCallback(
    (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch })),
    []
  );

  const validateStep0 = useCallback((): boolean => {
    if (!form.step0_accepted) {
      setError("Debes confirmar que usas el dispositivo de trabajo.");
      return false;
    }
    if (!form.step0_phone_model) {
      setError("Selecciona o captura un modelo de dispositivo.");
      return false;
    }
    const v = validateDeviceModel(form.step0_phone_model);
    if (v === "invalid") {
      setError(I18N.deviceInvalid);
      setStep("closed");
      return false;
    }
    return true;
  }, [form]);

  const validateStep1 = useCallback((): boolean => {
    if (!form.step1_nda_accepted) {
      setError("Debes aceptar el acuerdo para continuar.");
      return false;
    }
    return true;
  }, [form]);

  const validateStep2 = useCallback((): boolean => {
    if (!form.step2_full_name.trim()) {
      setError(I18N.fieldRequired);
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
    return true;
  }, [form]);

  const validateStep3 = useCallback((): boolean => {
    if (!form.step2_address.trim()) {
      setError(I18N.fieldRequired);
      return false;
    }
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
    if (!form.step2_environment_type) {
      setError(I18N.fieldRequired);
      return false;
    }
    if (
      form.step2_environment_type === "commercial" &&
      !form.step2_business_name.trim()
    ) {
      setError("Indica el nombre y rubro del negocio.");
      return false;
    }
    return true;
  }, [form]);

  const validateStep4 = useCallback((): boolean => {
    if (!form.step2_zoom_office) {
      setError("Selecciona tu oficina de retiro ZOOM.");
      return false;
    }
    return true;
  }, [form]);

  const onPlaceSelected = useCallback(() => {
    const ac = autocompleteRef.current;
    if (!ac) return;
    const place = ac.getPlace();
    const location = place.geometry?.location;
    if (!location) return;
    const lat = location.lat();
    const lng = location.lng();
    setMapCenter({ lat, lng });
    update({
      step2_address: place.formatted_address || form.step2_address,
      step2_lat: lat,
      step2_lng: lng,
      step2_address_components: JSON.stringify(place.address_components || []),
    });
  }, [form.step2_address, update]);

  const onMapClick = useCallback(
    async (e: google.maps.MapMouseEvent) => {
      const lat = e.latLng?.lat();
      const lng = e.latLng?.lng();
      if (lat == null || lng == null) return;
      setMapCenter({ lat, lng });
      setError(null);
      try {
        const apiKey = I18N.googleMapsApiKey;
        const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${apiKey}`;
        const response = await fetch(url);
        const data = await response.json();
        if (data.status === "OK" && data.results && data.results.length > 0) {
          const result = data.results[0];
          update({
            step2_address: result.formatted_address,
            step2_lat: lat,
            step2_lng: lng,
            step2_address_components: JSON.stringify(result.address_components),
          });
        } else {
          setError(I18N.addressNotFound);
        }
      } catch (err: any) {
        setError(err.message || I18N.addressNotFound);
      }
    },
    [update]
  );

  const resolveRecruiterUrl = useCallback(async (): Promise<string | null> => {
    if (supabase) {
      try {
        const r = await getRecruiterFromQuery(supabase);
        if (r?.Sup_URL) {
          cacheRecruiterUrl(r.Sup_URL);
          return r.Sup_URL;
        }
      } catch {
        /* continue */
      }
    }
    if (recruiterSupUrl) return recruiterSupUrl;
    const cached = getCachedRecruiterUrl();
    if (cached) return cached;
    const params = new URLSearchParams(window.location.search);
    const reclutador = params.get("reclutador");
    if (reclutador) {
      const fallbackUrl = getFallbackRecruiterUrl(reclutador);
      if (fallbackUrl) return fallbackUrl;
    }
    return DEFAULT_RECRUITER_URL;
  }, [recruiterSupUrl]);

  const submitForm = useCallback(async () => {
    setSubmitting(true);
    setError(null);

    const payload: Record<string, any> = {
      full_name: form.step2_full_name,
      id_number: form.step2_id_number,
      whatsapp: form.step2_whatsapp,
      email: form.step2_email || null,
      address: form.step2_address,
      address_components: toJsonbSafe(form.step2_address_components),
      lat: form.step2_lat,
      lng: form.step2_lng,
      estado: form.step2_estado,
      municipio: form.step2_municipio,
      parroquia: form.step2_parroquia,
      zoom_office: form.step2_zoom_office,
      environment_type: form.step2_environment_type,
      business_name: form.step2_business_name || null,
      referred_by: form.step2_referred_by || null,
      recruiter_id: form.step2_recruiter_id,
      phone_model: form.step0_phone_model,
      ip_address: form.ip_address,
      user_agent: form.user_agent,
      created_at: new Date().toISOString(),
    };

    // 1. Guardar en Supabase es OBLIGATORIO: si falla NO redirigimos.
    //    El candidato se queda en el paso 4 y puede reintentar con el CTA.
    try {
      const savedId: string | null = await saveApplication(payload);
      if (!savedId) {
        throw new Error("La solicitud se envió pero no se recibió confirmación de guardado.");
      }
    } catch (e: any) {
      const detail =
        e && typeof e.message === "string"
          ? e.message.slice(0, 180)
          : "error desconocido";
      console.error("saveApplication failed:", e);
      setSubmitting(false);
      setError(
        "No pudimos guardar tu solicitud. Verifica tu conexión a internet y vuelve a intentarlo. Detalle: " +
          detail
      );
      return;
    }

    // 2. Guardado exitoso: mostrar el loading screen mientras redirigimos.
    setStep("submitting");

    const redirectUrl = await resolveRecruiterUrl();
    if (redirectUrl) {
      setTimeout(() => {
        try {
          window.location.assign(redirectUrl);
        } catch (e) {
          console.warn("redirect failed:", e);
        }
      }, 1500);
    }
  }, [form, resolveRecruiterUrl]);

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
      setStep(4);
    } else if (step === 4) {
      if (!validateStep4()) return;
      await submitForm();
    }
  }, [step, form, validateStep0, validateStep1, validateStep2, validateStep3, validateStep4, submitForm]);

  const back = useCallback(() => {
    setError(null);
    if ((step as number) > 0) setStep(((step as number) - 1) as Step);
  }, [step]);

  const reset = useCallback(() => {
    setForm(emptyForm());
    setStep(0);
    setError(null);
    setMapCenter({ lat: 8.0, lng: -66.0 });
  }, []);

  const totalSteps = 5;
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
    <LoadScript googleMapsApiKey={I18N.googleMapsApiKey} libraries={GOOGLE_MAPS_LIBRARIES}>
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
                    onChange={() => update({ step0_accepted: accepted })}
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
                <div>
                  <label className="label block mb-2">
                    {I18N.deviceSelectPh}
                  </label>
                  <select
                    className="field"
                    value={form.step0_phone_model}
                    onChange={(e) => update({ step0_phone_model: e.target.value })}
                  >
                    <option value="">{I18N.deviceSelectPh}</option>
                    {ALLOWED_DEVICE_MODELS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                    <option value="other">{I18N.deviceNotAdequate}</option>
                  </select>
                </div>
              </div>
            )}
          </div>
        )}

        {step === 1 && (
          <div className="glass rounded-2xl p-5 fade-in">
            <h2 className="text-lg font-bold mb-3">{I18N.ndaTitle}</h2>
            <div
              className="rounded-xl p-4 text-xs leading-relaxed mb-4 overflow-y-auto"
              style={{
                background: "rgba(255,255,255,0.7)",
                border: "1px solid var(--line)",
                maxHeight: "50vh",
              }}
            >
              <pre className="whitespace-pre-wrap font-sans">{I18N.ndaText}</pre>
            </div>
            <label
              className="flex items-start gap-3 p-4 rounded-xl cursor-pointer"
              style={{
                background: "rgba(255,255,255,0.6)",
                border: "1px solid var(--line)",
              }}
            >
              <input
                type="checkbox"
                checked={form.step1_nda_accepted}
                onChange={(e) => update({ step1_nda_accepted: e.target.checked })}
                className="mt-1 h-5 w-5 accent-[#7257c7]"
              />
              <span className="text-sm font-medium">{I18N.ndaCheckbox}</span>
            </label>
          </div>
        )}

        {step === 2 && (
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
                <label className="label block mb-1">
                  {I18N.referredBy}{" "}
                  <span className="normal-case">({I18N.optional})</span>
                </label>
                <input
                  className="field"
                  placeholder={I18N.referredByPh}
                  value={form.step2_referred_by}
                  onChange={(e) => update({ step2_referred_by: e.target.value })}
                />
              </div>
            </div>
          </div>
        )}

        {step === 3 && (
          <div className="glass rounded-2xl p-5 fade-in">
            <h2 className="text-lg font-bold mb-4">{I18N.locationTitle}</h2>
            <div className="space-y-4">
              <div>
                <label className="label block mb-1">{I18N.address}</label>
                <p className="text-xs mt-1 mb-2" style={{ color: "var(--muted)" }}>
                  Enviaremos el headmount (soporte para la cabeza) a esta dirección que nos indiques.
                </p>
                <Autocomplete
                  onLoad={(ac) => (autocompleteRef.current = ac)}
                  onPlaceChanged={onPlaceSelected}
                  options={{
                    types: ["address"],
                    fields: ["formatted_address", "geometry", "address_components"],
                    componentRestrictions: { country: "VE" },
                  }}
                >
                  <input
                    className="field"
                    placeholder={I18N.addressPh}
                    value={form.step2_address}
                    onChange={(e) => update({ step2_address: e.target.value })}
                  />
                </Autocomplete>
                <p className="text-xs mt-2" style={{ color: "var(--muted)" }}>
                  {I18N.addressPickFromMap}
                </p>
                {mapCenter && (
                  <div className="mt-3 rounded-xl overflow-hidden border cursor-crosshair" style={{ borderColor: "var(--line)" }}>
                    <GoogleMap
                      mapContainerStyle={{ width: "100%", height: "220px" }}
                      center={mapCenter}
                      zoom={16}
                      onClick={onMapClick}
                      options={{
                        disableDefaultUI: true,
                        zoomControl: true,
                        restriction: {
                          latLngBounds: {
                            north: 12.5,
                            south: 0.5,
                            east: -59.8,
                            west: -73.4,
                          },
                          strictBounds: true,
                        },
                      }}
                    >
                      <Marker position={mapCenter} />
                    </GoogleMap>
                  </div>
                )}
              </div>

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
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => update({ step2_environment_type: "domestic" })}
                    className={clsx(
                      "card-select text-center py-4 text-sm font-semibold",
                      form.step2_environment_type === "domestic" && "active"
                    )}
                  >
                    {I18N.domesticEnv}
                  </button>
                  <button
                    type="button"
                    onClick={() => update({ step2_environment_type: "commercial" })}
                    className={clsx(
                      "card-select text-center py-4 text-sm font-semibold",
                      form.step2_environment_type === "commercial" && "active"
                    )}
                  >
                    {I18N.commercialEnv}
                  </button>
                </div>
              </div>

              {form.step2_environment_type === "commercial" && (
                <div className="fade-in">
                  <label className="label block mb-1">{I18N.businessName}</label>
                  <input
                    className="field"
                    placeholder={I18N.businessNamePh}
                    value={form.step2_business_name}
                    onChange={(e) => update({ step2_business_name: e.target.value })}
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {step === 4 && (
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

            <div className="mt-6 pt-4" style={{ borderTop: "1px solid var(--line)" }}>
              <h3 className="text-sm font-bold mb-2">{I18N.summaryTitle}</h3>
              <p className="text-xs mb-3" style={{ color: "var(--muted)" }}>
                {I18N.summarySubtitle}
              </p>
              <div className="space-y-1 text-sm">
                <p><span className="font-semibold">Nombre:</span> {form.step2_full_name}</p>
                <p><span className="font-semibold">Cédula:</span> {form.step2_id_number}</p>
                <p><span className="font-semibold">Teléfono:</span> {form.step2_whatsapp}</p>
                <p><span className="font-semibold">Dirección:</span> {form.step2_address}</p>
                <p><span className="font-semibold">Ubicación:</span> {form.step2_parroquia}, {form.step2_municipio}, {form.step2_estado}</p>
                <p><span className="font-semibold">Entorno:</span> {form.step2_environment_type === "commercial" ? "Comercial" : "Doméstico"}</p>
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
                ) : step === 4 ? (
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
    </LoadScript>
  );
}
