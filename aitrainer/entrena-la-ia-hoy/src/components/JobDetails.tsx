import type { ReactNode } from "react";
import { ArrowRight, ArrowUpRight, CornerTicks, Reveal, Tag } from "./ui";

const IMG_MISSION =
  "https://images.pexels.com/photos/9788573/pexels-photo-9788573.jpeg?auto=compress&cs=tinysrgb&fit=crop&h=627&w=1200";

const TIERS = [
  { n: "NIVEL INICIAL", label: "Participación base", meta: "0–100 H · $2.00/H", total: "$200.00", top: false },
  { n: "NIVEL DE VOLUMEN", label: "Rendimiento", meta: "101–159 H · $2.50/H", total: "$300.00", top: false },
  { n: "NIVEL SUPERIOR", label: "Alto volumen", meta: "160 H+ · $2.80/H", total: "$448.00", top: true },
];

function IconHeadmount() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="size-6" aria-hidden="true">
      <circle cx="12" cy="11" r="6.2" />
      <rect x="9.2" y="3.2" width="5.6" height="3.6" rx="1" />
      <path d="M5.5 15.5 4 21M18.5 15.5 20 21" />
    </svg>
  );
}
function IconRemote() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="size-6" aria-hidden="true">
      <path d="M4 11.2 12 4l8 7.2V20H4z" />
      <path d="M9.4 14.5a4 4 0 0 1 5.2 0M10.8 16.6a2 2 0 0 1 2.4 0" />
      <circle cx="12" cy="18.4" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}
function IconSupervisor() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="size-6" aria-hidden="true">
      <path d="M4.5 14v-1.5a7.5 7.5 0 0 1 15 0V14" />
      <rect x="3.5" y="13.5" width="3.6" height="5.5" rx="1.2" />
      <rect x="16.9" y="13.5" width="3.6" height="5.5" rx="1.2" />
      <path d="M18.5 19v1a2 2 0 0 1-2 2h-2.5" />
    </svg>
  );
}
function IconPrivacy() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className="size-6" aria-hidden="true">
      <path d="M3.5 12s3-5.5 8.5-5.5S20.5 12 20.5 12s-3 5.5-8.5 5.5S3.5 12 3.5 12Z" />
      <circle cx="12" cy="12" r="2.4" />
      <path d="M4.5 4.5l15 15" />
    </svg>
  );
}

const CARDS: { icon: ReactNode; title: string; text: string }[] = [
  {
    icon: <IconHeadmount />,
    title: "Headmount sin costo",
    text: "Te enviamos el soporte de cabeza a tu domicilio. Tú solo pones el tiempo y el teléfono.",
  },
  {
    icon: <IconRemote />,
    title: "100% remoto y flexible",
    text: "Tú decides cuánto participar. Los niveles de compensación e incentivos dependen directamente del volumen de datos aprobados que alcances.",
  },
  {
    icon: <IconSupervisor />,
    title: "Capacitación + soporte técnico",
    text: "Capacitación inicial incluida y acompañamiento técnico y de control de calidad durante tu participación.",
  },
  {
    icon: <IconPrivacy />,
    title: "Privacidad garantizada",
    text: "Ningún rostro debe verse en los videos. Nunca: ni el tuyo, ni reflejos, ni fotos de personas.",
  },
];

const STEPS = [
  { t: "Completa esta ficha", d: "60 segundos. Nos dice si encajas en el proyecto." },
  { t: "Contacto por WhatsApp", d: "Un coordinador te llama para verificar detalles técnicos." },
  { t: "Recibe tu headmount", d: "Lo enviamos a tu domicilio, sin costo." },
  { t: "Grabas y recibes compensación", d: "Subes tus clips y recibes el pago mensual por tus horas aprobadas." },
];

function Check() {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 size-3.5 shrink-0 text-live" aria-hidden="true">
      <path d="M2.5 8.5l3.5 3.5 7.5-8" />
    </svg>
  );
}

export default function JobDetails({ onDossier }: { onDossier: () => void }) {
  return (
    <section className="mx-auto max-w-6xl px-4 py-16 sm:py-24">
      <Reveal>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <Tag>01 · LA PARTICIPACIÓN</Tag>
            <h2 className="mt-3 max-w-xl font-display text-3xl font-bold tracking-tight sm:text-4xl">
              Tu mirada es el dato que entrena a la IA
            </h2>
          </div>
          <button
            type="button"
            onClick={onDossier}
            className="group inline-flex items-center gap-2 rounded-md border border-ink/25 px-4 py-2.5 font-mono text-[11px] tracking-[0.14em] text-ink transition-all duration-300 hover:border-ink hover:bg-cream"
          >
            DOSSIER COMPLETO <ArrowUpRight />
          </button>
        </div>
      </Reveal>

      {/* Misión */}
      <Reveal delay={80} className="mt-8">
        <div className="grid overflow-hidden rounded-lg border border-line bg-cream shadow-[0_24px_60px_-30px_rgba(23,19,11,0.4)] lg:grid-cols-2">
          <div className="relative min-h-[230px] overflow-hidden sm:min-h-[300px]">
            <img
              src={IMG_MISSION}
              alt="Mirada en primera persona cocinando en la cocina"
              loading="lazy"
              className="kb-img absolute inset-0 h-full w-full object-cover"
            />
            <span className="absolute left-3 top-3 rounded-sm bg-ink/85 px-2 py-1 font-mono text-[9px] tracking-[0.18em] text-cream">
              CLIP · POV 45° · SIN CARAS
            </span>
            <span className="absolute bottom-3 left-3 font-mono text-[9px] tracking-[0.14em] text-cream drop-shadow">
              TUS MANOS, SIEMPRE EN CUADRO
            </span>
          </div>
          <div className="p-6 sm:p-8">
            <h3 className="font-display text-xl font-semibold">
              Participante de recolección de video POV
            </h3>
            <p className="mt-3 text-sm leading-relaxed text-mute">
              Grabas videos en primera persona, segun lo que haya disponible en la app. Las
              actividades disponibles no suelen ser compatibles con tu rutina habitual. Por ello, es
              necesario que tengas tiempo extra para hacer las actividades especificas. Cada dia, hay
              una lista de aproximadamente 70 actividades de las que puedes elegir. Son actividades de
              limpieza y mantenimiento del hogar. El objetivo es que hagas al menos 3 horas de video
              diarias.
            </p>
            <ul className="mt-5 grid gap-2.5 sm:grid-cols-2">
              {[
                "Headmount a 45°, manos libres",
                "1080p · 30 FPS · horizontal",
                "Privacidad: ningún rostro visible",
                "Una tarea = un solo clip",
              ].map((t) => (
                <li key={t} className="flex items-start gap-2 text-[13px] leading-snug">
                  <Check /> {t}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Reveal>

      {/* Requisitos indispensables */}
      <Reveal delay={90} className="mt-6">
        <div className="rounded-lg border border-line bg-cream p-6 sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Tag>REQUISITOS INDISPENSABLES</Tag>
            <span className="font-mono text-[10px] tracking-[0.18em] text-mute">
              CUMPLIR TODOS PARA APLICAR
            </span>
          </div>
          <h3 className="mt-4 font-display text-xl font-semibold sm:text-2xl">
            Antes de aplicar, confirma que cumples cada punto
          </h3>
          <ul className="mt-5 grid gap-3 sm:grid-cols-2">
            {[
              "Residencia en Venezuela.",
              "Smartphone compatible con cámara ultra gran angular: iPhone 12 o superior, Samsung Galaxy S22 o superior, o Google Pixel 6 o superior.",
              "Conexión a internet de fibra óptica estable, con buena velocidad de subida.",
              "Disponibilidad de 6 horas diarias de lunes a viernes (mínimo 101 horas al mes).",
              "Ser responsable, detallista, capaz de seguir instrucciones precisas y con buen manejo de tecnología.",
              "Resistencia física y constancia: Portar el soporte de cabeza (headmount) durante varias horas requiere adaptación física. Este es un trabajo continuo y mecánico, no un hobby ocasional.",
            ].map((r) => (
              <li
                key={r}
                className="flex items-start gap-2.5 text-[13px] leading-snug text-ink"
              >
                <Check /> <span>{r}</span>
              </li>
            ))}
          </ul>
        </div>
      </Reveal>

      {/* Compensación */}
      <Reveal delay={100} className="mt-6">
        <div className="relative overflow-hidden rounded-lg bg-ink p-6 text-cream sm:p-8">
          <CornerTicks className="text-cream/40" />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Tag className="text-signal">COMPENSACIÓN POR VOLUMEN APROBADO</Tag>
            <span className="font-mono text-[10px] tracking-[0.18em] text-cream/50">
              PAGO MENSUAL
            </span>
          </div>
          <div className="mt-5 divide-y divide-cream/10 border-y border-cream/10">
            {TIERS.map((t) => (
              <div key={t.n} className="flex items-center justify-between gap-3 py-4">
                <div className="flex items-center gap-3.5">
                  <span
                    className={
                      "font-mono text-[10px] tracking-[0.16em] " +
                      (t.top ? "text-signal" : "text-cream/40")
                    }
                  >
                    {t.n}
                  </span>
                  <div>
                    <p className="text-sm font-medium">{t.label}</p>
                    <p className="font-mono text-[10px] tabular-nums text-cream/50">{t.meta}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="font-display text-2xl font-bold tabular-nums tracking-tight">
                    {t.total}
                  </p>
                  {t.top && (
                    <span className="mt-1 inline-block rounded-sm bg-signal px-1.5 py-0.5 font-mono text-[8px] tracking-[0.16em] text-cream">
                      BONO BYP INCLUIDO
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-4 font-mono text-[10px] leading-relaxed tracking-[0.08em] text-cream/45">
             + BONOS POR REFERIDOS, PERMANENCIA Y KPIs DE CALIDAD · SOLO SE COMPENSAN MINUTOS APROBADOS
            POR LA IA (CALIDAD ESTRICTA)
          </p>
        </div>
      </Reveal>

      {/* Beneficios */}
      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        {CARDS.map((c, i) => (
          <Reveal key={c.title} delay={i * 70} className="h-full">
            <div className="group h-full rounded-lg border border-line bg-cream p-5 transition-all duration-300 hover:-translate-y-1 hover:border-ink/40 hover:shadow-[0_18px_40px_-20px_rgba(23,19,11,0.45)]">
              <span className="text-signal">{c.icon}</span>
              <h4 className="mt-3 font-display text-[15px] font-semibold">{c.title}</h4>
              <p className="mt-1.5 text-[13px] leading-relaxed text-mute">{c.text}</p>
            </div>
          </Reveal>
        ))}
      </div>

      {/* Pasos */}
      <Reveal delay={60} className="mt-12">
        <Tag>02 · CÓMO FUNCIONA</Tag>
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map((s, i) => (
            <div
              key={s.t}
              className="relative rounded-md border border-line bg-cream/70 p-4 transition-colors duration-300 hover:border-ink/40"
            >
              <span className="font-mono text-[10px] tracking-[0.2em] text-signal">
                0{i + 1}
              </span>
              <p className="mt-2 font-display text-sm font-semibold">{s.t}</p>
              <p className="mt-1 text-[12px] leading-relaxed text-mute">{s.d}</p>
            </div>
          ))}
        </div>
      </Reveal>

      {/* CTA */}
      <Reveal delay={80} className="mt-12">
        <div className="flex flex-col items-start justify-between gap-4 rounded-lg bg-ink p-6 text-cream sm:flex-row sm:items-center">
          <p className="max-w-md font-display text-lg font-semibold leading-snug">
            ¿Tienes el teléfono y el interés?
            <span className="text-signal"> Pongámonos en marcha.</span>
          </p>
          <a
            href="#formulario"
            className="group inline-flex items-center gap-2 rounded-md bg-signal px-5 py-3.5 font-display text-sm font-semibold text-cream transition-all duration-300 hover:bg-signaldeep active:scale-[0.98]"
          >
            Completar mi ficha <ArrowRight />
          </a>
        </div>
      </Reveal>
    </section>
  );
}
