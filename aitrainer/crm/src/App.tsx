import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { HAS_SUPABASE, supabase } from "./lib/supabase";
import { submitRecruiter } from "./lib/recruiters";
import SignaturePad from "./components/SignaturePad";

// paola-crm-v2 — 2026-08-31
const AGREEMENT_VERSION = "2026-08";

const AGREEMENT_SECTIONS: { title: string; body: string }[] = [
  {
    title: "1. Objeto y Objetivo",
    body: "El presente acuerdo regula la alianza comercial entre el Reclutador y ByP Solutions (en adelante, \"ByP\") para la identificación, filtrado y vinculación de candidatos a agentes de inteligencia artificial. El objetivo es construir equipos de alto desempeño bajo los estándares operativos y de calidad definidos por ByP.",
  },
  {
    title: "2. Estructura de Compensación",
    body: "ByP compensa al Reclutador según el siguiente esquema: $0.30 por hora de video aprobada del total de su cartera de agentes activos mensual. Calculado del 1 de cada mes al ultimo dia de mes. Y $0.70 por hora aprobada en clientes comerciales",
  },
  {
    title: "3. Responsabilidades y Filtros",
    body: "El Reclutador es responsable de aplicar los filtros técnicos, de disponibilidad y de identidad definidos por ByP, verificando el modelo de dispositivo, la conexión a internet y la documentación de cada candidato. ByP podrá rechazar candidatos que no cumplan los criterios sin obligación de pago.",
  },
  {
    title: "4. Logística de Equipos",
    body: "El Reclutador coordina la entrega, configuración y soporte inicial de los equipos asignados a sus agentes, conforme al inventario y políticas de ByP. El Reclutador responde por la custodia y devolución oportuna de los equipos asignados a su célula.",
  },
  {
    title: "5. Acuerdo de Confidencialidad (NDA)",
    body: "El Reclutador se compromete a mantener estricta confidencialidad sobre la información de campañas, procesos, datos de candidatos y cualquier material de ByP. La obligación de confidencialidad permanece vigente durante y después de la relación comercial, con las sanciones aplicables según la ley.",
  },
  {
    title: "6. Aceptación y Arranque",
    body: "Al marcar la casilla de aceptación y firmar digitalmente, el Reclutador confirma haber leído, comprendido y aceptado todos los términos de esta alianza comercial, la estructura de pagos y las políticas de confidencialidad aquí descritas, y autoriza el inicio de la relación comercial con ByP Solutions.",
  },
];

const ACCEPTANCE_LABEL =
  "Acepto los términos de esta alianza comercial, la estructura de pagos de ByP Solutions y las polítiques de confidencialidad aquí descritas.";

// ── Paola referral-only variant (/?register=paola) ──
const PAOLA_AGREEMENT_SECTIONS: { title: string; body: string }[] = [
  {
    title: "1. Objeto y Objetivo",
    body: "Nuestra expectativa es que nos ayudes a la identificación, filtrado y vinculación de candidatos a participar en el proyecto para recolección de datos para agentes de inteligencia artificial.",
  },
  {
    title: "2. Estructura de Compensación",
    body: "Ofrecemos una comisión de $20.00 por cada agente que nos refieras. Este monto se paga una vez el agente haya completado sus primeras 100 horas de grabación. La fecha de corte es el 30 de cada mes, y se paga los primeros 7 días del mes.",
  },
  {
    title: "3. Responsabilidades y Filtros",
    body: "Se solicita que le expliques a la persona interesada los elementos básicos de sus responsabilidades. Necesitamos que cada uno de tus referidos muestre un compromiso de al menos entregarnos 100 horas de grabación. También es importante que le menciones su estructura de pago. Y que le compartas tu link de afiliados: https://bypsolutionsbpo.com/aitrainer/apply/?reclutador=paola",
  },
  {
    title: "4. Aceptación y Arranque",
    body: "Al registrarte con el formulario a continuación, obtendrás acceso a un tracker donde podrás ver quiénes se han registrado con tu link, quiénes fueron rechazados y quiénes aprobados. Además podrás ver la cantidad de horas que han hecho. Al llegar a las 100 horas, obtendrás tu pago de $20 por referido.",
  },
];

const PAOLA_ACCEPTANCE_LABEL =
  "Al marcar la casilla de aceptación y firmar digitalmente, confirmas haber leído, comprendido y aceptado todos los términos de esta alianza comercial, la estructura de pagos y las políticas de confidencialidad aquí descritas, y autorizas el inicio de la relación comercial con ByP Solutions.";

// ── Raquel referral-only variant (/?register=raquel) ──
const RAQUEL_AGREEMENT_SECTIONS: { title: string; body: string }[] = [
  {
    title: "1. Objeto y Objetivo",
    body: "Nuestra expectativa es que nos ayudes a la identificación, filtrado y vinculación de candidatos a participar en el proyecto para recolección de datos para agentes de inteligencia artificial.",
  },
  {
    title: "2. Estructura de Compensación",
    body: "Ofrecemos una comisión de $20.00 por cada agente que nos refieras. Este monto se paga una vez el agente haya completado sus primeras 100 horas de grabación. La fecha de corte es el 30 de cada mes, y se paga los primeros 7 días del mes. Para clientes comerciales que consigas, ofrecemos una comisión de $0.70 la hora de grabacion aprobada de toda tu cartera. Es decir, $70 por cada 100 horas en tu cartera.",
  },
  {
    title: "3. Responsabilidades y Filtros",
    body: "Se solicita que le expliques a la persona interesada los elementos básicos de sus responsabilidades. Necesitamos que cada uno de tus referidos muestre un compromiso de al menos entregarnos 100 horas de grabación. También es importante que le menciones su estructura de pago. Y que le compartas tu link de afiliados: https://bypsolutionsbpo.com/aitrainer/apply/?reclutador=raquel. Para clientes comerciales, deben registrarse en este link: https://bypsolutionsbpo.com/aitrainer/registrocomercial/?r=raquel",
  },
  {
    title: "4. Aceptación y Arranque",
    body: "Al registrarte con el formulario a continuación, obtendrás acceso a un tracker donde podrás ver quiénes se han registrado con tu link, quiénes fueron rechazados y quiénes aprobados. Además podrás ver la cantidad de horas que han hecho. Al llegar a las 100 horas, obtendrás tu pago de $20 por referido.",
  },
];

const RAQUEL_ACCEPTANCE_LABEL =
  "Al marcar la casilla de aceptación y firmar digitalmente, confirmas haber leído, comprendido y aceptado todos los términos de esta alianza comercial, la estructura de pagos y las políticas de confidencialidad aquí descritas, y autorizas el inicio de la relación comercial con ByP Solutions.";

interface RecruiterProfile {
  id: string;
  full_name: string;
  email: string;
  role: string;
  team_capacity: number;
}

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const registerMode = params.get("register");
  const isRegisterMode = registerMode === "open" || registerMode === "paola" || registerMode === "raquel";
  const isPaolaVariant = registerMode === "paola";
  const isRaquelVariant = registerMode === "raquel";
  const isReferralVariant = isPaolaVariant || isRaquelVariant;
  const variantLabel = isPaolaVariant ? "paola" : isRaquelVariant ? "raquel" : "open";

  // Pick the right agreement per variant
  const currentAgreementSections = isPaolaVariant
    ? PAOLA_AGREEMENT_SECTIONS
    : isRaquelVariant
    ? RAQUEL_AGREEMENT_SECTIONS
    : AGREEMENT_SECTIONS;
  const currentAcceptanceLabel = isPaolaVariant
    ? PAOLA_ACCEPTANCE_LABEL
    : isRaquelVariant
    ? RAQUEL_ACCEPTANCE_LABEL
    : ACCEPTANCE_LABEL;

  // Auth state
  const [sessionChecked, setSessionChecked] = useState(false);
  const [loggedInUser, setLoggedInUser] = useState<{ id: string; email: string } | null>(null);
  const [recruiterProfile, setRecruiterProfile] = useState<RecruiterProfile | null>(null);

  // Login form state
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginLoading, setLoginLoading] = useState(false);

  // Registration form state
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [idNumber, setIdNumber] = useState("");
  const [teamCapacity, setTeamCapacity] = useState(20);
  const [role] = useState("supervisor");
  const [address, setAddress] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"binance" | "transferencia">("binance");
  const [binanceEmail, setBinanceEmail] = useState("");
  const [bankName, setBankName] = useState("");
  const [accountNumber, setAccountNumber] = useState("");

  const [agreementAccepted, setAgreementAccepted] = useState(false);
  const [signature, setSignature] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [accountApproved, setAccountApproved] = useState(false);

  // Check for existing session on mount
  useEffect(() => {
    const checkSession = async () => {
      if (!supabase) {
        setSessionChecked(true);
        return;
      }

      const { data } = await supabase.auth.getSession();
      if (data.session?.user) {
        setLoggedInUser({
          id: data.session.user.id,
          email: data.session.user.email ?? "",
        });

        // Load recruiter profile
        const { data: profile } = await supabase
          .from("recruiters")
          .select("id, full_name, email, role, team_capacity")
          .eq("id", data.session.user.id)
          .maybeSingle();

        if (profile) {
          setRecruiterProfile(profile);
        }
      }
      setSessionChecked(true);
    };

    checkSession();

    // Listen for auth changes
    let subscription: { unsubscribe: () => void } | undefined;
    if (supabase) {
      const { data } = supabase.auth.onAuthStateChange(
        async (_event, session) => {
          if (session?.user) {
            setLoggedInUser({
              id: session.user.id,
              email: session.user.email ?? "",
            });
          } else {
            setLoggedInUser(null);
            setRecruiterProfile(null);
          }
        }
      );
      subscription = data.subscription;
    }

    return () => {
      subscription?.unsubscribe();
    };
  }, []);

  // Auto-redirect: after 10s on the portal, show "Cuenta Aprobada" and go to portal-app
  useEffect(() => {
    if (!loggedInUser) return;

    const showTimer = window.setTimeout(() => {
      setAccountApproved(true);
    }, 10000);

    const redirectTimer = window.setTimeout(() => {
      window.location.href = "https://bypsolutionsbpo.com/portal-app/";
    }, 12000);

    return () => {
      window.clearTimeout(showTimer);
      window.clearTimeout(redirectTimer);
    };
  }, [loggedInUser]);

  const handleLogout = async () => {
    if (supabase) {
      await supabase.auth.signOut();
      setLoggedInUser(null);
      setRecruiterProfile(null);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);

    if (!loginEmail.trim() || !loginPassword.trim()) {
      setLoginError("Email y contraseña son obligatorios.");
      return;
    }

    if (!supabase) {
      setLoginError("Supabase no está configurado.");
      return;
    }

    setLoginLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: loginEmail.trim(),
        password: loginPassword,
      });

      if (error || !data.user) {
        setLoginError(error?.message || "Credenciales inválidas.");
        return;
      }

      // Redirect to the real CRM portal after successful login
      window.location.href = "/crm/portal/";
      return;
    } catch (err: any) {
      setLoginError(err?.message || "Error al iniciar sesión.");
    } finally {
      setLoginLoading(false);
    }
  };

  // Loading state
  if (!sessionChecked) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="glass-strong max-w-md w-full rounded-3xl p-10 text-center">
          <div className="w-12 h-12 border-4 border-pastel-blue border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-pastel-muted text-sm">Cargando...</p>
        </div>
      </div>
    );
  }

  // Portal view for logged-in users
  if (loggedInUser) {
    return (
      <div className="min-h-screen p-4 md:p-8">
        <div className="max-w-3xl mx-auto">
          <header className="flex items-center justify-between mb-8">
            <div className="flex items-center gap-3">
              <img
                src="https://bypsolutionsbpo.com/img/logo.png"
                alt="ByP Solutions"
                className="h-10 w-auto"
              />
              <div>
                <h1 className="text-lg font-extrabold text-pastel-text">
                  Portal de Reclutador
                </h1>
                <p className="text-pastel-muted text-xs">ByP Solutions</p>
              </div>
            </div>
            <button
              onClick={handleLogout}
              className="btn btn-ghost text-sm"
            >
              Cerrar Sesión
            </button>
          </header>

          <div className="glass rounded-3xl p-6 md:p-8 mb-6">
            <h2 className="text-lg font-bold text-pastel-text mb-4">
              Bienvenido/a {recruiterProfile?.full_name || loggedInUser.email}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="p-4 rounded-2xl bg-white/70 border border-pastel-blue/30">
                <div className="label mb-1">Email</div>
                <div className="text-pastel-text font-semibold">
                  {loggedInUser.email}
                </div>
              </div>
              <div className="p-4 rounded-2xl bg-white/70 border border-pastel-blue/30">
                <div className="label mb-1">Rol</div>
                <div className="text-pastel-text font-semibold capitalize">
                  {recruiterProfile?.role || "recruiter"}
                </div>
              </div>
              <div className="p-4 rounded-2xl bg-white/70 border border-pastel-blue/30">
                <div className="label mb-1">Capacidad de equipo</div>
                <div className="text-pastel-text font-semibold">
                  {recruiterProfile?.team_capacity ?? 20} agentes
                </div>
              </div>
              <div className="p-4 rounded-2xl bg-white/70 border border-pastel-blue/30">
                <div className="label mb-1">Estado</div>
                <div className="text-good font-semibold">✓ Activo</div>
              </div>
            </div>
          </div>

          <div className="glass rounded-3xl p-6 md:p-8">
            <h3 className="text-base font-bold text-pastel-text mb-3">
              Próximos pasos
            </h3>

            {accountApproved && (
              <div
                className="mb-4 p-4 rounded-2xl text-center font-bold text-base"
                style={{
                  background: "rgba(34,153,84,0.14)",
                  border: "1px solid rgba(34,153,84,0.4)",
                  color: "var(--good)",
                }}
              >
                Cuenta Aprobada
              </div>
            )}
            <ul className="space-y-2 text-sm text-pastel-muted">
              <li className="flex items-start gap-2">
                <span className="text-good mt-0.5">✓</span>
                Tu cuenta ha sido creada y tu sesión está activa.
              </li>
              <li className="flex items-start gap-2">
                <span className="text-pastel-blue mt-0.5">→</span>
                El equipo de ByP Solutions revisará tu solicitud y se pondrá en contacto contigo.
              </li>
              <li className="flex items-start gap-2">
                <span className="text-pastel-blue mt-0.5">→</span>
                Recibirás acceso completo al CRM de reclutadores una vez aprobada tu solicitud.
              </li>
            </ul>
          </div>
        </div>
      </div>
    );
  }

  // Registration success screen
  if (isRegisterMode && submitted) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="glass-strong max-w-md w-full rounded-3xl p-10 text-center">
          <div className="text-5xl mb-4">✅</div>
          <h1 className="text-xl font-extrabold text-pastel-text mb-2">
            Cuenta creada exitosamente
          </h1>
          <p className="text-pastel-muted text-sm mb-4">
            Tu registro ha sido completado. Ya has iniciado sesión automáticamente.
          </p>
          <button
            onClick={() => { window.location.href = "/crm/portal/"; }}
            className="btn btn-primary w-full justify-center"
          >
            Ir al Portal
          </button>
        </div>
      </div>
    );
  }

  // Registration form (/?register=open or /?register=paola or /?register=raquel)
  if (isRegisterMode) {
    const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setError(null);

      if (!fullName.trim() || !email.trim()) {
        setError("Nombre completo y email son obligatorios.");
        return;
      }
      if (!password.trim()) {
        setError("La contraseña es obligatoria.");
        return;
      }
      if (password.length < 6) {
        setError("La contraseña debe tener al menos 6 caracteres.");
        return;
      }
      if (password !== confirmPassword) {
        setError("Las contraseñas no coinciden.");
        return;
      }
      if (!agreementAccepted) {
        setError("Debes aceptar los términos de la alianza comercial.");
        return;
      }
      if (!signature) {
        setError("Por favor, dibuja tu firma digital.");
        return;
      }

      const payment_info =
        paymentMethod === "binance"
          ? { method: "binance", binance_email: binanceEmail }
          : { method: "transferencia", bank_name: bankName, account_number: accountNumber };

      const payload: any = {
        full_name: fullName.trim(),
        email: email.trim(),
        password,
        phone: phone.trim() || undefined,
        id_number: idNumber.trim() || undefined,
        role,
        payment_info,
        agreement_accepted: true,
        signature_url: signature,
        agreement_text_version: `${AGREEMENT_VERSION}-${variantLabel}`,
      };

      // Paola/Raquel variant: no team_capacity or address
      if (!isReferralVariant) {
        payload.team_capacity = teamCapacity;
        payload.address = address.trim() || undefined;
      }

      setSubmitting(true);
      try {
        const result = await submitRecruiter(payload);
        if (!result.ok) {
          setError(result.error || "No se pudo enviar la solicitud.");
          return;
        }
        setSubmitted(true);
      } catch (err: any) {
        setError(err?.message || "Ocurrió un error inesperado.");
      } finally {
        setSubmitting(false);
      }
    };

    return (
      <div className="min-h-screen p-4 md:p-8">
        <div className="max-w-3xl mx-auto">
          <header className="flex items-center justify-between mb-8">
            <div>
              <img
                src="https://bypsolutionsbpo.com/img/logo.png"
                alt="ByP Solutions"
                className="h-10 w-auto mb-3"
              />
            </div>
            <button
              onClick={() => {
                window.history.replaceState({}, "", window.location.pathname);
                window.location.reload();
              }}
              className="btn btn-ghost text-sm"
            >
              ← Volver al Login
            </button>
          </header>

          <header className="text-center mb-8">
            <h1 className="text-2xl md:text-3xl font-extrabold grad-text">
              {isReferralVariant ? "Registro de referidos" : "Registro de Reclutador"}
            </h1>
            <p className="text-pastel-muted text-sm mt-1">
              {isReferralVariant
                ? isPaolaVariant
                  ? "Gracias, Paola, por tu contribución en referirnos personas interesadas en participar en el estudio de recopilación de datos para inteligencia artificial."
                  : "Gracias, Raquel, por tu contribución en referirnos personas interesadas en participar en el estudio de recopilación de datos para inteligencia artificial."
                : "ByP Solutions · Alianza Comercial"}
            </p>
          </header>

          {!HAS_SUPABASE && (
            <div
              className="mb-6 p-4 rounded-2xl text-sm"
              style={{
                background: "rgba(199,119,0,0.12)",
                border: "1px solid rgba(199,119,0,0.3)",
                color: "var(--warn)",
              }}
            >
              Advertencia: Supabase no está configurado. Define VITE_SUPABASE_URL y
              VITE_SUPABASE_ANON_KEY para enviar el registro.
            </div>
          )}

          <AnimatePresence>
            <motion.form
              onSubmit={handleSubmit}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="space-y-6"
            >
              {/* Agreement panel */}
              <section className="glass rounded-3xl p-6 md:p-8">
                <h2 className="text-lg font-bold text-pastel-text mb-4">
                  {isPaolaVariant
                    ? "Acuerdo de Alianza Comercial"
                    : "Acuerdo de Alianza Comercial"}
                </h2>

                {isReferralVariant && (
                  <p className="text-pastel-muted text-sm mb-4 leading-relaxed">
                    Para nosotros en ByP Solutions es un honor, privilegio y
                    placer contar con tu contribución.
                  </p>
                )}

                <div className="space-y-4 text-sm text-pastel-text/90 leading-relaxed">
                  {currentAgreementSections.map((s) => (
                    <div key={s.title}>
                      <h3 className="font-bold text-pastel-blue mb-1">{s.title}</h3>
                      <p className="text-pastel-muted">{s.body}</p>
                    </div>
                  ))}
                </div>

                <label className="flex items-start gap-3 mt-6 p-4 rounded-2xl bg-white/70 border border-pastel-blue/30 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={agreementAccepted}
                    onChange={(e) => setAgreementAccepted(e.target.checked)}
                    className="mt-1 w-5 h-5 accent-[#7257c7]"
                  />
                  <span className="text-sm font-semibold text-pastel-text">
                    {currentAcceptanceLabel}
                  </span>
                </label>
              </section>

              {/* Form fields */}
              <section className="glass rounded-3xl p-6 md:p-8 space-y-4">
                <h2 className="text-lg font-bold text-pastel-text mb-2">
                  Tus datos
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <label className="label block mb-1">Nombre completo *</label>
                    <input
                      className="field"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Tu nombre"
                    />
                  </div>
                  <div>
                    <label className="label block mb-1">Email *</label>
                    <input
                      className="field"
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="tu@correo.com"
                    />
                  </div>
                  <div>
                    <label className="label block mb-1">Contraseña *</label>
                    <input
                      className="field"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      autoComplete="new-password"
                    />
                  </div>
                  <div>
                    <label className="label block mb-1">Confirmar contraseña *</label>
                    <input
                      className="field"
                      type="password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Repite tu contraseña"
                      autoComplete="new-password"
                    />
                  </div>
                  <div>
                    <label className="label block mb-1">WhatsApp / Teléfono</label>
                    <input
                      className="field"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+1 ..."
                    />
                  </div>
                  <div>
                    <label className="label block mb-1">Cédula / ID</label>
                    <input
                      className="field"
                      value={idNumber}
                      onChange={(e) => setIdNumber(e.target.value)}
                      placeholder="Número de documento"
                    />
                  </div>
                  {!isReferralVariant && (
                    <div>
                      <label className="label block mb-1">Capacidad de equipo (Puede modificarse más adelante)</label>
                      <input
                        className="field"
                        type="number"
                        min={1}
                        value={teamCapacity}
                        onChange={(e) => setTeamCapacity(Number(e.target.value))}
                      />
                    </div>
                  )}
                  <div>
                    <label className="label block mb-1">Rol</label>
                    <input
                      className="field"
                      value="Supervisor"
                      disabled
                      style={{ opacity: 0.7, cursor: "not-allowed" }}
                    />
                  </div>
                </div>

                {!isReferralVariant && (
                <div>
                  <label className="label block mb-1">Dirección</label>
                  <input
                    className="field"
                    value={address}
                    onChange={(e) => setAddress(e.target.value)}
                    placeholder="Dirección completa"
                  />
                </div>
                )}

                <div>
                  <label className="label block mb-2">Método de pago</label>
                  <div className="flex flex-wrap gap-3 mb-3">
                    <button
                      type="button"
                      onClick={() => setPaymentMethod("binance")}
                      className={
                        "btn " +
                        (paymentMethod === "binance"
                          ? "btn-primary"
                          : "btn-ghost")
                      }
                    >
                      Binance Pay
                    </button>
                    <button
                      type="button"
                      onClick={() => setPaymentMethod("transferencia")}
                      className={
                        "btn " +
                        (paymentMethod === "transferencia"
                          ? "btn-primary"
                          : "btn-ghost")
                      }
                    >
                      Transferencia Bs. (Tasa Binance)
                    </button>
                  </div>
                  {paymentMethod === "binance" ? (
                    <input
                      className="field"
                      type="email"
                      value={binanceEmail}
                      onChange={(e) => setBinanceEmail(e.target.value)}
                      placeholder="Email asociado a Binance Pay"
                    />
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <input
                        className="field"
                        value={bankName}
                        onChange={(e) => setBankName(e.target.value)}
                        placeholder="Nombre del banco"
                      />
                      <input
                        className="field"
                        value={accountNumber}
                        onChange={(e) => setAccountNumber(e.target.value)}
                        placeholder="Número de cuenta"
                      />
                    </div>
                  )}
                </div>
              </section>

              {/* Signature */}
              <section className="glass rounded-3xl p-6 md:p-8">
                <h2 className="text-lg font-bold text-pastel-text mb-1">
                  Firma Digital
                </h2>
                <p className="text-pastel-muted text-sm mb-4">
                  Dibuja tu firma en el recuadro para aceptar el acuerdo.
                </p>
                <SignaturePad onChange={setSignature} width={400} height={160} />
              </section>

              {error && (
                <div
                  className="p-4 rounded-2xl text-sm"
                  style={{
                    background: "rgba(192,38,78,0.12)",
                    border: "1px solid rgba(192,38,78,0.3)",
                    color: "var(--bad)",
                  }}
                >
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting || !agreementAccepted || !signature}
                className="btn btn-primary w-full justify-center text-base disabled:opacity-50"
              >
                {submitting ? "Creando cuenta..." : "Registrarse y Firmar"}
              </button>
            </motion.form>
          </AnimatePresence>
        </div>
      </div>
    );
  }

  // LOGIN PAGE (default view for aitrainer/crm/)
  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div className="max-w-md w-full">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25 }}
          className="glass-strong rounded-3xl p-10"
        >
          <div className="text-center mb-8">
            <img
              src="https://bypsolutionsbpo.com/img/logo.png"
              alt="ByP Solutions"
              className="h-14 w-auto mx-auto mb-4"
            />
            <h1 className="text-2xl font-extrabold grad-text mb-1">
              Portal de Reclutadores
            </h1>
            <p className="text-pastel-muted text-sm">
              ByP Solutions · Inicia sesión para continuar
            </p>
          </div>

          {!HAS_SUPABASE && (
            <div
              className="mb-6 p-4 rounded-2xl text-sm"
              style={{
                background: "rgba(199,119,0,0.12)",
                border: "1px solid rgba(199,119,0,0.3)",
                color: "var(--warn)",
              }}
            >
              Advertencia: Supabase no está configurado. Define VITE_SUPABASE_URL y
              VITE_SUPABASE_ANON_KEY para iniciar sesión.
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="label block mb-1">Email</label>
              <input
                className="field"
                type="email"
                value={loginEmail}
                onChange={(e) => setLoginEmail(e.target.value)}
                placeholder="tu@correo.com"
                autoComplete="email"
              />
            </div>
            <div>
              <label className="label block mb-1">Contraseña</label>
              <input
                className="field"
                type="password"
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Tu contraseña"
                autoComplete="current-password"
              />
            </div>

            {loginError && (
              <div
                className="p-4 rounded-2xl text-sm"
                style={{
                  background: "rgba(192,38,78,0.12)",
                  border: "1px solid rgba(192,38,78,0.3)",
                  color: "var(--bad)",
                }}
              >
                {loginError}
              </div>
            )}

            <button
              type="submit"
              disabled={loginLoading}
              className="btn btn-primary w-full justify-center text-base disabled:opacity-50"
            >
              {loginLoading ? "Iniciando..." : "Iniciar Sesión"}
            </button>
          </form>

        </motion.div>
      </div>
    </div>
  );
}