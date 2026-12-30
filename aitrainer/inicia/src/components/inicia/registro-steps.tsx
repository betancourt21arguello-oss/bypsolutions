import { useState } from "react";
import { Option, PrimaryButton, StepShell } from "@/components/quiz/steps";
import { estadoCedula } from "@/lib/onboarding-api";
import { fullNameFromCedulaVE, validateCedulaVE } from "@/lib/cedula-ve";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const ML_URL =
  "https://articulo.mercadolibre.com.ve/MLV-1036389314-soporte-para-la-cabeza-headmount-arnes-para-celular-ajustable-y-comodo-_JM";

const REQUISITOS_CLAVE = [
  { id: "largo", texto: "Mínimo 8 caracteres", cumple: (p: string) => p.length >= 8 },
  { id: "mayuscula", texto: "Una letra mayúscula (A-Z)", cumple: (p: string) => /[A-Z]/.test(p) },
  { id: "minuscula", texto: "Una letra minúscula (a-z)", cumple: (p: string) => /[a-z]/.test(p) },
  { id: "numero", texto: "Un número (0-9)", cumple: (p: string) => /\d/.test(p) },
  { id: "sin_espacios", texto: "Sin espacios", cumple: (p: string) => !/\s/.test(p) },
];

const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const maxBirthDate = () => {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 18);
  return isoDate(d);
};

const esMayorDeEdad = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, day] = value.split("-").map(Number);
  const birth = new Date(y, m - 1, day);
  const limit = new Date();
  limit.setFullYear(limit.getFullYear() - 18);
  return birth <= limit;
};

const inputClass =
  "mt-1 w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-base text-slate-900 outline-none focus:border-sky-400 disabled:opacity-60";

const errorBox = (msg: string) => (
  <div role="alert" className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-700">
    {msg}
  </div>
);

/* ------------------------------ Paso 11 · Cédula ------------------------------ */

export function CedulaStep({
  initial,
  onNext,
  onResume,
}: {
  initial: { cedula: string; nacionalidad: "V" | "E" };
  onNext: (datos: { cedula: string; nacionalidad: "V" | "E"; nombre: string; nombreDesdePadron: boolean }) => void;
  onResume: (cedula: string, correo: string) => Promise<string | null>;
}) {
  const [nacionalidad, setNacionalidad] = useState<"V" | "E">(initial.nacionalidad);
  const [cedula, setCedula] = useState(initial.cedula);
  const [loading, setLoading] = useState(false);
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState("");
  const [etapa, setEtapa] = useState<"cedula" | "correo">("cedula");
  const [correo, setCorreo] = useState("");
  const digits = cedula.replace(/\D/g, "").slice(0, 8);
  const ok = digits.length >= 6;

  async function verificar() {
    setTouched(true);
    setError("");
    if (!ok || loading) return;
    setLoading(true);
    try {
      const estado = await estadoCedula(digits).catch(() => null);
      if (estado === "finalizado") {
        setError(
          "Tu solicitud ya fue enviada. Un reclutador te contactará por WhatsApp. Si necesitas ayuda, escríbenos.",
        );
        return;
      }
      if (estado === "en_progreso") {
        setEtapa("correo");
        return;
      }
      let nombre = "";
      try {
        const res = await validateCedulaVE(nacionalidad, digits);
        nombre = res.success && res.data ? fullNameFromCedulaVE(res.data) : "";
      } catch {
        nombre = "";
      }
      onNext({ cedula: digits, nacionalidad, nombre, nombreDesdePadron: Boolean(nombre) });
    } finally {
      setLoading(false);
    }
  }

  async function reanudar() {
    setError("");
    const email = correo.trim().toLowerCase();
    if (!EMAIL_RE.test(email)) {
      setError("Escribe el correo que usaste al empezar tu registro.");
      return;
    }
    setLoading(true);
    try {
      const err = await onResume(digits, email);
      if (err) setError(err);
    } finally {
      setLoading(false);
    }
  }

  if (etapa === "correo") {
    return (
      <StepShell title="Ya empezaste tu registro" subtitle="Escribe el correo que usaste al empezar para continuar donde lo dejaste.">
        <label className="block">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Correo electrónico</span>
          <input
            className={inputClass}
            type="email"
            value={correo}
            disabled={loading}
            onChange={(e) => setCorreo(e.target.value)}
            inputMode="email"
            autoComplete="email"
            autoCapitalize="none"
            placeholder="tucorreo@ejemplo.com"
            maxLength={254}
          />
        </label>
        {error ? errorBox(error) : null}
        <div className="mt-6 grid gap-3 md:grid-cols-2">
          <button
            type="button"
            className="rounded-2xl border border-slate-200 bg-white px-6 py-4 font-semibold text-slate-700 hover:bg-slate-50"
            disabled={loading}
            onClick={() => {
              setEtapa("cedula");
              setError("");
            }}
          >
            ← Otra cédula
          </button>
          <PrimaryButton onClick={reanudar} disabled={loading || !correo.trim()}>
            {loading ? "Buscando tu registro…" : "Continuar mi registro →"}
          </PrimaryButton>
        </div>
      </StepShell>
    );
  }

  return (
    <StepShell title="Cédula de identidad" subtitle="Verificamos tu cédula en el padrón para agilizar tu registro.">
      <div className="grid grid-cols-[120px_1fr] gap-3">
        <label className="block">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Nacionalidad</span>
          <select
            className={inputClass}
            value={nacionalidad}
            onChange={(e) => setNacionalidad(e.target.value as "V" | "E")}
          >
            <option value="V">V</option>
            <option value="E">E</option>
          </select>
        </label>
        <label className="block">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Número de cédula</span>
          <input
            className={inputClass}
            value={cedula}
            inputMode="numeric"
            autoComplete="off"
            placeholder="12345678"
            onChange={(e) => setCedula(e.target.value.replace(/\D/g, "").slice(0, 8))}
          />
        </label>
      </div>
      {touched && !ok ? <p className="mt-2 text-sm text-rose-600">Escribe entre 6 y 8 dígitos.</p> : null}
      {error ? errorBox(error) : null}
      <div className="mt-6">
        <PrimaryButton onClick={verificar} disabled={loading || !ok}>
          {loading ? "Verificando cédula…" : "Verificar cédula →"}
        </PrimaryButton>
      </div>
    </StepShell>
  );
}

/* --------------------------- Paso 11A · Nombre y correo --------------------------- */

export function EmailStep({
  nombre: nombreInicial,
  bloqueado,
  onNext,
}: {
  nombre: string;
  bloqueado: boolean;
  onNext: (nombre: string, correo: string) => Promise<string | null>;
}) {
  const [nombre, setNombre] = useState(nombreInicial);
  const [correo, setCorreo] = useState("");
  const [touched, setTouched] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const nombreOk = nombre.trim().length >= 3;
  const correoOk = EMAIL_RE.test(correo.trim());

  async function continuar() {
    setTouched(true);
    setError("");
    if (!nombreOk || !correoOk || enviando) return;
    setEnviando(true);
    const err = await onNext(nombre.trim(), correo.trim().toLowerCase());
    if (err) setError(err);
    setEnviando(false);
  }

  return (
    <StepShell
      title="Confirma tus datos"
      subtitle="Revisa tu nombre y escribe el correo que usarás para acceder a tu app de captura."
    >
      <label className="block">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Nombre completo</span>
        <input
          className={inputClass}
          value={nombre}
          readOnly={bloqueado}
          disabled={bloqueado || enviando}
          onChange={(e) => setNombre(e.target.value)}
          autoComplete="name"
          placeholder="Nombres y apellidos"
          maxLength={120}
        />
      </label>
      <p className="mt-1 text-xs text-slate-500">
        {bloqueado
          ? "Tomamos este nombre de tu cédula."
          : "No encontramos tu cédula en el padrón. Escribe tu nombre completo."}
      </p>
      {touched && !nombreOk ? <p className="mt-1 text-sm text-rose-600">Escribe tu nombre completo.</p> : null}

      <label className="mt-5 block">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Correo electrónico</span>
        <input
          className={inputClass}
          type="email"
          value={correo}
          disabled={enviando}
          onChange={(e) => setCorreo(e.target.value)}
          onBlur={() => setTouched(true)}
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          placeholder="tucorreo@ejemplo.com"
          maxLength={254}
        />
      </label>
      {touched && !correoOk ? (
        <p className="mt-1 text-sm text-rose-600">Escribe un correo válido, por ejemplo nombre@correo.com</p>
      ) : null}
      {error ? errorBox(error) : null}
      <div className="mt-6">
        <PrimaryButton onClick={continuar} disabled={enviando || !nombreOk || !correoOk}>
          {enviando ? "Guardando tu avance…" : "Continuar →"}
        </PrimaryButton>
      </div>
    </StepShell>
  );
}

/* ------------------------------ Paso 11B · Detalles ------------------------------ */

export function DetailsStep({
  whatsapp: whatsappInicial,
  fechaNacimiento: fechaInicial,
  onNext,
}: {
  whatsapp: string;
  fechaNacimiento: string;
  onNext: (datos: { whatsapp: string; fechaNacimiento: string; password: string }) => void;
}) {
  const [whatsapp, setWhatsapp] = useState(whatsappInicial);
  const [fecha, setFecha] = useState(fechaInicial);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [touched, setTouched] = useState(false);

  const phoneOk = whatsapp.replace(/\D/g, "").length >= 7;
  const fechaOk = esMayorDeEdad(fecha);
  const requisitos = REQUISITOS_CLAVE.map((r) => ({ ...r, ok: r.cumple(password) }));
  const claveOk = requisitos.every((r) => r.ok);
  const matchOk = password.length > 0 && password === confirm;
  const puedeContinuar = phoneOk && fechaOk && claveOk && matchOk;

  return (
    <StepShell
      title="Tus datos de contacto"
      subtitle="Estos datos crean tu acceso a la app de captura. La contraseña la eliges tú."
    >
      <label className="block">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">WhatsApp</span>
        <input
          className={inputClass}
          value={whatsapp}
          inputMode="tel"
          autoComplete="tel"
          placeholder="+58 412 0000000"
          onChange={(e) => setWhatsapp(e.target.value)}
        />
      </label>
      {touched && !phoneOk ? <p className="mt-1 text-sm text-rose-600">Escribe un número válido.</p> : null}

      <label className="mt-5 block">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Fecha de nacimiento</span>
        <input
          className={inputClass}
          type="date"
          value={fecha}
          max={maxBirthDate()}
          onChange={(e) => setFecha(e.target.value)}
        />
      </label>
      {touched && !fechaOk ? <p className="mt-1 text-sm text-rose-600">Debes tener 18 años o más.</p> : null}

      <label className="mt-5 block">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Contraseña de tu app de captura</span>
        <div className="relative">
          <input
            className={inputClass}
            type={show ? "text" : "password"}
            value={password}
            autoComplete="new-password"
            onChange={(e) => setPassword(e.target.value)}
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-bold text-sky-600"
          >
            {show ? "Ocultar" : "Ver"}
          </button>
        </div>
      </label>
      <ul className="mt-2 space-y-1 text-xs">
        {requisitos.map((r) => (
          <li key={r.id} className={r.ok ? "text-emerald-600" : "text-slate-500"}>
            {r.ok ? "✓" : "•"} {r.texto}
          </li>
        ))}
      </ul>

      <label className="mt-4 block">
        <span className="text-xs font-bold uppercase tracking-wider text-slate-500">Repite la contraseña</span>
        <input
          className={inputClass}
          type={show ? "text" : "password"}
          value={confirm}
          autoComplete="new-password"
          onChange={(e) => setConfirm(e.target.value)}
        />
      </label>
      {touched && confirm.length > 0 && !matchOk ? (
        <p className="mt-1 text-sm text-rose-600">Las contraseñas no coinciden.</p>
      ) : null}

      <div className="mt-6">
        <PrimaryButton
          onClick={() => {
            setTouched(true);
            if (puedeContinuar) onNext({ whatsapp: whatsapp.trim(), fechaNacimiento: fecha, password });
          }}
          disabled={!puedeContinuar && touched}
        >
          Continuar →
        </PrimaryButton>
      </div>
    </StepShell>
  );
}

/* ------------------------------ Paso 12 · Entorno ------------------------------ */

const ENTORNOS = [
  { id: "residencial", title: "🏠 Residencial", desc: "Visitas a hogares y zonas residenciales." },
  { id: "comercial", title: "🏢 Comercial", desc: "Visitas a comercios, oficinas y locales." },
] as const;

export function EntornoStep({
  onSubmit,
  submitting,
  error,
}: {
  onSubmit: (entorno: "residencial" | "comercial") => void;
  submitting: boolean;
  error: string;
}) {
  const [entorno, setEntorno] = useState<"residencial" | "comercial" | null>(null);
  return (
    <StepShell title="Elige tu entorno" subtitle="Selecciona dónde prefieres realizar tus actividades.">
      <div className="grid gap-3">
        {ENTORNOS.map((e) => (
          <Option key={e.id} active={entorno === e.id} onClick={() => setEntorno(e.id)}>
            <span className="block">{e.title}</span>
            <span className="block text-xs font-medium text-slate-500">{e.desc}</span>
          </Option>
        ))}
      </div>
      {error ? errorBox(error) : null}
      <div className="mt-6">
        <PrimaryButton onClick={() => entorno && onSubmit(entorno)} disabled={!entorno || submitting}>
          {submitting ? "Enviando tu postulación…" : "Enviar mi postulación ✓"}
        </PrimaryButton>
      </div>
    </StepShell>
  );
}


/* ------------------------- Compra de headmount · instrucción ------------------------- */

function RegresarButton({ onBack, disabled }: { onBack: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      onClick={onBack}
      disabled={disabled}
      className="mt-4 w-full rounded-2xl border border-slate-300 px-6 py-3 font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
    >
      Regresar
    </button>
  );
}

export function ComprarStep({ onBuy, onBack }: { onBuy: () => void; onBack: () => void }) {
  return (
    <StepShell
      title="Adquiere tu headmount"
      subtitle="Compra el soporte en Mercado Libre y guarda el código que recibirás junto con tu headmount."
    >
      <div className="rounded-2xl border border-sky-200 bg-sky-50 p-4 text-sm text-slate-700">
        <div className="flex justify-between"><strong>Pagas hoy</strong><span>$20 BCV</span></div>
        <div className="mt-1 flex justify-between text-emerald-700"><strong>Recuperas</strong><span>$20 USDT</span></div>
        <p className="mt-3 text-xs text-slate-500">
          Si logras tus primeras 51 horas de producción, se te reembolsa el valor del headmount ($20) en USDT
          junto con tu cobro.
        </p>
      </div>
      <button
        type="button"
        onClick={() => {
          window.open(ML_URL, "_blank", "popup,width=960,height=760,noopener,noreferrer");
          onBuy();
        }}
        className="mt-5 flex w-full items-center justify-center rounded-2xl bg-yellow-300 px-6 py-4 font-bold text-slate-900 transition hover:bg-yellow-400"
      >
        🛒 Comprar headmount en Mercado Libre
      </button>
      <RegresarButton onBack={onBack} />
    </StepShell>
  );
}

export function CompraCodigoStep({
  onVerify,
  onBack,
}: {
  onVerify: (codigo: string) => Promise<string | void>;
  onBack: () => void;
}) {
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const formatoValido = /^[0-9A-F]{4}-[0-9A-F]{4}$/.test(codigo.trim());
  return (
    <StepShell
      title="Compra el progreso"
      subtitle="Cuando recibas el headmount que compraste, encontrarás un código en el paquete. Ingrésalo a continuación para seguir con tu registro."
    >
      <form onSubmit={async (event) => {
        event.preventDefault();
        if (!formatoValido || busy) return;
        setBusy(true);
        setError("");
        try {
          setError((await onVerify(codigo.trim())) ?? "");
        } catch {
          setError("No pudimos validar el código. Intenta nuevamente.");
        } finally {
          setBusy(false);
        }
      }}>
        <label htmlFor="codigo-headmount" className="block font-semibold text-slate-900">
          Código del headmount
        </label>
        <input
          id="codigo-headmount"
          className="mt-2 w-full rounded-xl border border-slate-300 px-4 py-3 uppercase"
          placeholder="XXXX-XXXX"
          autoCapitalize="characters"
          autoComplete="off"
          spellCheck={false}
          maxLength={9}
          value={codigo}
          onChange={(event) => {
            setCodigo(event.target.value.toUpperCase());
            setError("");
          }}
          disabled={busy}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? "codigo-headmount-error" : undefined}
        />
        {error && <p id="codigo-headmount-error" role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
        <div className="mt-4">
          <PrimaryButton type="submit" disabled={!formatoValido || busy}>
            {busy ? "Validando…" : "Validar código y continuar"}
          </PrimaryButton>
        </div>
        <RegresarButton onBack={onBack} disabled={busy} />
      </form>
    </StepShell>
  );
}

