import { useState, useEffect, useRef, useCallback } from "react";
import { GoogleMap, LoadScript, Autocomplete, Marker } from "@react-google-maps/api";
import clsx from "clsx";
import {
  supabase,
  HAS_SUPABASE,
  uploadFileToSupabase,
  registerAndLogin,
  saveUserProfile,
  saveApplication,
  validateDeviceModel,
  saveDigitalSignature,
} from "./supabaseClient";
import {
  FormState,
  ALLOWED_DEVICE_MODELS,
} from "./types";
import HardwareValidatorID, {
  HardwareValidatorResult,
} from "./HardwareValidatorID";
import { getRecruiterFromQuery } from "./recruiters";

type Step = 0 | 1 | 2 | 3 | 4 | "submitting" | "done" | "closed";

const I18N: Record<string, string> = {
  googleMapsApiKey: "AIzaSyDmyZYgJ484fpqULE8KIwHrBhUq7NYH-Wk",
  addressValidation: "Validación de Dirección",
  addressValidationDesc: "Por favor, valida tu dirección exacta en el mapa.",
  addressValidationSuccess: "Dirección validada con éxito.",
  addressValidationError: "No se pudo validar la dirección. Por favor, inténtalo de nuevo.",
  validateAddress: "Validar Dirección",
  addressNotFound: "Dirección no encontrada. Por favor, verifica la dirección ingresada.",
  addressNotValid: "La dirección no es válida. Por favor, selecciona una dirección válida del mapa.",
  addressValidated: "Dirección validada.",
  addressNotValidated: "Dirección no validada.",
  addressValidationPending: "Validación de dirección pendiente.",
  addressValidationFailed: "Falló la validación de la dirección.",
  addressValidationLoading: "Validando dirección...",
  addressPickFromMap: "También puedes escribir y elegir tu dirección en las sugerencias, o hacer clic en el mapa para seleccionar tu ubicación exacta.",
  brand: "ByP Solutions",
  tagline: "Postúlate para unirte a nuestra red élite de talento virtual",
  welcomeTitle: "¡Bienvenid@ a ByP Solutions!",
  welcomeSubtitle:
    "Estamos emocionados de que quieras formar parte de nuestra red élite de talento virtual.",
  welcomeInstruction:
    "Para aplicar, por favor indica tu correo y una contraseña que quieras usar para acceder posteriormente al sistema de reclutamiento.",
  regEmail: "Correo Electrónico",
  regEmailPh: "tu@ejemplo.com",
  regPassword: "Contraseña",
  regPasswordPh: "Crea una contraseña segura",
  regPasswordHint: "Mínimo 8 caracteres",
  regContinue: "Comenzar mi aplicación",
  regPasswordShort: "La contraseña debe tener al menos 8 caracteres.",
  step: "Paso",
  of: "de",
  next: "Continuar",
  back: "Atrás",
  submit: "Enviar Solicitud",
  optional: "Opcional",
  deviceDisclaimerTitle: "Aviso de Dispositivo",
  deviceDisclaimerBody:
    "Este formulario debe ser llenado desde el dispositivo que usarás para el trabajo. ¿Estás ingresando desde el dispositivo que usarás para el trabajo?",
  deviceYesOption:
    "Si, estoy utilizando el dispositivo que planeo utilizar en mi jornada de trabajo.",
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
  fullName: "Nombre Completo",
  fullNamePh: "ej. María Rodríguez",
  idNumber: "Número de Cédula",
  idNumberPh: "Ej: V-12345678",
  whatsapp: "Número de WhatsApp",
  whatsappPh: "+58 414 555 1234",
  email: "Correo Electrónico",
  emailPh: "tu@ejemplo.com",
  address: "Dirección Exacta",
  addressPh: "Ej: Calle Principal, Caracas, Venezuela",
  environmentType: "Tipo de Entorno",
  domesticEnv: "Entorno Doméstico (Casa)",
  commercialEnv: "Entorno Comercial / Negocio",
  businessName: "Nombre y Rubro del Negocio",
  businessNamePh: "Ej: Tienda el Sol - Retail",
  referredBy: "Referido Por",
  referredByPh: "Quién te refirió? (opcional)",
  signatureTitle: "Firma Digital",
  signatureInstruction:
    "Firma en el recuadro blanco usando tu dedo o stylus.",
  signatureClear: "Borrar",
  signatureConfirm: "Confirmar Firma",
  submitting: "Enviando solicitud...",
  submittedTitle: "Solicitud Enviada",
  submittedMsg:
    "Tu solicitud ha sido enviada. Nuestro equipo de reclutamiento la revisará dentro de 3-5 días hábiles.",
  backHome: "Enviar otra solicitud",
  closedTitle: "Formulario Cerrado",
  closedMsg: "Tu solicitud no cumple con los requisitos técnicos mínimos para este rol.",
  fieldRequired: "Este campo es obligatorio",
  invalidEmail: "Ingresa un correo válido",
  invalidWhatsapp: "Debe comenzar con +58 seguido solo de números",
  registrationWarning:
    "Ya existe una cuenta con este correo. Intenta con otro correo o contacta a tu reclutador.",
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
  step2_environment_type: "",
  step2_business_name: "",
  step2_referred_by: "",
  step2_recruiter_id: null,
  step2_id_photo_url: null,
  step2_hardware_status: "",
  step2_detected_model: null,
  step4_signature_url: null,
  ip_address: "",
  user_agent: "",
});

export default function App() {
  const [step, setStep] = useState<Step>(0);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [registrationWarning, setRegistrationWarning] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [addressValidated, setAddressValidated] = useState(false);
  const [addressValidationLoading, setAddressValidationLoading] = useState(false);
  const [mapCenter, setMapCenter] = useState<{ lat: number; lng: number } | null>(null);
  const autocompleteRef = useRef<google.maps.places.Autocomplete | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const lastPosRef = useRef<{ x: number; y: number } | null>(null);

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
        if (r) setForm((f) => ({ ...f, step2_recruiter_id: r.id }));
      })
      .catch(() => {});
  }, []);

  const update = useCallback(
    (patch: Partial<FormState>) =>
      setForm((f) => ({ ...f, ...patch })),
    []
  );

  const initCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const dpr = window.devicePixelRatio || 1;
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);
    ctx.strokeStyle = "#172033";
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
  }, []);

  const getCanvasPos = useCallback((canvas: HTMLCanvasElement, clientX: number, clientY: number) => {
    const rect = canvas.getBoundingClientRect();
    return { x: clientX - rect.left, y: clientY - rect.top };
  }, []);

  const onCanvasPointerDown = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = e.currentTarget;
    initCanvas();
    canvas.setPointerCapture(e.pointerId);
    const pos = getCanvasPos(canvas, e.clientX, e.clientY);
    drawingRef.current = true;
    lastPosRef.current = pos;
    const ctx = canvas.getContext("2d");
    if (ctx) {
      ctx.beginPath();
      ctx.moveTo(pos.x, pos.y);
    }
  }, [initCanvas, getCanvasPos]);

  const onCanvasPointerMove = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    const canvas = e.currentTarget;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const pos = getCanvasPos(canvas, e.clientX, e.clientY);
    const last = lastPosRef.current || pos;
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
    lastPosRef.current = pos;
  }, [getCanvasPos]);

  const onCanvasPointerUp = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
    drawingRef.current = false;
    lastPosRef.current = null;
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
  }, []);

  const validateStep1 = useCallback((): boolean => {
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

  const validateStep2 = useCallback((): boolean => {
    if (!form.step1_nda_accepted) {
      setError("Debes aceptar el acuerdo para continuar.");
      return false;
    }
    return true;
  }, [form]);

  const validateStep3 = useCallback((): boolean => {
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
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRe.test(form.step2_email)) {
      setError(I18N.invalidEmail);
      return false;
    }
    if (!form.step2_address.trim()) {
      setError(I18N.fieldRequired);
      return false;
    }
    if (!addressValidated) {
      setError(I18N.addressNotValid);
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
    if (form.step2_hardware_status === "REJECTED_HARDWARE") {
      setStep("closed");
      return false;
    }
    return true;
  }, [form, addressValidated]);

  const validateStep4 = useCallback((): boolean => {
    if (!form.step4_signature_url) {
      setError("Firma el documento antes de continuar.");
      return false;
    }
    return true;
  }, [form]);

  const validateRegistration = useCallback((): boolean => {
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRe.test(regEmail)) {
      setError(I18N.invalidEmail);
      return false;
    }
    if (regPassword.length < 8) {
      setError(I18N.regPasswordShort);
      return false;
    }
    return true;
  }, [regEmail, regPassword]);

  const handleRegister = useCallback(async () => {
    setError(null);
    if (!validateRegistration()) return;
    setSubmitting(true);
    try {
      const reg = await registerAndLogin(regEmail, regPassword);
      if (reg.error === "already_exists") {
        setRegistrationWarning(true);
        return;
      }
      if (reg.error) {
        setError(reg.error);
        return;
      }
      // Guardamos el correo en el formulario y avanzamos al paso 1
      update({ step2_email: regEmail });
      setStep(1);
    } catch (e: any) {
      setError(e.message || "Error al crear tu cuenta.");
    } finally {
      setSubmitting(false);
    }
  }, [regEmail, regPassword, validateRegistration, update]);

  const next = useCallback(async () => {
    setError(null);
    if (step === 0) {
      await handleRegister();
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
  }, [step, form, validateStep1, validateStep2, validateStep3, validateStep4, handleRegister]);

  const back = useCallback(() => {
    setError(null);
    if ((step as number) > 0) setStep(((step as number) - 1) as Step);
  }, [step]);

  const clearCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const rect = canvas.getBoundingClientRect();
    ctx.clearRect(0, 0, rect.width, rect.height);
  }, []);

  const confirmSignature = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    initCanvas();
    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((b) => resolve(b), "image/png");
    });
    if (!blob) {
      setError("No se pudo capturar la firma.");
      return;
    }
    try {
      const url = await saveDigitalSignature(blob);
      update({ step4_signature_url: url });
    } catch (e: any) {
      setError(e.message || "Error al guardar la firma.");
    }
  }, [initCanvas, update]);

  const validateAddress = useCallback(async () => {
    const address = form.step2_address.trim();
    if (!address) {
      setError(I18N.fieldRequired);
      return;
    }
    setAddressValidationLoading(true);
    setError(null);
    try {
      const apiKey = I18N.googleMapsApiKey;
      const url = `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(address)}&key=${apiKey}`;
      const response = await fetch(url);
      const data = await response.json();
      if (data.status === "OK" && data.results && data.results.length > 0) {
        const result = data.results[0];
        const location = result.geometry.location;
        setMapCenter({ lat: location.lat, lng: location.lng });
        update({
          step2_lat: location.lat,
          step2_lng: location.lng,
          step2_address_components: JSON.stringify(result.address_components),
        });
        setAddressValidated(true);
      } else {
        setAddressValidated(false);
        setError(I18N.addressNotFound);
      }
    } catch (e: any) {
      setAddressValidated(false);
      setError(e.message || I18N.addressValidationError);
    } finally {
      setAddressValidationLoading(false);
    }
  }, [form.step2_address, update]);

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
    setAddressValidated(true);
  }, [form.step2_address, update]);

  const onMapClick = useCallback(
    async (e: google.maps.MapMouseEvent) => {
      const lat = e.latLng?.lat();
      const lng = e.latLng?.lng();
      if (lat == null || lng == null) return;
      setMapCenter({ lat, lng });
      setAddressValidationLoading(true);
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
          setAddressValidated(true);
        } else {
          setAddressValidated(false);
          setError(I18N.addressNotFound);
        }
      } catch (err: any) {
        setAddressValidated(false);
        setError(err.message || I18N.addressValidationError);
      } finally {
        setAddressValidationLoading(false);
      }
    },
    [update]
  );

  const submitForm = useCallback(async () => {
    setSubmitting(true);
    setError(null);
    try {
      // El usuario ya fue registrado y autenticado en el paso 0
      if (HAS_SUPABASE && supabase) {
        const { data } = await supabase.auth.getUser();
        const userId = data.user?.id;
        if (userId) {
          await saveUserProfile({
            id: userId,
            email: form.step2_email,
            full_name: form.step2_full_name,
            device_type:
              form.step2_environment_type === "commercial"
                ? "commercial"
                : "domestic",
            phone_model: form.step0_phone_model,
            recruiter_id: form.step2_recruiter_id,
            onboarding_step: 6,
            created_at: new Date().toISOString(),
          });
        }
      }

      const payload: Record<string, any> = {
        full_name: form.step2_full_name,
        id_number: form.step2_id_number,
        whatsapp: form.step2_whatsapp,
        email: form.step2_email,
        address: form.step2_address,
        address_components: form.step2_address_components,
        lat: form.step2_lat,
        lng: form.step2_lng,
        environment_type: form.step2_environment_type,
        business_name: form.step2_business_name || null,
        referred_by: form.step2_referred_by || null,
        recruiter_id: form.step2_recruiter_id,
        phone_model: form.step0_phone_model,
        id_photo_url: form.step2_id_photo_url,
        hardware_status: form.step2_hardware_status,
        detected_model: form.step2_detected_model,
        signature_url: form.step4_signature_url,
        ip_address: form.ip_address,
        user_agent: form.user_agent,
        created_at: new Date().toISOString(),
      };

      await saveApplication(payload);

      setSubmitted(true);
      setStep("done");
    } catch (e: any) {
      setError(e.message || "Error al enviar la solicitud.");
      setStep(4);
    } finally {
      setSubmitting(false);
    }
  }, [form, update]);

  const reset = useCallback(() => {
    setForm(emptyForm());
    setStep(0);
    setSubmitted(false);
    setRegistrationWarning(false);
    setRegEmail("");
    setRegPassword("");
    setError(null);
    setAddressValidated(false);
    setAddressValidationLoading(false);
    setMapCenter(null);
  }, []);

  const totalSteps = 5;
  const currentStepNum =
    step === "submitting" || step === "done" || step === "closed"
      ? totalSteps
      : Number(step);

  return (
    <LoadScript googleMapsApiKey={I18N.googleMapsApiKey} libraries={["places"]}>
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

      {step !== "done" && step !== "closed" && (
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
            </div>
            <p
              className="text-sm mb-5 p-4 rounded-xl"
              style={{
                background: "rgba(183,156,255,0.12)",
                border: "1px solid rgba(114,87,199,0.18)",
                color: "var(--text)",
              }}
            >
              {I18N.welcomeInstruction}
            </p>
            <div className="space-y-4">
              <div>
                <label className="label block mb-1">{I18N.regEmail}</label>
                <input
                  className="field"
                  type="email"
                  placeholder={I18N.regEmailPh}
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                />
              </div>
              <div>
                <label className="label block mb-1">{I18N.regPassword}</label>
                <input
                  className="field"
                  type="password"
                  placeholder={I18N.regPasswordPh}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                />
                <p className="text-xs mt-1" style={{ color: "var(--muted)" }}>
                  {I18N.regPasswordHint}
                </p>
              </div>
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="glass rounded-2xl p-5 fade-in">
            <h2 className="text-lg font-bold mb-1">
              {I18N.deviceDisclaimerTitle}
            </h2>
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
                    {accepted ? I18N.deviceYesOption : "No, no estoy en el dispositivo de trabajo"}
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

        {step === 2 && (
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
                onChange={(e) =>
                  update({ step1_nda_accepted: e.target.checked })
                }
                className="mt-1 h-5 w-5 accent-[#7257c7]"
              />
              <span className="text-sm font-medium">{I18N.ndaCheckbox}</span>
            </label>
          </div>
        )}

        {step === 3 && (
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
                <label className="label block mb-1">{I18N.email}</label>
                <input
                  className="field"
                  type="email"
                  placeholder={I18N.emailPh}
                  value={form.step2_email}
                  onChange={(e) => update({ step2_email: e.target.value })}
                />
              </div>
              <div>
                <label className="label block mb-1">{I18N.address}</label>
                <Autocomplete
                  onLoad={(ac) => (autocompleteRef.current = ac)}
                  onPlaceChanged={onPlaceSelected}
                  options={{
                    types: ["address"],
                    fields: ["formatted_address", "geometry", "address_components"],
                  }}
                >
                  <input
                    className="field"
                    placeholder={I18N.addressPh}
                    value={form.step2_address}
                    onChange={(e) => {
                      update({ step2_address: e.target.value });
                      setAddressValidated(false);
                    }}
                  />
                </Autocomplete>
                <button
                  type="button"
                  onClick={validateAddress}
                  disabled={addressValidationLoading || !form.step2_address.trim()}
                  className={clsx(
                    "btn btn-primary w-full justify-center mt-2",
                    (addressValidationLoading || !form.step2_address.trim()) &&
                      "opacity-40 pointer-events-none"
                  )}
                >
                  {addressValidationLoading
                    ? I18N.addressValidationLoading
                    : I18N.validateAddress}
                </button>
                <p className="text-xs mt-2" style={{ color: "var(--muted)" }}>
                  {I18N.addressPickFromMap}
                </p>
                {addressValidated ? (
                  <p className="text-xs mt-2 font-medium" style={{ color: "var(--good)" }}>
                    {I18N.addressValidated}
                  </p>
                ) : (
                  form.step2_address.trim() && (
                    <p className="text-xs mt-2 font-medium" style={{ color: "var(--warn)" }}>
                      {I18N.addressNotValidated}
                    </p>
                  )
                )}
                {mapCenter && (
                  <div className="mt-3 rounded-xl overflow-hidden border cursor-crosshair" style={{ borderColor: "var(--line)" }}>
                    <GoogleMap
                      mapContainerStyle={{ width: "100%", height: "260px" }}
                      center={mapCenter}
                      zoom={16}
                      onClick={onMapClick}
                      options={{ disableDefaultUI: true, zoomControl: true }}
                    >
                      <Marker position={mapCenter} />
                    </GoogleMap>
                  </div>
                )}
              </div>
              <div>
                <label className="label block mb-2">
                  {I18N.environmentType}
                </label>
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
                    onChange={(e) =>
                      update({ step2_business_name: e.target.value })
                    }
                  />
                </div>
              )}
              <div>
                <label className="label block mb-1">
                  {I18N.referredBy}{" "}
                  <span className="normal-case">({I18N.optional})</span>
                </label>
                <input
                  className="field"
                  placeholder={I18N.referredByPh}
                  value={form.step2_referred_by}
                  onChange={(e) =>
                    update({ step2_referred_by: e.target.value })
                  }
                />
              </div>
              <HardwareValidatorID
                onChange={({ photoFile, hardware_status, detected_model }) => {
                  update({
                    step2_id_photo_url: photoFile ? URL.createObjectURL(photoFile) : null,
                    step2_hardware_status: hardware_status,
                    step2_detected_model: detected_model,
                  });
                }}
              />
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="glass rounded-2xl p-5 fade-in">
            <h2 className="text-lg font-bold mb-2">
              {I18N.signatureTitle}
            </h2>
            <p className="text-xs mb-4" style={{ color: "var(--muted)" }}>
              {I18N.signatureInstruction}
            </p>
            <div
              className="rounded-xl overflow-hidden mb-3"
              style={{ background: "#fff", border: "1px solid var(--line)" }}
            >
              <canvas
                ref={canvasRef}
                className="w-full touch-none"
                style={{ height: "220px" }}
                onPointerDown={onCanvasPointerDown}
                onPointerMove={onCanvasPointerMove}
                onPointerUp={onCanvasPointerUp}
                onPointerLeave={onCanvasPointerUp}
              />
            </div>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={clearCanvas}
                className="btn btn-ghost flex-1 justify-center"
              >
                {I18N.signatureClear}
              </button>
              <button
                type="button"
                onClick={confirmSignature}
                className="btn btn-primary flex-1 justify-center"
              >
                {I18N.signatureConfirm}
              </button>
            </div>
          </div>
        )}

        {(step === "submitting" || step === "done" || step === "closed") && (
          <div className="glass rounded-2xl p-8 text-center fade-in">
            <div className="text-5xl mb-4">
              {step === "done" ? "✅" : "⚠️"}
            </div>
            <h2 className="text-xl font-bold mb-2">
              {step === "done" ? I18N.submittedTitle : I18N.closedTitle}
            </h2>
            <p className="text-sm mb-6" style={{ color: "var(--muted)" }}>
              {step === "done" ? I18N.submittedMsg : I18N.closedMsg}
            </p>
            {step === "done" && (
              <button
                onClick={reset}
                className="btn btn-primary w-full justify-center"
              >
                {I18N.backHome}
              </button>
            )}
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

        {registrationWarning && (
          <div
            className="mt-4 p-4 rounded-xl text-sm"
            style={{
              background: "rgba(199,119,0,0.12)",
              border: "1px solid rgba(199,119,0,0.3)",
              color: "var(--warn)",
            }}
          >
            {I18N.registrationWarning}
          </div>
        )}

        {(step as number) >= 0 && (step as number) < 4 && (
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
                ) : (
                  <>
                    {step === 0 ? I18N.regContinue : I18N.next} →
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {step === 4 && (
          <div
            className="mt-8 pt-6 flex flex-col gap-3"
            style={{ borderTop: "1px solid var(--line)" }}
          >
            <div className="flex items-center justify-between gap-4">
              <button onClick={back} className="btn btn-ghost">
                ← {I18N.back}
              </button>
              <span className="text-xs mono" style={{ color: "var(--muted)" }}>
                {I18N.step} {currentStepNum + 1} {I18N.of} {totalSteps}
              </span>
              <button
                onClick={next}
                disabled={submitting || !form.step4_signature_url}
                className={clsx(
                  "btn btn-primary",
                  (submitting || !form.step4_signature_url) &&
                    "opacity-40 pointer-events-none"
                )}
              >
                {submitting ? (
                  <span className="animate-spin">◌</span>
                ) : (
                  I18N.submit + " ✦"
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
