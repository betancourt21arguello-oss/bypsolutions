import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import clsx from "clsx";
import {
  ArrowRight,
  CheckCircle2,
  Smartphone,
  Truck,
  Wallet,
} from "lucide-react";
import { emptyForm, type FormState, type Step } from "./types";
import { I18N } from "./strings";
import {
  detectEquipo,
  mensajeBloqueo,
  pistaEquipo,
  verificarSeleccion,
  type DeviceDetection,
  type PhoneChoice,
} from "../apply/device-check";
import { VENEZUELA } from "../apply/venezuela";
import { ZOOM_OFFICES } from "../apply/zoomOffices";
import { mismoLugar, prefillFromCedulaVE, validateCedulaVE } from "../apply/cedulaVE";
import {
  BinanceIdField,
  PAYMENT_COPY,
  PaymentRules,
  normalizeBinanceId,
  validateBinanceId,
} from "../apply/paymentInfo";
import { UsdtWalletField, normalizeWallet, validateUsdtWallet } from "./walletInfo";

const LOGO = "https://bypsolutionsbpo.com/img/logo.png";

const PASOS_BASE: Step[] = [0, 2, 3, 4, 5, 6, 9];

export default function RegistroApp() {
  const [step, setStep] = useState<Step>(0);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [error, setError] = useState<string | null>(null);
  const errorRef = useRef<HTMLDivElement>(null);

  // Paso 0
  const [cedulaBusy, setCedulaBusy] = useState(false);
  const [cedulaNotice, setCedulaNotice] = useState<string | null>(null);
  const [cedulaBlocked, setCedulaBlocked] = useState(false);

  // Paso 2
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailNotice, setEmailNotice] = useState<string | null>(null);
  const [emailBlocked, setEmailBlocked] = useState(false);

  // Dispositivo
  const [deviceDetection, setDeviceDetection] = useState<DeviceDetection | null>(null);
  const [deviceHint, setDeviceHint] = useState<string | null>(null);
  const [deviceChecking, setDeviceChecking] = useState(false);

  // Zoom
  const [zoomMode, setZoomMode] = useState<"write" | "select">("write");
  const [zoomSearch, setZoomSearch] = useState("");
  const [showZoomOptions, setShowZoomOptions] = useState(false);
  const zoomRef = useRef<HTMLDivElement>(null);

  const [fechaHoy] = useState(() => new Date().toLocaleDateString("es-VE", { weekday: "long", year: "numeric", month: "long", day: "numeric" }));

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

  const update = useCallback(
    (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch })),
    []
  );

  const mostrarError = useCallback((msg: string) => {
    setError(msg);
    setTimeout(() => errorRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }), 120);
  }, []);

  const digitos = form.step0_cedula.replace(/\D/g, "");
  const cedulaCanonical = `${form.step0_cedula_nacionalidad}-${digitos}`;
  const email = form.step1_email.trim().toLowerCase();

  const pasos = useMemo(
    () => PASOS_BASE,
    []
  );
  const isWizardStep = typeof step === "number";
  const currentIndex = isWizardStep ? pasos.indexOf(step) : -1;

  // ------------------------------------------------------------------
  // Persistencia incremental (solo local, sin crear cuenta de Minute)
  // ------------------------------------------------------------------
  const guardar = useCallback(async (patch: Record<string, unknown>): Promise<boolean> => {
    try {
      update(patch as Partial<FormState>);
      return true;
    } catch (e) {
      console.error("guardar paso falló:", e);
      mostrarError("No pudimos guardar este paso. Revisa tu conexión y vuelve a intentarlo.");
      return false;
    }
  }, [mostrarError, update]);

  const handleDeviceChoice = useCallback(
    async (choice: PhoneChoice) => {
      setDeviceChecking(true);
      setError(null);
      const detection = await detectEquipo();
      const verdict = verificarSeleccion(choice, detection);
      setDeviceDetection(detection);
      if (verdict.veredicto !== "ok") {
        mostrarError(mensajeBloqueo(choice, verdict));
        setDeviceChecking(false);
        return;
      }
      update({
        step0_device_brand: choice,
        step0_phone_model: choice === "iphone" ? "iPhone 12 o superior" : detection.modelo || "",
        step0_detected_model:
          detection.modelo || (choice === "iphone" ? "iPhone (modelo no expuesto)" : ""),
        step0_device_platform: detection.plataforma,
        step0_device_source: detection.fuente,
        step0_device_verification: verdict.verificacion,
      });
      setDeviceChecking(false);
    },
    [mostrarError, update]
  );

  // ------------------------------------------------------------------
  // Paso 0: cedula
  // ------------------------------------------------------------------
  const verificarCedula = useCallback(async () => {
    if (digitos.length < 6) {
      mostrarError(I18N.cedulaTooShort);
      return;
    }
    setCedulaBusy(true);
    setError(null);
    setCedulaNotice(null);
    setCedulaBlocked(false);

    try {
      const ve = await validateCedulaVE(form.step0_cedula_nacionalidad, digitos);
      if (ve.success && ve.data) {
        const pf = prefillFromCedulaVE(ve.data);
        const estado = VENEZUELA.find((e) => mismoLugar(e.nombre, pf.estado));
        const municipio = estado?.municipios.find((m) => mismoLugar(m.nombre, pf.municipio));
        const parroquia = municipio?.parroquias.find((p) => mismoLugar(p.nombre, pf.parroquia));
        update({
          ...(pf.fullName ? { full_name: pf.fullName } : {}),
          ...(estado ? { estado: estado.nombre } : {}),
          ...(municipio ? { municipio: municipio.nombre } : {}),
          ...(parroquia ? { parroquia: parroquia.nombre } : {}),
        });
        setCedulaNotice(pf.fullName ? `${I18N.cedulaHello}, ${pf.fullName}` : I18N.cedulaHello);
      } else {
        setCedulaNotice(I18N.cedulaHello);
      }
      setStep(2);
    } catch (e) {
      console.error("cedula verification failed:", e);
      mostrarError("No pudimos verificar tu cédula. Revisa tu conexión y vuelve a intentarlo.");
    } finally {
      setCedulaBusy(false);
    }
  }, [cedulaCanonical, digitos, form.step0_cedula_nacionalidad, mostrarError, update]);

  // ------------------------------------------------------------------
  // Paso 2: email
  // ------------------------------------------------------------------
  const verificarEmail = useCallback(async () => {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      mostrarError(I18N.emailInvalid);
      return;
    }

    setEmailBusy(true);
    setError(null);
    setEmailNotice(null);
    setEmailBlocked(false);

    try {
      setEmailNotice(I18N.emailFree);
      setStep(3);
    } catch (e) {
      console.error("email verification failed:", e);
      mostrarError("No pudimos validar tu correo. Revisa tu conexión y vuelve a intentarlo.");
    } finally {
      setEmailBusy(false);
    }
  }, [cedulaCanonical, digitos, email, mostrarError]);

  // ------------------------------------------------------------------
  // Validaciones
  // ------------------------------------------------------------------
  const validateDevice = useCallback(() => {
    if (!form.step0_accepted) {
      mostrarError("Debes confirmar que usas el dispositivo de trabajo.");
      return false;
    }
    if (!form.step0_device_brand) {
      mostrarError("Selecciona el tipo de dispositivo que usarás para trabajar.");
      return false;
    }
    if (form.step0_device_verification === "bloqueado") {
      mostrarError(I18N.deviceInvalid);
      return false;
    }
    return true;
  }, [form.step0_accepted, form.step0_device_brand, form.step0_device_verification, mostrarError]);

  const validatePersonal = useCallback(() => {
    if (form.full_name.trim().split(/\s+/).filter(Boolean).length < 2) {
      mostrarError("Ingresa tu nombre y al menos un apellido.");
      return false;
    }
    if (!form.whatsapp.trim() || !form.whatsapp.startsWith("+58")) {
      mostrarError(I18N.invalidWhatsapp);
      return false;
    }
    if (!form.birth_date) {
      mostrarError("Selecciona tu fecha de nacimiento.");
      return false;
    }
    if (!form.adult_confirmed) {
      mostrarError("Debes confirmar que tienes 18 años o más.");
      return false;
    }
    if (!form.address.trim()) {
      mostrarError("Ingresa la dirección donde se enviará tu equipo.");
      return false;
    }
    return true;
  }, [form, mostrarError]);

  const validateLocation = useCallback(() => {
    if (!form.estado) {
      mostrarError("Selecciona tu estado.");
      return false;
    }
    if (!form.municipio) {
      mostrarError("Selecciona tu municipio.");
      return false;
    }
    if (!form.parroquia) {
      mostrarError("Selecciona tu parroquia.");
      return false;
    }
    if (form.environment_type === "commercial" && !form.business_name.trim()) {
      mostrarError("Indica el nombre y rubro de tu negocio.");
      return false;
    }
    return true;
  }, [form.business_name, form.estado, form.environment_type, form.municipio, form.parroquia, mostrarError]);

  // ------------------------------------------------------------------
  // Navegacion
  // ------------------------------------------------------------------
  const next = useCallback(async () => {
    setError(null);

    if (step === 0) {
      await verificarCedula();
      return;
    }
    if (step === 2) {
      await verificarEmail();
      return;
    }
    if (step === 3) {
      if (!validateDevice()) return;
      const ok = await guardar({
        device_brand: form.step0_device_brand,
        detected_device_model: form.step0_detected_model,
        device_platform: form.step0_device_platform,
        device_detection_source: form.step0_device_source,
        device_verification: form.step0_device_verification,
        phone_model: form.step0_phone_model,
        ip_address: form.ip_address,
        user_agent: form.user_agent,
        progress_step: 4,
      });
      if (ok) {
        setStep(4);
      }
      return;
    }
    if (step === 4) {
      if (!validatePersonal()) return;
      const ok = await guardar({
        full_name: form.full_name.trim(),
        whatsapp: form.whatsapp.trim(),
        birth_date: form.birth_date,
        adult_confirmed: form.adult_confirmed,
        address: form.address.trim(),
        ip_address: form.ip_address,
        user_agent: form.user_agent,
        progress_step: 5,
      });
      if (ok) {
        setStep(5);
      }
      return;
    }
    if (step === 5) {
      if (!validateLocation()) return;
      const ok = await guardar({
        estado: form.estado,
        municipio: form.municipio,
        parroquia: form.parroquia,
        environment_type: form.environment_type,
        business_name: form.environment_type === "commercial" ? form.business_name.trim() : null,
        progress_step: 6,
      });
      if (ok) {
        setStep(6);
      }
      return;
    }
    if (step === 6) {
      if (!form.headmount_propio && !form.zoom_office.trim()) {
        mostrarError("Selecciona o escribe la oficina ZOOM de retiro.");
        return;
      }
      const nextStep = form.headmount_propio ? 9 : 7;
      const ok = await guardar({
        headmount_propio: form.headmount_propio,
        zoom_office: form.headmount_propio ? null : form.zoom_office.trim(),
        progress_step: nextStep,
      });
      if (ok) {
        setStep(nextStep);
      }
      return;
    }
    if (step === 7) {
      if (!form.payment_skip) {
        const binanceError = validateBinanceId(form.binance_id);
        if (binanceError) {
          mostrarError(binanceError);
          return;
        }
        if (!form.binance_confirmed) {
          mostrarError(PAYMENT_COPY.confirmLabel);
          return;
        }
        const walletError = validateUsdtWallet(form.usdt_wallet);
        if (walletError) {
          mostrarError(walletError);
          return;
        }
      }
      const ok = await guardar({ progress_step: 9 });
      if (ok) {
        setStep("done");
      }
    }
  }, [
    form,
    guardar,
    mostrarError,
    step,
    validateDevice,
    validateLocation,
    validatePersonal,
    verificarCedula,
    verificarEmail,
  ]);

  const back = useCallback(() => {
    setError(null);
    if (currentIndex > 0) setStep(pasos[currentIndex - 1]);
  }, [currentIndex, pasos]);

  // ------------------------------------------------------------------
  // Datos derivados
  // ------------------------------------------------------------------
  const selectedEstado = VENEZUELA.find((e) => e.nombre === form.estado);
  const selectedMunicipio = selectedEstado?.municipios.find((m) => m.nombre === form.municipio);
  const filteredZoomOffices = form.estado
    ? ZOOM_OFFICES.filter((o) => o.estado === form.estado)
    : ZOOM_OFFICES;
  const searchedZoomOffices = filteredZoomOffices.filter((o) =>
    o.nombre.toLowerCase().includes(zoomSearch.toLowerCase())
  );

  return (
    <div className="min-h-screen pb-12">
      <header className="pt-8 pb-4 px-5 text-center">
        <img src={LOGO} alt={I18N.brand} className="mx-auto h-14 w-auto object-contain mb-2" />
        <p className="text-xs" style={{ color: "var(--muted)" }}>
          {I18N.tagline}
        </p>
      </header>

      {isWizardStep && (
        <div className="flex items-center justify-center gap-2 px-6 mb-6">
          {Array.from({ length: pasos.length }).map((_, i) => (
            <div
              key={i}
              className={clsx(
                "step-dot h-2 flex-1 max-w-[40px] rounded-full",
                i < currentIndex && "step-done",
                i === currentIndex && "step-active"
              )}
            />
          ))}
        </div>
      )}

      <main className="px-4 max-w-lg mx-auto">
        {/* ============================== 0 · CEDULA ============================== */}
        {step === 0 && (
          <div className="glass rounded-2xl p-5 fade-in">
            <div className="text-center mb-5">
              <div className="text-4xl mb-2">👋</div>
              <h2 className="text-xl font-bold grad-text">{I18N.welcomeTitle}</h2>
              <p className="text-sm mt-2" style={{ color: "var(--muted)" }}>
                {I18N.welcomeSubtitle}
              </p>
            </div>

            <h3 className="text-lg font-bold mb-1">{I18N.cedulaTitle}</h3>
            <p className="text-sm mb-4" style={{ color: "var(--muted)" }}>
              {I18N.cedulaIntro}
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void verificarCedula();
              }}
            >
              <div className="flex gap-2">
                <label className="sr-only" htmlFor="cedula-nac">{I18N.cedulaNationality}</label>
                <select
                  id="cedula-nac"
                  className="field"
                  style={{ width: 96, flexShrink: 0 }}
                  value={form.step0_cedula_nacionalidad}
                  onChange={(e) =>
                    update({ step0_cedula_nacionalidad: e.target.value as "V" | "E" })
                  }
                >
                  <option value="V">V</option>
                  <option value="E">E</option>
                </select>
                <div className="flex-1">
                  <label className="sr-only" htmlFor="cedula-num">{I18N.cedulaLabel}</label>
                  <input
                    id="cedula-num"
                    className="field mono"
                    inputMode="numeric"
                    autoComplete="off"
                    spellCheck={false}
                    enterKeyHint="search"
                    placeholder={I18N.cedulaPh}
                    value={form.step0_cedula}
                    onChange={(e) => {
                      update({ step0_cedula: e.target.value.replace(/\D/g, "").slice(0, 8) });
                      setCedulaNotice(null);
                      setCedulaBlocked(false);
                    }}
                  />
                </div>
              </div>

              <button
                type="submit"
                className="btn btn-primary w-full justify-center mt-3"
                disabled={cedulaBusy || digitos.length < 6 || cedulaBlocked}
                style={cedulaBusy || digitos.length < 6 ? { opacity: 0.6, pointerEvents: "none" } : undefined}
              >
                {cedulaBusy ? (
                  <><span className="animate-spin">◌</span> {I18N.cedulaVerifying}</>
                ) : (
                  <>{I18N.cedulaVerify} <ArrowRight size={16} /></>
                )}
              </button>
            </form>

            {cedulaNotice && (
              <div
                className="mt-4 p-3 rounded-xl text-sm"
                role="status"
                aria-live="polite"
                style={
                  cedulaBlocked
                    ? { background: "rgba(199,119,0,0.12)", border: "1px solid rgba(199,119,0,0.3)" }
                    : { background: "rgba(22,163,107,0.12)", border: "1px solid rgba(22,163,107,0.28)" }
                }
              >
                {cedulaNotice}
              </div>
            )}
          </div>
        )}

        {/* ============================== 2 · EMAIL ============================== */}
        {step === 2 && (
          <div className="glass rounded-2xl p-5 fade-in">
            <h2 className="text-lg font-bold mb-1">{I18N.emailTitle}</h2>
            <p className="text-sm mb-4" style={{ color: "var(--muted)" }}>{I18N.emailIntro}</p>

            <p
              className="mono text-sm mb-4 inline-block px-3 py-1.5 rounded-lg"
              style={{ background: "rgba(255,255,255,0.7)", border: "1px solid var(--line)" }}
            >
              {cedulaCanonical || "—"}
            </p>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void verificarEmail();
              }}
            >
              <label className="label block mb-1" htmlFor="email-step1">{I18N.emailLabel}</label>
              <input
                id="email-step1"
                className="field"
                type="email"
                inputMode="email"
                autoComplete="email"
                enterKeyHint="send"
                placeholder={I18N.emailPh}
                value={form.step1_email}
                onChange={(e) => {
                  update({ step1_email: e.target.value });
                  setEmailNotice(null);
                  setEmailBlocked(false);
                }}
              />
            </form>

            {emailNotice && (
              <div
                className="mt-4 p-3 rounded-xl text-sm"
                role="status"
                aria-live="polite"
                style={
                  emailBlocked
                    ? { background: "rgba(192,38,78,0.12)", border: "1px solid rgba(192,38,78,0.3)", color: "var(--bad)" }
                    : { background: "rgba(22,163,107,0.12)", border: "1px solid rgba(22,163,107,0.28)" }
                }
              >
                {emailNotice}
              </div>
            )}
          </div>
        )}

        {/* ============================== 3 · DISPOSITIVO ============================== */}
        {step === 3 && (
          <div className="glass rounded-2xl p-5 fade-in">
            <h3 className="text-lg font-bold mb-1">{I18N.deviceDisclaimerTitle}</h3>
            <p className="text-sm mb-4" style={{ color: "var(--muted)" }}>{I18N.deviceDisclaimerBody}</p>

            <div className="space-y-3">
              {[true, false].map((accepted) => (
                <label
                  key={String(accepted)}
                  className="flex items-start gap-3 p-4 rounded-xl cursor-pointer"
                  style={{ background: "rgba(255,255,255,0.6)", border: "1px solid var(--line)" }}
                >
                  <input
                    type="radio"
                    name="device_accept"
                    checked={form.step0_accepted === accepted}
                    onChange={() => {
                      update({ step0_accepted: accepted });
                      if (!accepted) mostrarError("Debes completar este formulario desde el dispositivo que usarás para trabajar.");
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
                {form.step0_device_brand && (
                  <p className="text-center text-sm font-semibold" style={{ color: "var(--good)" }}>
                    Equipo verificado:{" "}
                    {form.step0_detected_model ||
                      `detectado: ${deviceDetection?.plataforma || "dispositivo compatible"}`}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* ============================== 4 · DATOS PERSONALES ============================== */}
        {step === 4 && (
          <div className="glass rounded-2xl p-5 fade-in">
            <h2 className="text-lg font-bold mb-4">{I18N.personalTitle}</h2>
            <div className="space-y-4">
              <div>
                <label className="label block mb-1">{I18N.fullName}</label>
                <input
                  className="field"
                  placeholder={I18N.fullNamePh}
                  value={form.full_name}
                  onChange={(e) => update({ full_name: e.target.value })}
                />
              </div>
              <div>
                <label className="label block mb-1">{I18N.idNumber}</label>
                <input className="field mono" value={cedulaCanonical} readOnly disabled style={{ opacity: 0.75 }} />
                <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                  La confirmamos con tu cédula en el paso 1.
                </p>
              </div>
              <div>
                <label className="label block mb-1">{I18N.whatsapp}</label>
                <input
                  className="field"
                  placeholder={I18N.whatsappPh}
                  value={form.whatsapp}
                  onChange={(e) => update({ whatsapp: e.target.value })}
                />
              </div>
              <div>
                <label className="label block mb-1">Correo electrónico</label>
                <input
                  className="field"
                  type="email"
                  value={form.step1_email}
                  readOnly
                  disabled
                  style={{ opacity: 0.75 }}
                />
                <p className="mt-1 text-xs" style={{ color: "var(--muted)" }}>
                  Es el correo con el que entrarás a la aplicación.
                </p>
              </div>
              <div>
                <label className="label block mb-1">Fecha de nacimiento</label>
                <input
                  className="field"
                  type="date"
                  value={form.birth_date}
                  onChange={(e) => update({ birth_date: e.target.value })}
                />
              </div>
              <div>
                <label className="label block mb-1">Dirección de entrega</label>
                <input
                  className="field"
                  placeholder="Calle, número, apartamento o referencia"
                  value={form.address}
                  onChange={(e) => update({ address: e.target.value })}
                />
              </div>
              <label className="flex items-start gap-3 text-sm">
                <input
                  type="checkbox"
                  checked={form.adult_confirmed}
                  onChange={(e) => update({ adult_confirmed: e.target.checked })}
                  className="mt-1 h-4 w-4 accent-[#7257c7]"
                />
                <span>Confirmo que tengo 18 años o más.</span>
              </label>
            </div>
          </div>
        )}

        {/* ============================== 5 · UBICACION ============================== */}
        {step === 5 && (
          <div className="glass rounded-2xl p-5 fade-in">
            <h2 className="text-lg font-bold mb-4">{I18N.locationTitle}</h2>
            <div className="space-y-4">
              <div>
                <label className="label block mb-1">{I18N.estado}</label>
                <select
                  className="field"
                  value={form.estado}
                  onChange={(e) =>
                    update({ estado: e.target.value, municipio: "", parroquia: "", zoom_office: "" })
                  }
                >
                  <option value="">{I18N.estadoPh}</option>
                  {VENEZUELA.map((e) => (
                    <option key={e.nombre} value={e.nombre}>{e.nombre}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label block mb-1">{I18N.municipio}</label>
                <select
                  className="field"
                  value={form.municipio}
                  disabled={!form.estado}
                  onChange={(e) => update({ municipio: e.target.value, parroquia: "" })}
                >
                  <option value="">{I18N.municipioPh}</option>
                  {selectedEstado?.municipios.map((m) => (
                    <option key={m.nombre} value={m.nombre}>{m.nombre}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label block mb-1">{I18N.parroquia}</label>
                <select
                  className="field"
                  value={form.parroquia}
                  disabled={!form.municipio}
                  onChange={(e) => update({ parroquia: e.target.value })}
                >
                  <option value="">{I18N.parroquiaPh}</option>
                  {selectedMunicipio?.parroquias.map((p) => (
                    <option key={p.nombre} value={p.nombre}>{p.nombre}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="label block mb-2">{I18N.environmentType}</label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => update({ environment_type: "domestic", business_name: "" })}
                    className={clsx("card-select text-center py-3 text-sm font-semibold", form.environment_type === "domestic" && "active")}
                  >
                    {I18N.domesticEnv}
                  </button>
                  <button
                    type="button"
                    onClick={() => update({ environment_type: "commercial" })}
                    className={clsx("card-select text-center py-3 text-sm font-semibold", form.environment_type === "commercial" && "active")}
                  >
                    {I18N.commercialEnv}
                  </button>
                </div>
              </div>

              {form.environment_type === "commercial" && (
                <div className="fade-in">
                  <label className="label block mb-1">{I18N.businessName}</label>
                  <input
                    className="field"
                    placeholder={I18N.businessNamePh}
                    value={form.business_name}
                    onChange={(e) => update({ business_name: e.target.value })}
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* ============================== 6 · HEADMOUNT ============================== */}
        {step === 6 && (
          <div className="glass rounded-2xl p-5 fade-in">
            <h2 className="text-lg font-bold mb-1">{I18N.headmountTitle}</h2>
            <p className="text-sm mb-4" style={{ color: "var(--muted)" }}>{I18N.headmountIntro}</p>

            <div className="space-y-3">
              <button
                type="button"
                onClick={() => update({ headmount_propio: false })}
                className={clsx("card-select w-full text-left p-4 flex items-start gap-3", !form.headmount_propio && "active")}
              >
                <Truck size={22} aria-hidden className="shrink-0 mt-0.5" />
                <span>
                  <span className="block text-sm font-bold">{I18N.headmountComodatoTitle}</span>
                  <span className="block text-xs mt-1" style={{ color: "var(--muted)" }}>
                    {I18N.headmountComodatoDetail}
                  </span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => update({ headmount_propio: true, zoom_office: "" })}
                className={clsx("card-select w-full text-left p-4 flex items-start gap-3", form.headmount_propio && "active")}
              >
                <Smartphone size={22} aria-hidden className="shrink-0 mt-0.5" />
                <span className="flex-1">
                  <span className="block text-sm font-bold">{I18N.headmountPropioTitle}</span>
                  <span className="block text-xs mt-1" style={{ color: "var(--muted)" }}>
                    {I18N.headmountPropioDetail}
                  </span>
                  <span className="inline-flex items-center gap-1 mt-2 text-[10px] font-black uppercase tracking-wider text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-full px-2 py-0.5">
                    {I18N.headmountPropioBadge}
                  </span>
                </span>
              </button>
            </div>

            {form.headmount_propio && (
              <div
                className="mt-4 p-3 rounded-xl text-xs flex items-start gap-2"
                style={{ background: "rgba(22,163,107,0.1)", border: "1px solid rgba(22,163,107,0.24)" }}
              >
                <span>
                  No necesitas firmar el contrato de comodato ni retirar equipo en una oficina ZOOM.
                  Puedes continuar con el registro.
                </span>
              </div>
            )}

            {!form.headmount_propio && (
              <div className="mt-5 fade-in">
                <h3 className="text-sm font-bold mb-1">{I18N.zoomOfficeTitle}</h3>
                <p className="text-xs mb-3" style={{ color: "var(--muted)" }}>{I18N.zoomOfficeInstruction}</p>

                <div className="grid grid-cols-2 gap-3 mb-4">
                  <button
                    type="button"
                    onClick={() => { setZoomMode("write"); update({ zoom_office: "" }); }}
                    className={clsx("card-select text-center py-3 text-sm font-semibold", zoomMode === "write" && "active")}
                  >
                    ✍️ {I18N.zoomOfficeModeWrite}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setZoomMode("select"); update({ zoom_office: "" }); }}
                    className={clsx("card-select text-center py-3 text-sm font-semibold", zoomMode === "select" && "active")}
                  >
                    📋 {I18N.zoomOfficeModeSelect}
                  </button>
                </div>

                {zoomMode === "write" ? (
                  <div ref={zoomRef} className="relative">
                    <label className="label block mb-1">{I18N.zoomOfficeLabel}</label>
                    <input
                      className="field"
                      placeholder={I18N.zoomOfficePh}
                      value={zoomSearch}
                      onChange={(e) => { setZoomSearch(e.target.value); setShowZoomOptions(true); }}
                      onFocus={() => setShowZoomOptions(true)}
                    />
                    {showZoomOptions && zoomSearch && searchedZoomOffices.length > 0 && (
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
                              update({ zoom_office: o.nombre });
                              setZoomSearch("");
                              setShowZoomOptions(false);
                            }}
                          >
                            <p className="font-medium">{o.nombre}</p>
                            <p className="text-xs" style={{ color: "var(--muted)" }}>{o.ciudad}, {o.estado}</p>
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
                      value={form.zoom_office}
                      onChange={(e) => update({ zoom_office: e.target.value })}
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

                {form.zoom_office && (
                  <div
                    className="mt-3 p-3 rounded-xl text-xs"
                    style={{ background: "rgba(183,156,255,0.12)", border: "1px solid rgba(114,87,199,0.18)" }}
                  >
                    {(() => {
                      const office = filteredZoomOffices.find((o) => o.nombre === form.zoom_office);
                      if (!office) return <p className="font-semibold">{form.zoom_office}</p>;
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
              </div>
            )}
          </div>
        )}

        {/* ============================== 7 · PAGO ============================== */}
        {step === 7 && (
          <div className="glass rounded-2xl p-5 fade-in">
            <h2 className="text-lg font-bold mb-1">{PAYMENT_COPY.title}</h2>
            <p className="text-sm mb-4" style={{ color: "var(--muted)" }}>{PAYMENT_COPY.intro}</p>

            <div className="mb-4">
              <PaymentRules />
            </div>

            {form.payment_skip ? (
              <div
                className="p-4 rounded-2xl text-sm"
                style={{ background: "rgba(154,215,229,0.16)", border: "1px solid rgba(8,121,143,0.2)" }}
              >
                <p className="font-semibold mb-1">Sin problema por ahora</p>
                <p style={{ color: "var(--muted)" }}>
                  {PAYMENT_COPY.skipHint} Podrás continuar con el registro sin problema.
                </p>
                <button
                  type="button"
                  onClick={() => { update({ payment_skip: false }); setError(null); }}
                  className="btn btn-ghost text-xs mt-3"
                >
                  Escribirlo ahora
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <BinanceIdField
                  id="binance-id-registro"
                  value={form.binance_id}
                  onChange={(next) => { update({ binance_id: next }); if (error) setError(null); }}
                />

                <UsdtWalletField
                  id="usdt-wallet-registro"
                  value={form.usdt_wallet}
                  onChange={(next) => { update({ usdt_wallet: next }); if (error) setError(null); }}
                />

                <label className="flex items-start gap-3 text-sm">
                  <input
                    type="checkbox"
                    checked={form.binance_confirmed}
                    onChange={(e) => { update({ binance_confirmed: e.target.checked }); if (error) setError(null); }}
                    className="mt-1 h-4 w-4 accent-[#7257c7]"
                  />
                  <span>{PAYMENT_COPY.confirmLabel}</span>
                </label>

                <div className="pt-3" style={{ borderTop: "1px solid var(--line)" }}>
                  <label className="flex items-start gap-3 text-sm">
                    <input
                      type="checkbox"
                      checked={form.payment_skip}
                      onChange={(e) => { update({ payment_skip: e.target.checked }); if (error) setError(null); }}
                      className="mt-1 h-4 w-4 accent-[#7257c7]"
                    />
                    <span>
                      <span className="font-semibold">{PAYMENT_COPY.skipLabel}</span>
                      <span className="block text-xs mt-0.5" style={{ color: "var(--muted)" }}>
                        {PAYMENT_COPY.skipHint}
                      </span>
                    </span>
                  </label>
                </div>
              </div>
            )}

            <div
              className="mt-4 p-3 rounded-xl text-xs flex items-start gap-2"
              style={{ background: "rgba(183,156,255,0.12)", border: "1px solid rgba(114,87,199,0.18)" }}
            >
              <Wallet size={14} aria-hidden className="shrink-0 mt-0.5" />
              <span>
                El pago Tier 2 se calcula sobre las horas aprobadas del mes que
                sincronizamos desde Train Them AI.
              </span>
            </div>
          </div>
        )}

        {/* ============================== FIN ============================== */}
        {step === "done" && (
          <div className="glass rounded-2xl p-8 text-center fade-in">
            <div className="text-5xl mb-4">✅</div>
            <h2 className="text-xl font-bold mb-2">{I18N.doneTitle}</h2>
            <p className="text-sm mb-6" style={{ color: "var(--muted)" }}>
              {I18N.doneMsg.replace("{supervisor}", "tu supervisor")}
            </p>
          </div>
        )}

        {error && (
          <div
            ref={errorRef}
            className="mt-4 p-4 rounded-xl text-sm"
            style={{ background: "rgba(192,38,78,0.12)", border: "1px solid rgba(192,38,78,0.3)", color: "var(--bad)" }}
          >
            {error}
          </div>
        )}

        {isWizardStep && (step as number) >= 1 && step !== 7 && (
          <div className="mt-8 pt-6 flex flex-col gap-3" style={{ borderTop: "1px solid var(--line)" }}>
            <div className="flex items-center justify-between gap-4">
              <button onClick={back} className="btn btn-ghost">← {I18N.back}</button>
              <span className="text-xs mono" style={{ color: "var(--muted)" }}>
                {I18N.step} {currentIndex + 1} {I18N.of} {pasos.length}
              </span>
              <button
                onClick={() => void next()}
                disabled={emailBusy}
                className="btn btn-primary"
              >
                {emailBusy ? (
                  <><span className="animate-spin">◌</span> {I18N.emailVerifying}</>
                ) : (
                  <>{I18N.saveAndContinue} <ArrowRight size={16} /></>
                )}
              </button>
            </div>
          </div>
        )}

        {step === 7 && (
          <div className="mt-8 pt-6 flex flex-col gap-3" style={{ borderTop: "1px solid var(--line)" }}>
            <div className="flex items-center justify-between gap-4">
              <button onClick={back} className="btn btn-ghost">← {I18N.back}</button>
              <span className="text-xs mono" style={{ color: "var(--muted)" }}>
                {I18N.step} {currentIndex + 1} {I18N.of} {pasos.length}
              </span>
              <button onClick={() => void next()} className="btn btn-primary">
                Enviar mi registro <ArrowRight size={16} />
              </button>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
