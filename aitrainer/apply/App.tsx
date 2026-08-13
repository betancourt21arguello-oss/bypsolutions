import { useState, useEffect, useRef, useCallback } from "react";
import clsx from "clsx";
import {
  supabase,
  HAS_SUPABASE,
  uploadFileToSupabase,
  registerAndLogin,
  saveUserProfile,
  saveApplication,
  calculateIntegrityScore,
  validateDeviceModel,
  readExifData,
  saveDigitalSignature,
} from "./supabaseClient";
import {
  FormState,
  INTEGRITY_TEST_QUESTIONS,
  ALLOWED_DEVICE_MODELS,
} from "./types";

type Step = 0 | 1 | 2 | 3 | 4 | 5 | "submitting" | "done" | "closed";

const I18N: Record<string, string> = {
  brand: "ByP Solutions",
  tagline: "Postúlate para unirte a nuestra red élite de talento virtual",
  welcomeTitle: "¡Bienvenido a ByP Solutions!",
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
  deviceCaptureLabel: "Toma una foto del frente de tu dispositivo",
  deviceCaptureHint:
    "Usa la cámara para capturar una imagen clara del frente de tu dispositivo.",
  deviceExifDetected: "Modelo detectado por la cámara:",
  deviceExifManual: "O selecciona manualmente si la cámara no lo detectó:",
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
  integrityTitle: "Test de Integridad",
  integritySubtitle:
    "Responde con sinceridad. Selecciona del 1 (Totalmente en desacuerdo) al 5 (Totalmente de acuerdo).",
  testStart: "Iniciar Test",
  testComplete: "Completar Test",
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
  step0_device_photo_url: null,
  step0_exif_model: null,
  step0_exif_make: null,
  exif_verified: false,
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
  step3_test_start_time: null,
  step3_test_responses: {},
  step3_test_duration: null,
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
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [devicePhotoFile, setDevicePhotoFile] = useState<File | null>(null);
  const [testStarted, setTestStarted] = useState(false);
  const [testTimer, setTestTimer] = useState(0);
  const [exifLoading, setExifLoading] = useState(false);
  const [exifModel, setExifModel] = useState<string | null>(null);
  const [exifMake, setExifMake] = useState<string | null>(null);
  const [manualModel, setManualModel] = useState("");
  const [deviceValidation, setDeviceValidation] = useState<
    "valid" | "invalid" | "unknown"
  >("unknown");
  const [submitted, setSubmitted] = useState(false);
  const [regEmail, setRegEmail] = useState("");
  const [regPassword, setRegPassword] = useState("");

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const drawingRef = useRef(false);
  const lastPosRef = useRef<{ x: number; y: number } | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    const ua = navigator.userAgent;
    setForm((f) => ({ ...f, user_agent: ua }));
    fetch("https://api.ipify.org?format=json")
      .then((r) => r.json())
      .then((d) => setForm((f) => ({ ...f, ip_address: d.ip || "" })))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (testStarted) {
      timerRef.current = setInterval(() => {
        setTestTimer((t) => t + 1);
      }, 1000);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [testStarted]);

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
    const responses = form.step3_test_responses;
    if (Object.keys(responses).length < 10) {
      setError("Responde las 10 preguntas antes de continuar.");
      return false;
    }
    const result = calculateIntegrityScore(
      responses,
      form.step3_test_duration || 0
    );
    if (!result.passed) {
      if (result.flags.includes("duration_too_short")) {
        setError("El test es demasiado corto. Responde con calma.");
      } else if (result.flags.includes("attention_check_failed")) {
        setError(
          "No respondiste la pregunta de verificación correctamente. Por favor responde con honestidad."
        );
      } else if (result.flags.some((f) => f.startsWith("red_flag"))) {
        setError(
          "El test detectó respuestas inconsistentes. Por favor responde con sinceridad."
        );
      } else {
        setError("No aprobaste el test de integridad.");
      }
      return false;
    }
    return true;
  }, [form]);

  const validateStep5 = useCallback((): boolean => {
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
      setStep(5);
    } else if (step === 5) {
      if (!validateStep5()) return;
      await submitForm();
    }
  }, [step, form, validateStep1, validateStep2, validateStep3, validateStep4, validateStep5, handleRegister]);

  const back = useCallback(() => {
    setError(null);
    if ((step as number) > 0) setStep(((step as number) - 1) as Step);
  }, [step]);

  const handleDeviceFile = useCallback(async (file: File) => {
    setExifLoading(true);
    setPreviewUrl(URL.createObjectURL(file));
    setDevicePhotoFile(file);
    const exifData = await readExifData(file);
    setExifModel(exifData.model || null);
    setExifMake(exifData.make || null);

    if (exifData && exifData.model) {
      const v = validateDeviceModel(exifData.model);
      if (v === "valid") {
        setDeviceValidation("valid");
        update({
          step0_phone_model: exifData.model,
          step0_exif_model: exifData.model,
          step0_exif_make: exifData.make || null,
          exif_verified: true,
        });
      } else {
        // EXIF devolvió un valor, pero no es un dispositivo permitido → rechazar
        setDeviceValidation("invalid");
        setError(I18N.deviceInvalid);
        setStep("closed");
      }
    } else {
      // EXIF vacío o undefined (ej: iOS Safari recorta metadatos) → NO rechazar.
      // Guardamos bandera oculta exif_verified: false; el candidato continúa con selección manual.
      setDeviceValidation("unknown");
      update({ exif_verified: false });
    }
    setExifLoading(false);
  }, [manualModel, update, setError, setStep]);

  const handleManualModelChange = useCallback((value: string) => {
    setManualModel(value);
    const v = validateDeviceModel(value);
    setDeviceValidation(v);
    if (v === "valid") {
      // Selección manual: no está verificada por EXIF, mantener bandera en false
      update({ step0_phone_model: value, exif_verified: false });
    }
  }, [update]);

  const startTest = useCallback(() => {
    setTestStarted(true);
    update({ step3_test_start_time: Date.now() });
  }, [update]);

  const handleTestAnswer = useCallback((qId: number, value: number) => {
    update({
      step3_test_responses: { ...form.step3_test_responses, [qId]: value },
    });
  }, [form.step3_test_responses, update]);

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
            onboarding_step: 6,
            created_at: new Date().toISOString(),
          });
        }
      }

      const responses = form.step3_test_responses;
      const scoreResult = calculateIntegrityScore(
        responses,
        form.step3_test_duration || 0
      );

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
        phone_model: form.step0_phone_model,
        exif_verified: form.exif_verified,
        device_photo_url: form.step0_device_photo_url,
        signature_url: form.step4_signature_url,
        ip_address: form.ip_address,
        user_agent: form.user_agent,
        score_test: scoreResult.score,
        status: scoreResult.passed ? "new" : "rejected",
        rejection_reason: scoreResult.passed ? null : scoreResult.flags.join(", "),
        created_at: new Date().toISOString(),
      };

      await saveApplication(payload, {
        devicePhoto: devicePhotoFile || undefined,
      });

      setSubmitted(true);
      setStep("done");
    } catch (e: any) {
      setError(e.message || "Error al enviar la solicitud.");
      setStep(5);
    } finally {
      setSubmitting(false);
    }
  }, [form, devicePhotoFile, update]);

  const reset = useCallback(() => {
    setForm(emptyForm());
    setStep(0);
    setSubmitted(false);
    setTestStarted(false);
    setTestTimer(0);
    setPreviewUrl(null);
    setDevicePhotoFile(null);
    setExifModel(null);
    setExifMake(null);
    setManualModel("");
    setDeviceValidation("unknown");
    setRegistrationWarning(false);
    setRegEmail("");
    setRegPassword("");
    setError(null);
    if (timerRef.current) clearInterval(timerRef.current);
  }, []);

  const totalSteps = 6;
  const currentStepNum =
    step === "submitting" || step === "done" || step === "closed"
      ? totalSteps
      : Number(step);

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
                    onChange={(e) => handleManualModelChange(e.target.value)}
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

                <div>
                  <label className="label block mb-2">
                    {I18N.deviceCaptureLabel}
                  </label>
                  <p className="text-xs mb-2" style={{ color: "var(--muted)" }}>
                    {I18N.deviceCaptureHint}
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleDeviceFile(f);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="btn btn-primary w-full justify-center"
                  >
                    📸 Tomar Foto
                  </button>
                  {previewUrl && (
                    <div
                      className="mt-3 rounded-xl overflow-hidden border"
                      style={{ borderColor: "var(--line)" }}
                    >
                      <img
                        src={previewUrl}
                        alt="Preview"
                        className="w-full h-48 object-cover"
                      />
                    </div>
                  )}
                  {exifLoading && (
                    <p className="text-xs mt-2" style={{ color: "var(--muted)" }}>
                      Leyendo metadatos de la imagen...
                    </p>
                  )}
                  {exifModel && (
                    <p className="text-xs mt-2 font-medium" style={{ color: "var(--good)" }}>
                      {I18N.deviceExifDetected} {exifMake} {exifModel}
                    </p>
                  )}
                  {!exifModel && form.step0_phone_model && (
                    <p className="text-xs mt-2" style={{ color: "var(--muted)" }}>
                      {I18N.deviceExifManual}
                    </p>
                  )}
                  {deviceValidation === "invalid" && (
                    <p className="text-xs mt-2 font-medium" style={{ color: "var(--bad)" }}>
                      {I18N.deviceInvalid}
                    </p>
                  )}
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
                <input
                  className="field"
                  placeholder={I18N.addressPh}
                  value={form.step2_address}
                  onChange={(e) => update({ step2_address: e.target.value })}
                />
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
            </div>
          </div>
        )}

        {step === 4 && (
          <div className="glass rounded-2xl p-5 fade-in">
            <h2 className="text-lg font-bold mb-1">
              {I18N.integrityTitle}
            </h2>
            <p className="text-xs mb-4" style={{ color: "var(--muted)" }}>
              {I18N.integritySubtitle}
            </p>

            {!testStarted ? (
              <div className="text-center py-8">
                <p className="text-sm mb-4" style={{ color: "var(--muted)" }}>
                  Tienes aproximadamente 2 minutos. Responde con honestidad.
                </p>
                <button
                  type="button"
                  onClick={startTest}
                  className="btn btn-primary px-8"
                >
                  {I18N.testStart}
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex items-center justify-between text-xs font-medium" style={{ color: "var(--muted)" }}>
                  <span>
                    Tiempo: {Math.floor(testTimer / 60)}:
                    {(testTimer % 60).toString().padStart(2, "0")}
                  </span>
                  <span>
                    {Object.keys(form.step3_test_responses).length} /{" "}
                    {INTEGRITY_TEST_QUESTIONS.length}
                  </span>
                </div>
                {INTEGRITY_TEST_QUESTIONS.map((q, idx) => {
                  const answered = form.step3_test_responses[q.id];
                  return (
                    <div
                      key={q.id}
                      className="p-4 rounded-xl"
                      style={{
                        background: "rgba(255,255,255,0.6)",
                        border: "1px solid var(--line)",
                      }}
                    >
                      <p className="text-sm font-medium mb-3">
                        {idx + 1}. {q.text}
                      </p>
                      <div className="grid grid-cols-5 gap-2">
                        {[1, 2, 3, 4, 5].map((val) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => handleTestAnswer(q.id, val)}
                            className={clsx(
                              "btn justify-center py-3 text-sm font-bold min-h-[48px]",
                              answered === val
                                ? "btn-primary"
                                : "btn-ghost"
                            )}
                          >
                            {val}
                          </button>
                        ))}
                      </div>
                      <div className="flex justify-between text-[10px] mt-1 px-1" style={{ color: "var(--muted)" }}>
                        <span>En desacuerdo</span>
                        <span>De acuerdo</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {step === 5 && (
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

        {(step as number) >= 0 && (step as number) < 5 && (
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

        {step === 5 && (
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
  );
}
