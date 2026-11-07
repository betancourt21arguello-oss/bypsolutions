import { useRef, useState } from "react";
import type { FormEvent } from "react";
import { cn } from "../utils/cn";
import { isSupabaseConfigured, insertLead } from "../lib/supabase";
import { usePrefersReducedMotion } from "../hooks";
import { ArrowRight, ArrowUpRight, CornerTicks, Reveal, Tag } from "./ui";

type DeviceId = "iphone12" | "s22" | "pixel6" | "otro";
type Dispo = "si" | "ocasional";

interface ConfState {
  ve: boolean;
  fib: boolean;
  cal: boolean;
  car: boolean;
  hm: boolean;
}

const DEVICES: { id: DeviceId; name: string; sub: string; dashed?: boolean }[] = [
  { id: "iphone12", name: "iPhone 12", sub: "o una versión más nueva" },
  { id: "s22", name: "Samsung Galaxy S22", sub: "o una versión más nueva" },
  { id: "pixel6", name: "Google Pixel 6", sub: "o una versión más nueva" },
  { id: "otro", name: "Otro modelo", sub: "o no tengo estos equipos", dashed: true },
];

const DEVICE_LABEL: Record<DeviceId, string> = {
  iphone12: "iPhone 12+",
  s22: "Samsung Galaxy S22+",
  pixel6: "Google Pixel 6+",
  otro: "Otro / sin equipo compatible",
};

const CONF_ITEMS: { key: keyof ConfState; label: string }[] = [
  {
    key: "ve",
    label:
      "Resido en Venezuela y mi entorno de grabación es una vivienda (la mía, o la de un familiar o amigo).",
  },
  {
    key: "fib",
    label: "Cuento con internet de fibra óptica estable y buena velocidad de subida.",
  },
  {
    key: "cal",
    label:
      "Confirmo mi interés en participar activamente, entendiendo que no hay una jornada mínima obligatoria, pero que la compensación y bonos dependerán de mi volumen de horas aprobadas.",
  },
  {
    key: "car",
    label:
      "Entiendo que solo se compensan los minutos aprobados por la IA: los videos con errores de encuadre, luz o edición no se remuneran.",
  },
  {
    key: "hm",
    label:
      "Acepto que ningún rostro debe aparecer en los videos (ni el mío, ni reflejos, ni fotos de personas) y que el headmount se porta durante las sesiones de grabación.",
  },
];

function PhoneGlyph({ dashed }: { dashed?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      className="size-6 shrink-0"
      aria-hidden="true"
    >
      <rect
        x="7"
        y="2.5"
        width="10"
        height="19"
        rx="2.6"
        strokeDasharray={dashed ? "3 2.4" : undefined}
      />
      <circle cx="12" cy="5.6" r="1.1" />
      <circle cx="12" cy="18.4" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

function CheckGlyph() {
  return (
    <svg
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M2.5 8.5l3.5 3.5 7.5-8" />
    </svg>
  );
}

function SectionLabel({ n, title, sub }: { n: string; title: string; sub?: string }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 font-mono text-[10px] tracking-[0.2em] text-signal">{n}</span>
      <div>
        <p className="font-display text-[15px] font-semibold leading-snug">{title}</p>
        {sub && <p className="mt-1 text-[13px] leading-relaxed text-mute">{sub}</p>}
      </div>
    </div>
  );
}

export default function LeadForm({
  onSubmitted,
  onDossier,
}: {
  onSubmitted: () => void;
  onDossier: () => void;
}) {
  const reduced = usePrefersReducedMotion();
  const cardRef = useRef<HTMLDivElement>(null);

  const [nombre, setNombre] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [dispositivo, setDispositivo] = useState<DeviceId | null>(null);
  const [dispo, setDispo] = useState<Dispo | null>(null);
  const [conf, setConf] = useState<ConfState>({ ve: false, fib: false, cal: false, car: false, hm: false });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ ref: string; at: Date } | null>(null);
  const [disqualified, setDisqualified] = useState<{ ref: string; at: Date } | null>(null);

  const clearError = (key: string) =>
    setErrors((prev) => {
      if (!(key in prev)) return prev;
      const next = { ...prev };
      delete next[key];
      return next;
    });

  const validate = () => {
    const e: Record<string, string> = {};
    const n = nombre.trim();
    if (n.length < 3 || !/\s/.test(n)) e.nombre = "Escribe tu nombre completo (nombre y apellido).";
    const digits = whatsapp.replace(/\D/g, "");
    if (digits.length < 9 || digits.length > 15)
      e.whatsapp = "Ingresa un número de WhatsApp válido (ej. +58 412 000 0000).";
    if (!dispositivo) e.dispositivo = "Selecciona una opción.";
    if (!dispo && dispositivo !== "otro") e.dispo = "Selecciona una opción.";
    if (!Object.values(conf).every(Boolean) && dispositivo !== "otro")
      e.conf = "Para continuar, confirma cada uno de los 5 puntos.";
    return e;
  };

  const onSubmit = async (ev: FormEvent) => {
    ev.preventDefault();
    setSendError(null);
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length > 0) {
      const first = document.getElementById("field-" + Object.keys(e)[0]);
      first?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "center" });
      return;
    }
    setSending(true);
    const refId = `AITR-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const isDisq = dispositivo === "otro";
    const compatible =
      dispositivo === "iphone12" || dispositivo === "s22" || dispositivo === "pixel6";
    const confirmed = Object.values(conf).filter(Boolean).length;
    const fitScore = Math.min(
      100,
      (compatible ? 40 : 0) + (dispo === "si" ? 40 : 0) + confirmed * 5,
    );
    try {
      await insertLead({
        nombre: nombre.trim(),
        whatsapp: whatsapp.trim(),
        dispositivo: DEVICE_LABEL[dispositivo ?? "otro"],
        disponibilidad_100h:
          dispo === "si"
            ? "Sí, tengo el tiempo para participar y apuntar a los bonos de volumen"
            : "No, solo busco algo ocasional y esporádico",
        confirmo_venezuela: conf.ve,
        confirmo_fibra: conf.fib,
        confirmo_calidad: conf.cal,
        confirmo_sin_caras: conf.car,
        confirmo_headmount: conf.hm,
        fit_score: fitScore,
        ...(isDisq
          ? {
              disqualified: true,
              disqualified_at: new Date().toISOString(),
              disqualified_by: null,
              disqualified_by_email: null,
              disqualification_reason: "No tiene dispositivo compatible",
            }
          : {}),
      });
      if (isDisq) setDisqualified({ ref: refId, at: new Date() });
      else setSent({ ref: refId, at: new Date() });
      onSubmitted();
      cardRef.current?.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
    } catch {
      setSendError(
        isSupabaseConfigured
          ? "No pudimos registrar tu solicitud. Revisa tu conexión e inténtalo de nuevo."
          : "El servidor aún no está conectado: define VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY (o edítalos en src/lib/supabase.ts) para guardar las solicitudes.",
      );
    } finally {
      setSending(false);
    }
  };

  const inputBase =
    "w-full rounded-md border bg-cream px-4 py-3.5 text-[15px] text-ink placeholder:text-faint transition-colors duration-200 focus:outline-none";

  return (
    <section id="formulario" className="mx-auto max-w-6xl scroll-mt-16 px-4 py-16 sm:py-24">
      <Reveal>
        <div className="max-w-2xl">
          <Tag>03 · FICHA DE PARTICIPANTE</Tag>
           <h2 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-4xl">
             Preselección técnica — 60 segundos
           </h2>
           <p className="mt-3 text-[15px] leading-relaxed text-mute">
              Esta preselección califica a los dos: nos adelanta el trabajo y te ahorra una llamada en
              vacío. Sé honesto — cada respuesta cuenta.
           </p>
          <button
            type="button"
            onClick={onDossier}
            className="group mt-3 inline-flex items-center gap-1.5 font-mono text-[11px] tracking-[0.1em] text-signaldeep underline decoration-signal/40 underline-offset-4 transition-colors hover:decoration-signal"
          >
            ¿DUDAS? LEER EL DOSSIER COMPLETO DEL PROYECTO <ArrowUpRight />
          </button>
        </div>
      </Reveal>

      <Reveal delay={80} className="mt-8">
        <div
          ref={cardRef}
          className="relative scroll-mt-24 rounded-lg border border-line bg-cream/80 p-5 shadow-[0_28px_70px_-38px_rgba(23,19,11,0.5)] sm:p-8"
        >
          <CornerTicks className="text-ink/25" />

          {sent || disqualified ? (
            disqualified ? (
            /* ── ESTADO: DESCALIFICADO (sin hardware compatible) ── */
            <div className="py-4 text-center">
              <svg className="mx-auto size-16" viewBox="0 0 56 56" fill="none" aria-hidden="true">
                <circle
                  className="check-circle"
                  cx="28"
                  cy="28"
                  r="25"
                  stroke="var(--color-live)"
                  strokeWidth="2.5"
                />
                <path
                  className="check-path"
                  d="M17 29.5l8 8 14-16"
                  stroke="var(--color-live)"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <p className="mt-5 font-mono text-[10px] tracking-[0.22em] text-mute">
                SEÑAL RECIBIDA · REF {disqualified.ref}
              </p>
              <h3 className="mt-2 font-display text-2xl font-bold">Gracias por tu interés</h3>
              <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-mute">
                Por el momento necesitamos que tengas el hardware específico para aplicar, pero por
                favor regístrate a nuestra base de datos de talento y te avisaremos cuando haya una
                vacante disponible para ti.
              </p>
              <div className="mx-auto mt-6 max-w-sm">
                <a
                  href="https://bypsolutionsbpo.com/form/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group inline-flex items-center justify-center gap-2 rounded-md bg-signal px-6 py-3.5 font-display text-sm font-semibold text-cream shadow-[0_14px_34px_-14px_rgba(236,74,13,0.7)] transition-all hover:bg-signaldeep active:scale-[0.98]"
                >
                  Registrate acá <ArrowUpRight />
                </a>
              </div>
              <p className="mt-4 font-mono text-[10px] tabular-nums text-faint">
                REGISTRADO · {disqualified.at.toLocaleDateString("es-VE")} ·{" "}
                {disqualified.at.toLocaleTimeString("es-VE", { hour: "2-digit", minute: "2-digit" })}
              </p>
              <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() =>
                    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" })
                  }
                  className="rounded-md border border-ink/25 px-5 py-3 font-display text-sm font-semibold transition-all hover:border-ink active:scale-[0.98]"
                >
                  Volver al inicio
                </button>
                <button
                  type="button"
                  onClick={onDossier}
                  className="group inline-flex items-center justify-center gap-2 rounded-md bg-ink px-5 py-3 font-display text-sm font-semibold text-cream transition-all hover:bg-signal active:scale-[0.98]"
                >
                  Revisar el dossier <ArrowUpRight />
                </button>
              </div>
            </div>
            ) : sent ? (
            /* ── ESTADO: ENVIADO ─────────────────────────── */
            <div className="py-4 text-center">
              <svg className="mx-auto size-16" viewBox="0 0 56 56" fill="none" aria-hidden="true">
                <circle
                  className="check-circle"
                  cx="28"
                  cy="28"
                  r="25"
                  stroke="var(--color-live)"
                  strokeWidth="2.5"
                />
                <path
                  className="check-path"
                  d="M17 29.5l8 8 14-16"
                  stroke="var(--color-live)"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <p className="mt-5 font-mono text-[10px] tracking-[0.22em] text-mute">
                SEÑAL RECIBIDA · REF {sent.ref}
              </p>
              <h3 className="mt-2 font-display text-2xl font-bold">¡Solicitud enviada!</h3>
              <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-mute">
                Un <strong className="font-semibold text-ink">reclutador te contactará por WhatsApp</strong>{" "}
                en las próximas horas para continuar con tu preselección. Mantén tu WhatsApp activo:
                el seguimiento es ágil y la llamada puede llegar hoy mismo.
              </p>
              <div className="mx-auto mt-6 max-w-sm rounded-md border border-line bg-paper/70 p-4 text-left">
                <p className="font-mono text-[10px] tracking-[0.18em] text-mute">¿QUÉ SIGUE?</p>
                <ol className="mt-3 space-y-2.5 text-[13px] leading-snug">
                  <li className="flex gap-2.5">
                    <span className="font-mono text-[10px] text-signal">01</span>
                    Te llamamos por WhatsApp (al número que registraste).
                  </li>
                  <li className="flex gap-2.5">
                    <span className="font-mono text-[10px] text-signal">02</span>
                    Entrevista corta de verificación (10–15 min).
                  </li>
                  <li className="flex gap-2.5">
                    <span className="font-mono text-[10px] text-signal">03</span>
                    Si calificas, coordinamos el envío de tu headmount sin costo.
                  </li>
                </ol>
              </div>
              <p className="mt-4 font-mono text-[10px] tabular-nums text-faint">
                REGISTRADO · {sent.at.toLocaleDateString("es-VE")} ·{" "}
                {sent.at.toLocaleTimeString("es-VE", { hour: "2-digit", minute: "2-digit" })}
              </p>
              <div className="mt-6 flex flex-col justify-center gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() =>
                    window.scrollTo({ top: 0, behavior: reduced ? "auto" : "smooth" })
                  }
                  className="rounded-md border border-ink/25 px-5 py-3 font-display text-sm font-semibold transition-all hover:border-ink active:scale-[0.98]"
                >
                  Volver al inicio
                </button>
                <button
                  type="button"
                  onClick={onDossier}
                  className="group inline-flex items-center justify-center gap-2 rounded-md bg-ink px-5 py-3 font-display text-sm font-semibold text-cream transition-all hover:bg-signal active:scale-[0.98]"
                >
                  Revisar el dossier <ArrowUpRight />
                </button>
              </div>
            </div>
            )
          : null ) : (
            /* ── ESTADO: FORMULARIO ───────────────────────── */
            <form noValidate onSubmit={onSubmit} className="space-y-8">
              {/* 01 · Contacto */}
              <div className="space-y-5">
                <SectionLabel n="01" title="Datos de contacto" />
                <div id="field-nombre">
                  <label
                    htmlFor="nombre"
                    className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.18em] text-mute"
                  >
                    Nombre completo *
                  </label>
                  <input
                    id="nombre"
                    type="text"
                    autoComplete="name"
                    placeholder="Ej: María Fernanda Rodríguez"
                    value={nombre}
                    onChange={(e) => {
                      setNombre(e.target.value);
                      clearError("nombre");
                    }}
                    className={cn(inputBase, errors.nombre ? "border-signaldeep" : "border-line")}
                  />
                  {errors.nombre && (
                    <p className="mt-1.5 font-mono text-[10px] text-signaldeep">{errors.nombre}</p>
                  )}
                </div>
                <div id="field-whatsapp">
                  <label
                    htmlFor="whatsapp"
                    className="mb-1.5 block font-mono text-[10px] uppercase tracking-[0.18em] text-mute"
                  >
                    Número de WhatsApp *
                  </label>
                  <input
                    id="whatsapp"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    placeholder="+58 412 000 0000"
                    value={whatsapp}
                    onChange={(e) => {
                      setWhatsapp(e.target.value);
                      clearError("whatsapp");
                    }}
                    className={cn(
                      inputBase,
                      "tabular-nums",
                      errors.whatsapp ? "border-signaldeep" : "border-line",
                    )}
                  />
                  <p className="mt-1.5 text-[12px] text-mute">
                    Asegúrate de que esté activo: por aquí te llamará nuestro equipo.
                  </p>
                  {errors.whatsapp && (
                    <p className="mt-1.5 font-mono text-[10px] text-signaldeep">{errors.whatsapp}</p>
                  )}
                </div>
              </div>

              <div className="border-t border-linesoft" />

              {/* 02 · Hardware */}
              <div className="space-y-4">
                <SectionLabel
                  n="02"
                  title="Filtro de hardware"
                  sub="Para este proyecto, el sistema exige sensores de cámara de alta precisión. ¿Qué dispositivo posees actualmente? (Selecciona una opción)"
                />
                <div
                  id="field-dispositivo"
                  role="radiogroup"
                  aria-label="Dispositivo que posees"
                  className="grid gap-2.5 sm:grid-cols-2"
                >
                  {DEVICES.map((d) => (
                    <label key={d.id} className="opt">
                      <input
                        type="radio"
                        name="dispositivo"
                        value={d.id}
                        checked={dispositivo === d.id}
                        onChange={() => {
                          setDispositivo(d.id);
                          clearError("dispositivo");
                        }}
                        className="sr-only"
                      />
                      <span className="opt-card">
                        <span className="opt-dot" />
                        <PhoneGlyph dashed={d.dashed} />
                        <span className="min-w-0">
                          <span className="block font-display text-[14px] font-semibold leading-tight">
                            {d.name}
                          </span>
                          <span className="block text-[12px] opacity-70">{d.sub}</span>
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
                {errors.dispositivo && (
                  <p className="font-mono text-[10px] text-signaldeep">{errors.dispositivo}</p>
                )}
              </div>

              <div className="border-t border-linesoft" />

              {/* 03 · Interés de participación */}
              <div className="space-y-4">
              <SectionLabel
                n="03"
                title="Interés de participación"
                sub="Este proyecto recompensa el volumen. La mayoría de los participantes maximizan sus ingresos alcanzando los niveles superiores de horas aprobadas. ¿Tienes la disponibilidad e interés para participar activamente y apuntar a los bonos de volumen?"
              />
                <div
                  id="field-dispo"
                  role="radiogroup"
                  aria-label="Disponibilidad"
                  className="grid gap-2.5 sm:grid-cols-2"
                >
                  {(
                    [
                      { id: "si" as Dispo, main: "Sí, tengo el tiempo para participar y apuntar a los bonos de volumen.", sub: "Proyecto continuo · Tú decides cuánto grabar" },
                      { id: "ocasional" as Dispo, main: "No, solo busco algo ocasional y esporádico.", sub: "Perfil no apto para esta preselección" },
                    ]
                  ).map((o) => (
                    <label key={o.id} className="opt">
                      <input
                        type="radio"
                        name="dispo"
                        value={o.id}
                        checked={dispo === o.id}
                        onChange={() => {
                          setDispo(o.id);
                          clearError("dispo");
                        }}
                        className="sr-only"
                      />
                      <span className="opt-card">
                        <span className="opt-dot" />
                        <span className="min-w-0">
                          <span className="block font-display text-[14px] font-semibold leading-snug">
                            {o.main}
                          </span>
                          <span className="block text-[12px] opacity-70">{o.sub}</span>
                        </span>
                      </span>
                    </label>
                  ))}
                </div>
                {errors.dispo && (
                  <p className="font-mono text-[10px] text-signaldeep">{errors.dispo}</p>
                )}
              </div>

              <div className="border-t border-linesoft" />

              {/* 04 · Confirmaciones */}
              <div className="space-y-2">
                <SectionLabel
                  n="04"
                  title="Confirmaciones de seriedad"
                  sub="Para tu seguridad y la nuestra, confirma cada punto antes de enviar:"
                />
                <div id="field-conf">
                  {CONF_ITEMS.map((c) => (
                    <label key={c.key} className="chk">
                      <input
                        type="checkbox"
                        checked={conf[c.key]}
                        onChange={() => {
                          setConf((prev) => ({ ...prev, [c.key]: !prev[c.key] }));
                          clearError("conf");
                        }}
                        className="sr-only"
                      />
                      <span className="chk-box">
                        <CheckGlyph />
                      </span>
                      <span className="text-[13px] leading-relaxed text-ink/90">{c.label}</span>
                    </label>
                  ))}
                </div>
                {errors.conf && (
                  <p className="pt-2 font-mono text-[10px] text-signaldeep">{errors.conf}</p>
                )}
              </div>

              <div className="border-t border-linesoft" />

              {/* Envío */}
              <div className="space-y-3">
                {!isSupabaseConfigured && (
                  <p className="rounded-md border border-amberish/40 bg-amberish/10 p-3.5 font-mono text-[10px] leading-relaxed tracking-[0.04em] text-amberish">
                    NOTA · MODO CONFIGURACIÓN: para guardar las solicitudes en Supabase define
                    VITE_SUPABASE_URL y VITE_SUPABASE_ANON_KEY en tu .env (o edítalos en
                    src/lib/supabase.ts).
                  </p>
                )}
                {sendError && (
                  <p
                    role="alert"
                    className="rounded-md border border-signaldeep/40 bg-signaldeep/10 p-3.5 font-mono text-[10px] leading-relaxed text-signaldeep"
                  >
                    {sendError}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={sending}
                  className="group inline-flex w-full items-center justify-center gap-2.5 rounded-md bg-signal px-6 py-4 font-display text-[15px] font-semibold text-cream shadow-[0_14px_34px_-14px_rgba(236,74,13,0.7)] transition-all duration-300 hover:bg-signaldeep active:scale-[0.99] disabled:cursor-wait disabled:opacity-75"
                >
                  {sending ? (
                    <span className="flex items-center gap-2">
                      TRANSMITIENDO SEÑAL
                      <span className="flex items-end gap-0.5 pt-1">
                        <span className="ldot size-1 rounded-full bg-cream" />
                        <span className="ldot size-1 rounded-full bg-cream" />
                        <span className="ldot size-1 rounded-full bg-cream" />
                      </span>
                    </span>
                  ) : (
                    <>
                      Enviar preselección <ArrowRight />
                    </>
                  )}
                </button>
                <p className="text-center font-mono text-[9px] tracking-[0.12em] text-faint">
                  TUS DATOS SE USAN EXCLUSIVAMENTE PARA EL PROCESO DE INCORPORACIÓN · AL ENVIAR
                  ACEPTAS SER CONTACTADO POR WHATSAPP
                </p>
              </div>
            </form>
          )}
        </div>
      </Reveal>
    </section>
  );
}
