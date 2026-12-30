"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { Background, Logo } from "./brand";
import { CONDICIONES_DE_PAGO, LegalDocuments } from "./legal-documents";
import { RobotLearningDemo } from "./robot-learning-demo";
import { SupportChat, type ChatTopic } from "./support-chat";
import { HORAS_PARA_CONSERVAR_HEADMOUNT } from "@/lib/comodato-contract";
import { HERO_VIDEO } from "@/lib/media";
import { trackCustomPixel, trackPixel } from "@/lib/meta-pixel";
import { INCOME_PANEL_EXAMPLES, SOCIAL_PROOF } from "@/lib/inicia-content";
import { CAMINOS, CAMINO_META, type Camino } from "@/lib/rules";
import {
  TEXTO_BOVEDA,
  TEXTO_NIVEL2,
  calcularEstimado,
  ejemplosLanding,
  fichasCamino,
  filasTarifas,
  usd,
} from "@/lib/landing-pricing";

const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const CTA_CLASS =
  "inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-500 px-8 py-4 text-lg font-bold text-white shadow-lg shadow-sky-500/25 transition hover:from-sky-600 hover:to-blue-600 active:scale-[0.99]";

function SectionTitle({ eyebrow, children }: { eyebrow?: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl text-center">
      {eyebrow ? (
        <p className="text-xs font-bold uppercase tracking-[0.2em] text-sky-600">{eyebrow}</p>
      ) : null}
      <h2 className="mt-3 text-3xl font-bold leading-tight tracking-tight text-slate-900 md:text-4xl">
        {children}
      </h2>
    </div>
  );
}

export function Landing({ onStart }: { onStart: () => void }) {
  const tarifasRef = useRef<HTMLElement | null>(null);
  const [chatTopic, setChatTopic] = useState<ChatTopic | null>(null);
  const [weeklyHours, setWeeklyHours] = useState(20);
  const [camino, setCamino] = useState<Camino>("STRIKER");
  const [nivel2, setNivel2] = useState(false);

  useEffect(() => {
    trackPixel("ViewContent", { content_name: "Inicia · Landing", content_type: "landing" });
  }, []);

  useEffect(() => {
    const el = tarifasRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          trackCustomPixel("ScrollDepth", { section: "tarifas" });
          observer.disconnect();
        }
      },
      { threshold: 0.4 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const estimado = calcularEstimado({ camino, horasSemana: weeklyHours, nivel2 });

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#F5F9FE] pb-28 text-slate-800 md:pb-0">
      <Background />
      <div className="relative z-10 mx-auto max-w-6xl px-4">
        {/* Encabezado */}
        <header className="flex items-center justify-between py-3 md:py-5">
          <div className="flex items-center gap-3">
            <Logo className="h-10" />
            <span>
              <span className="block text-sm font-bold leading-none text-slate-900">Entrena la IA</span>
              <span className="block text-[11px] font-medium text-slate-500">Captura visual · IA</span>
            </span>
          </div>
          <button
            type="button"
            onClick={onStart}
            className="hidden rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-white transition hover:bg-sky-600 md:block"
          >
            Iniciar postulación
          </button>
        </header>

        {/* 0 · Hero */}
        <section className="grid items-center gap-4 pt-2 md:grid-cols-2 md:gap-10 md:pt-14">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-200 bg-sky-50 px-4 py-1.5 text-xs font-semibold text-sky-700">
              🎥 Trabajo remoto · Entrenamiento para IA
            </div>
            <h1 className="mt-3 text-[clamp(1.7rem,7.5vw,2.4rem)] font-bold leading-[1.08] tracking-tight text-slate-900 md:mt-5 md:text-5xl">
              Gana en dólares grabando lo que ya haces en tu casa
            </h1>
            <p className="mt-2 text-base font-semibold text-sky-600 md:mt-4 md:text-xl">
              Te pagamos por grabar tus quehaceres. Sí, en serio.
            </p>
            <p className="mt-4 hidden text-base leading-relaxed text-slate-600 md:block">
              Las empresas de IA nos compran videos en primera persona para enseñarles a los robots a
              hacer tareas del hogar. Tú grabas, nosotros te pagamos por hora aprobada.
            </p>
            <div className="mt-8 hidden md:block">
              <button type="button" onClick={onStart} className={CTA_CLASS}>
                Iniciar postulación
              </button>
              <p className="mt-3 text-center text-xs font-medium text-slate-500">
                Tres caminos de pago · Opciones de comodato · Tarifas en USD
              </p>
            </div>
          </div>

          <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-slate-100 shadow-xl shadow-sky-200/40">
            <video
              src={HERO_VIDEO}
              poster={`${basePath}/images/hero-hands.jpg`}
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
              aria-label="Persona grabando tareas del hogar en primera persona con headmount"
              className="block h-[clamp(12rem,45svh,22rem)] w-full object-cover md:h-[460px]"
            />
          </div>
        </section>

        {/* 1 · Prueba social */}
        <section className="mt-12 grid grid-cols-2 gap-3 md:grid-cols-4">
          {SOCIAL_PROOF.map((s) => (
            <div
              key={s.label}
              className="rounded-2xl border border-slate-200 bg-white p-4 text-center shadow-sm"
            >
              <p className="text-2xl font-bold text-slate-900">
                <span className="mr-1">{s.icon}</span>
                {s.value}
              </p>
              <p className="mt-1 text-xs font-medium text-slate-500">{s.label}</p>
            </div>
          ))}
        </section>

        {/* 2 · ¿Qué es esto? */}
        <section className="mt-24">
          <SectionTitle eyebrow="¿Qué es esto?">
            Los robots aprenden viendo el mundo desde tus ojos
          </SectionTitle>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {[
              { emoji: "🤖", text: "Los robots humanoides necesitan ver las tareas desde los ojos de una persona" },
              { emoji: "🎥", text: "Tú grabas en primera persona con tu celular + headmount" },
              { emoji: "💵", text: "Nosotros validamos las horas y te pagamos" },
            ].map((p) => (
              <div key={p.text} className="rounded-3xl border border-slate-200 bg-white p-7 shadow-sm">
                <span className="text-3xl">{p.emoji}</span>
                <p className="mt-4 text-base font-semibold leading-relaxed text-slate-800">{p.text}</p>
              </div>
            ))}
          </div>
          <div className="mt-6 rounded-2xl border border-sky-200 bg-sky-50 p-5 text-center text-sm font-semibold text-sky-800">
            Estas mismas grabaciones las compran empresas como las que entrenan a los robots que viste en
            las noticias.
          </div>
          <div className="mt-6">
            <RobotLearningDemo />
          </div>
        </section>

        {/* 3 · Cómo funciona */}
        <section id="como-funciona" className="mt-24">
          <SectionTitle eyebrow="Cómo funciona">De postularte a ganar en 4 pasos</SectionTitle>
          <div className="mt-10 grid gap-4 md:grid-cols-4">
            {[
              {
                n: "1",
                title: "Postula",
                text: "Completa el cuestionario con tus datos y confirma qué equipo tienes para grabar.",
              },
              {
                n: "2",
                title: "Prepara tu equipo",
                text: "Usa tu propio soporte para el celular, compra uno o solicítalo en préstamo (comodato).",
              },
              {
                n: "3",
                title: "Elige tu camino",
                text: "VANGUARDIA cobra cada quincena, OVERCLOCK produce en equipo con pago mensual y STRIKER paga misiones bonus con extracción semanal.",
                highlight: true,
                note: "Empiezas en $2.00 por hora aprobada en los primeros tramos de los tres caminos.",
              },
              {
                n: "4",
                title: "Graba y escala",
                text: "Tus tarifas suben con tus horas aprobadas: hasta $3.75 por hora en tareas bonus de STRIKER.",
              },
            ].map((s) => (
              <div
                key={s.n}
                className={`relative rounded-3xl border p-6 shadow-sm ${
                  s.highlight ? "border-sky-300 bg-sky-50" : "border-slate-200 bg-white"
                }`}
              >
                <span className="absolute right-5 top-4 text-4xl font-bold text-slate-100">{s.n}</span>
                <h3 className="text-lg font-bold text-slate-900">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{s.text}</p>
                {s.note ? (
                  <p className="mt-3 rounded-xl bg-white p-3 text-xs font-semibold leading-relaxed text-sky-700">
                    ⭐ {s.note}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </section>

        {/* 4 · Tu carrera de ganancias */}
        <section ref={tarifasRef} id="tarifas" className="mt-24">
          <SectionTitle eyebrow="Tus ganancias">¿Cuánto ganas? Hazla cuenta aquí</SectionTitle>

          {/* a) Calculadora */}
          <div className="mx-auto mt-10 max-w-3xl rounded-3xl border border-sky-200 bg-white p-6 shadow-lg shadow-sky-100 md:p-8">
            <label htmlFor="horas-semana" className="text-sm font-bold text-slate-700">
              🎚 ¿Cuántas horas grabarías por semana?
            </label>
            <div className="mt-3 flex items-center gap-4">
              <input
                id="horas-semana"
                type="range"
                min={5}
                max={40}
                step={1}
                value={weeklyHours}
                onChange={(e) => setWeeklyHours(Number(e.target.value))}
                className="h-3 w-full accent-sky-500"
                aria-label="Horas por semana"
              />
              <span className="w-20 shrink-0 rounded-xl bg-sky-100 px-3 py-2 text-center text-lg font-bold text-sky-700 tabular-nums">
                {weeklyHours} h
              </span>
            </div>

            <div className="mt-6">
              <p className="text-sm font-bold text-slate-700">Camino</p>
              <div className="mt-2 grid gap-2 sm:grid-cols-3" role="group" aria-label="Camino">
                {CAMINOS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-pressed={camino === c}
                    onClick={() => setCamino(c)}
                    className={`min-h-12 rounded-xl border px-4 py-3 text-sm font-bold transition ${
                      camino === c
                        ? "border-sky-400 bg-sky-500 text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                    }`}
                  >
                    {CAMINO_META[c].nombre}
                    <span className="mt-0.5 block text-xs font-medium opacity-80">{CAMINO_META[c].tagline}</span>
                  </button>
                ))}
              </div>
            </div>

            {camino === "OVERCLOCK" ? (
              <div className="mt-4 flex items-center gap-3 text-sm text-slate-600">
                <span className="font-bold text-slate-700">Nivel:</span>
                {[false, true].map((n2) => (
                  <button
                    key={String(n2)}
                    type="button"
                    aria-pressed={nivel2 === n2}
                    onClick={() => setNivel2(n2)}
                    className={`min-h-10 rounded-lg border px-3 py-1.5 font-semibold transition ${
                      nivel2 === n2 ? "border-sky-400 bg-sky-50 text-sky-800" : "border-slate-200 bg-white"
                    }`}
                  >
                    {n2 ? "Nivel 2 (cerraste 101 h antes)" : "Nivel 1 (mes 1)"}
                  </button>
                ))}
              </div>
            ) : null}

            <div className="mt-6 rounded-2xl bg-gradient-to-br from-sky-50 to-blue-50 p-6 text-center">
              <p className="text-sm text-slate-600">
                Grabando <strong>{weeklyHours} h/semana</strong> · <strong>{estimado.horasMes} h/mes</strong> en{" "}
                <strong>{CAMINO_META[camino].nombre}</strong>
              </p>
              <p className="mt-2 text-5xl font-bold tracking-tight text-slate-900 tabular-nums md:text-6xl">
                ~{usd(estimado.principal)}
                <span className="ml-2 text-lg font-bold text-sky-600">/mes</span>
              </p>
              {camino === "STRIKER" ? (
                <p className="mt-2 text-sm font-semibold text-sky-700">
                  Si todas tus horas son tareas bonus: ~{usd(estimado.max)}/mes
                </p>
              ) : null}
              <p className="mt-1 text-xs text-slate-500">
                {estimado.etiqueta} · Estimado con horas aprobadas · Tarifas en USD
              </p>
            </div>
          </div>

          {/* b) Tabla de tarifas */}
          <div className="mx-auto mt-10 max-w-4xl overflow-x-auto rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
            <h3 className="text-lg font-bold text-slate-900">Tu tarifa por camino, según tus horas aprobadas</h3>
            <p className="mt-1 text-sm text-slate-500">
              En VANGUARDIA y OVERCLOCK la tarifa del tramo aplica a todas tus horas. En STRIKER el tramo se decide
              por el total mensual aprobado.
            </p>
            <table className="mt-5 w-full min-w-[560px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-400">
                  <th className="pb-3">Camino</th>
                  <th className="pb-3">Tramo</th>
                  <th className="pb-3 text-right">Por hora aprobada</th>
                  <th className="pb-3 text-right">Bonus</th>
                </tr>
              </thead>
              <tbody className="text-slate-700">
                {filasTarifas().map((f, i) => (
                  <tr key={`${f.camino}-${i}`} className="border-b border-slate-100 last:border-0">
                    <td className="py-3 font-semibold">{CAMINO_META[f.camino].nombre}</td>
                    <td className="py-3">{f.tramo}</td>
                    <td className="py-3 text-right font-bold tabular-nums text-sky-600">{f.normal}</td>
                    <td className="py-3 text-right font-bold tabular-nums">
                      {f.bonus === "—" ? <span className="text-slate-300">—</span> : <span className="text-emerald-700">{f.bonus}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-xs text-slate-400">
              Valores en USD por hora aprobada. Bonus = solo tareas de la lista bonus de STRIKER. “—” = sin tarifa
              bonus.
            </p>
          </div>

          {/* c) Notas destacadas */}
          <div className="mx-auto mt-6 max-w-4xl space-y-3">
            <div className="rounded-3xl border border-amber-300 bg-amber-50 p-6 md:p-8">
              <p className="text-base font-semibold leading-relaxed text-amber-900">⭐ {TEXTO_NIVEL2}</p>
            </div>
            <div className="rounded-3xl border border-emerald-200 bg-emerald-50 p-6 md:p-8">
              <p className="text-base font-semibold leading-relaxed text-emerald-900">⭐ {TEXTO_BOVEDA}</p>
            </div>
          </div>

          {/* d) Ejemplos */}
          <div className="mx-auto mt-6 grid max-w-4xl gap-4 md:grid-cols-3">
            {ejemplosLanding().map((ex) => (
              <div key={ex.camino} className="rounded-2xl border border-slate-200 bg-white p-5 text-center shadow-sm">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                  {ex.horas} h/mes · {CAMINO_META[ex.camino].nombre}
                </p>
                <p className="mt-1 text-xs text-slate-500">{ex.etiqueta}</p>
                <p className="mt-2 text-3xl font-bold text-sky-600">{usd(ex.total)}/mes</p>
              </div>
            ))}
          </div>

          {/* e) Cómo cobras por camino */}
          <div className="mx-auto mt-6 max-w-4xl rounded-3xl border border-slate-200 bg-white p-6 shadow-sm md:p-8">
            <h3 className="text-lg font-bold text-slate-900">¿Cómo cobras en cada camino?</h3>
            <ul className="mt-3 space-y-3 text-sm leading-relaxed text-slate-600">
              {fichasCamino().map((f) => (
                <li key={f.camino}>
                  <strong className="text-slate-900">{CAMINO_META[f.camino].nombre}:</strong> {f.ciclo}. {f.cuentas}.
                </li>
              ))}
            </ul>
          </div>

          <p className="mx-auto mt-6 max-w-4xl text-center text-xs text-slate-400">
            ⚠️ Aviso: cálculo estimado con horas aprobadas por la IA. Tu ingreso final depende de los minutos
            efectivamente aprobados. Tarifas en USD.
          </p>
        </section>

        {/* 5 · Headmount */}
        <section className="mt-24">
          <SectionTitle eyebrow="El headmount">Dos caminos, cero inversión obligatoria</SectionTitle>
          <div className="mt-10 grid gap-5 md:grid-cols-2">
            <div className="rounded-3xl border border-emerald-200 bg-white p-7 shadow-sm">
              <span className="text-3xl">🎁</span>
              <h3 className="mt-3 text-xl font-bold text-slate-900">Vía Academia</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Headmount en préstamo sin costo. Pasa a ser tuyo al completar {HORAS_PARA_CONSERVAR_HEADMOUNT} horas aprobadas. Si dejas el programa antes, devuélvelo.
              </p>
            </div>
            <div className="rounded-3xl border border-sky-200 bg-white p-7 shadow-sm">
              <span className="text-3xl">🛒</span>
              <h3 className="mt-3 text-xl font-bold text-slate-900">Vía compra directa</h3>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                Headmount tuyo por $20. Al completar 51 horas aprobadas, te reintegramos los $20 en USDT.
                Efectivamente gratis.
              </p>
            </div>
          </div>
          <p className="mx-auto mt-6 max-w-3xl text-center text-base font-semibold text-slate-800">
            Otras plataformas te piden comprar tu equipo antes de ganar tu primer dólar. Nosotros no.
          </p>
        </section>

        {/* 6 · Requisitos */}
        <section className="mt-24 grid gap-6 md:grid-cols-2">
          <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
            <h2 className="text-2xl font-bold text-slate-900">✅ Requisitos</h2>
            <ul className="mt-5 space-y-3 text-sm text-slate-700">
              {[
                "📱 Celular con cámara gran angular que grabe 1080p a 30 fps (iPhone 12 o superior / Pixel 6+ / Galaxy S21+)",
                "🏠 Cocina y espacios de hogar reales",
                "🌐 Conexión estable para subir videos",
                "🔞 18+ años",
              ].map((r) => (
                <li key={r} className="flex items-start gap-2 rounded-xl bg-slate-50 p-3">
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="flex flex-col justify-center rounded-3xl border border-emerald-200 bg-emerald-50 p-8 text-center">
            <p className="text-base font-semibold leading-relaxed text-emerald-900">
              ¿No sabes si tu celular califica? Consulta los requisitos y escribe el modelo en el chat.
            </p>
            <button
              type="button"
              onClick={() => setChatTopic("celular")}
              className="mt-5 inline-flex items-center justify-center gap-2 rounded-2xl bg-emerald-700 px-6 py-3 font-bold text-white transition hover:bg-emerald-800"
            >
              💬 Consultar mi celular
            </button>
          </div>
        </section>

        {/* 7 · Reglas de oro */}
        <section className="mt-24">
          <SectionTitle eyebrow="Reglas de oro">Así se aprueban tus horas</SectionTitle>
          <div className="mx-auto mt-10 grid max-w-4xl gap-3 md:grid-cols-2">
            {[
              "Horizontal, no vertical",
              "Zoom 0.5x, manos siempre visibles",
              "Un tarea = un clip, sin cortes ni filtros",
              "Sin caras, documentos ni pantallas en cuadro",
              "Sin pausas de más de 3 segundos",
            ].map((r) => (
              <div key={r} className="flex items-center gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm font-semibold text-slate-800 shadow-sm">
                <span className="text-lg">📐</span>
                {r}
              </div>
            ))}
          </div>
          <p className="mx-auto mt-6 max-w-3xl text-center text-sm text-slate-500">
            Son las mismas reglas que aplican en la industria, con rechazo sin apelación. Tu diferencia: la
            Academia te entrena en ellas antes de que te juegues el sueldo.
          </p>
        </section>

        {/* 8 · Ejemplos de ingresos */}
        <section id="ingresos" className="mt-24 scroll-mt-6">
          <SectionTitle eyebrow="Capturas del panel">Así se estiman los ingresos en la práctica</SectionTitle>
          <p className="mx-auto mt-4 max-w-xl text-center text-sm leading-relaxed text-slate-600">
            El panel muestra tus horas aprobadas y desglosa la estimación de ingresos del mes.
          </p>
          <div className="mx-auto mt-8 grid max-w-4xl gap-4 md:grid-cols-[3fr_2fr]">
            <figure className="rounded-3xl border border-sky-200 bg-white p-5 shadow-sm sm:p-6">
              <figcaption>
                <h3 className="text-lg font-bold text-slate-900">Desglose de un mes</h3>
                <p className="mt-1 text-sm text-slate-600">
                  En este ejemplo, 162,6 horas aprobadas y un ajuste dan un total estimado de <strong>US$574,24</strong>.
                </p>
              </figcaption>
              <img
                src={`${basePath}/images/ingresos/desglose-ingreso.webp`}
                alt="Desglose del panel con las horas del mes, el ajuste y el total estimado"
                width={385}
                height={320}
                loading="lazy"
                decoding="async"
                className="mx-auto mt-4 h-auto w-full max-w-[385px] rounded-xl border border-slate-100"
              />
            </figure>
            <figure className="flex flex-col rounded-3xl border border-slate-200 bg-slate-50 p-5 shadow-sm sm:p-6">
              <figcaption>
                <h3 className="text-lg font-bold text-slate-900">Ingresos estimados de distintos agentes</h3>
                <p className="mt-1 text-sm text-slate-600">Cinco montos del ranking del panel, sin nombres ni perfiles.</p>
              </figcaption>
              <div className="mt-4 flex flex-1 items-center justify-center rounded-xl border border-slate-100 bg-white p-4">
                <img
                  src={`${basePath}/images/ingresos/ranking-ingresos.webp`}
                  alt="Cinco estimaciones del ranking: 355,60; 278,10; 267,32; 262,20 y 163,04 dólares"
                  width={65}
                  height={125}
                  loading="lazy"
                  decoding="async"
                  className="h-auto w-[88px]"
                />
              </div>
            </figure>
          </div>
          <div className="mx-auto mt-4 grid max-w-4xl gap-4 md:grid-cols-3">
            {INCOME_PANEL_EXAMPLES.map((example) => (
              <figure key={example.image} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
                <figcaption className="text-sm font-bold text-slate-900">{example.title}</figcaption>
                <img
                  src={`${basePath}/images/ingresos/${example.image}.webp`}
                  alt={example.alt}
                  width={example.width}
                  height={example.height}
                  loading="lazy"
                  decoding="async"
                  className="mt-3 h-auto w-full rounded-lg"
                />
              </figure>
            ))}
          </div>
          <p className="mx-auto mt-5 max-w-2xl text-center text-xs leading-relaxed text-slate-600">
            Capturas históricas del panel, editadas para proteger la identidad de los agentes. Son estimaciones,
            no comprobantes de pago ni ingresos garantizados. Consulta las <a href="#tarifas" className="font-semibold text-sky-700 underline underline-offset-2">tarifas vigentes</a>.
          </p>
        </section>

        {/* 9 · FAQ */}
        <section className="mt-24">
          <SectionTitle>Preguntas frecuentes</SectionTitle>
          <div className="mx-auto mt-8 max-w-3xl space-y-3">
            {[
              {
                q: "¿Esto es una estafa?",
                a: <>En el panel puedes consultar tus horas aprobadas y el cálculo de tus ingresos. Mira los <a href="#ingresos" className="font-semibold text-sky-700 underline underline-offset-2">ejemplos del panel</a> para conocer el desglose.</>,
              },
              {
                q: "¿Cuándo y cómo me pagan?",
                a: <>{CONDICIONES_DE_PAGO} Consulta los <a href="#terminos" className="font-semibold text-sky-700 underline underline-offset-2">términos y condiciones</a>.</>,
              },
              {
                q: "¿Qué pasa si un video me lo rechazan?",
                a: "Los minutos rechazados no se incluyen en el cálculo del pago. Si tienes dudas sobre una revisión, contacta a ByP.",
              },
              {
                q: "¿Qué grabo exactamente?",
                a: "Tareas del hogar: cocinar, lavar, doblar ropa, ordenar. La app publica cada día la lista de actividades permitidas.",
              },
              {
                q: "¿Aparece mi cara? ¿Y mi privacidad?",
                a: <>No grabes rostros, documentos ni datos privados. Consulta el <a href="#uso-video" className="font-semibold text-sky-700 underline underline-offset-2">aviso de uso de video y datos</a> para saber cómo se revisan y usan las capturas.</>,
              },
              {
                q: "¿Necesito experiencia?",
                a: "No. Para eso existe la Academia.",
              },
              {
                q: "¿Por cuánto tiempo es el comodato del headmount?",
                a: `El comodato dura hasta que completes ${HORAS_PARA_CONSERVAR_HEADMOUNT} horas aprobadas de grabación. Al alcanzarlas, el headmount pasa a ser tuyo. Si dejas el programa antes, debes devolverlo según el contrato.`,
              },
            ].map((f) => (
              <details key={f.q} className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <summary className="cursor-pointer list-none font-bold text-slate-900 marker:hidden">
                  <span className="mr-2 inline-block text-sky-500 transition group-open:rotate-90">▸</span>
                  {f.q}
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-slate-500">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* 10 · CTA final */}
        <section id="postular" className="mt-24">
          <div className="mx-auto max-w-3xl rounded-3xl border border-sky-200 bg-gradient-to-b from-sky-50 to-blue-50 p-8 text-center md:p-12">
            <h2 className="text-3xl font-bold tracking-tight text-slate-900">¿Quieres grabar con nosotros?</h2>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-slate-600">
              Completa el cuestionario para enviarnos tu postulación. No necesitas tener un soporte para el celular para empezar.
            </p>
            <div className="mx-auto mt-6 hidden max-w-xs md:block">
              <button type="button" onClick={onStart} className={CTA_CLASS}>
                Iniciar postulación
              </button>
            </div>
            <button
              type="button"
              onClick={() => setChatTopic("general")}
              className="mt-4 inline-block text-sm font-semibold text-emerald-800 underline underline-offset-4"
            >
              ¿Tienes dudas? Abre el chat
            </button>
          </div>
        </section>

        {/* 11 · Footer */}
        <footer className="mt-24 border-t border-slate-200 pb-10 pt-8 text-xs text-slate-500">
          <div className="grid gap-6 md:grid-cols-3">
            <div>
              <p className="font-bold text-slate-700">Datos de la empresa</p>
              <p className="mt-2">ByP Solutions BPO</p>
              <p>Maracay, Venezuela</p>
              <p>
                <a href="https://bypsolutionsbpo.com" target="_blank" rel="noopener noreferrer" className="hover:text-slate-700">
                  bypsolutionsbpo.com
                </a>
              </p>
            </div>
            <div id="enlaces-legales" tabIndex={-1} className="scroll-mt-8">
              <p className="font-bold text-slate-700">Legal</p>
              <ul className="mt-2 space-y-1">
                <li><a href="#terminos" className="hover:text-slate-700">Términos y condiciones</a></li>
                <li><a href="#privacidad" className="hover:text-slate-700">Política de privacidad</a></li>
                <li><a href="#uso-video" className="hover:text-slate-700">Aviso de uso de video y datos</a></li>
              </ul>
            </div>
            <div>
              <p className="font-bold text-slate-700">Contacto</p>
              <p className="mt-2">
                <button type="button" onClick={() => setChatTopic("general")} className="font-semibold text-sky-800 underline underline-offset-2">
                  Abrir chat de ayuda
                </button>
              </p>
            </div>
          </div>
          <LegalDocuments onContact={() => setChatTopic("general")} />
          <p className="mt-6 text-center">© {new Date().getFullYear()} ByP Solutions BPO</p>
        </footer>
      </div>

      {/* CTA fija en móvil */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 p-3 backdrop-blur md:hidden">
        <button type="button" onClick={onStart} className={CTA_CLASS.replace("py-4 text-lg", "py-3.5 text-base")}>
          Iniciar postulación
        </button>
      </div>

      <button
        type="button"
        onClick={() => setChatTopic("general")}
        aria-label="Abrir asistente de Inicia"
        aria-haspopup="dialog"
        className="fixed bottom-24 right-4 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-700 text-xl text-white shadow-lg transition hover:bg-emerald-800 md:bottom-6"
      >
        💬
      </button>
      <SupportChat topic={chatTopic} onClose={() => setChatTopic(null)} />
    </div>
  );
}
