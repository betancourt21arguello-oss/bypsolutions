"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import NoAplica from "@/components/quiz/no-aplica";
import ScheduleView from "@/components/quiz/schedule-view";
import {
  ActivitiesStep,
  DailyCommitmentStep,
  DeliveryStep,
  HeadmountStep,
  HoursStep,
  LeadFormStep,
  PhoneStep,
  PovStep,
  PrimaryButton,
  RulesStep,
  SalaryStep,
  TOTAL_STEPS,
  YesNoStep,
  type LeadContact,
} from "@/components/quiz/steps";
import type { CategoryKey } from "@/lib/activities";
import { DAY_LABELS, generatePlan, WEEK_ORDER, type WeekPlan } from "@/lib/schedule";
import {
  insertAitrainerLeadClient,
  type AitrainerClientRow,
} from "@/lib/supabase-client";

type Screen = "landing" | "quiz" | "noaplica" | "success";

interface Answers {
  phone: string;
  /** Confirmaciones explícitas → columnas confirmo_* en Supabase */
  venezuela: boolean | null;
  fiber: boolean | null;
  headmount: boolean | null;
  dailyLoad: boolean | null; // acepta 3–5 h diarias
  quality: boolean | null; // solo minutos aprobados
  noFaces: boolean | null; // cero rostros
  hoursCommitment: boolean | null; // compromiso con horas calculadas
  delivery: string;
  dailyHours: number;
  days: number[];
  activities: number[];
}

/** Duración estándar de cada clip: el punto dulce del proyecto (una tarea = un clip). */
const CLIP_MINUTES = 25;

/** Video real de un agente grabando en POV (reemplaza la foto del hero). */
const HERO_VIDEO =
  "https://pub-71544807e7b74f1e9b0511c42bf56e31.r2.dev/entrena-la-ia-hoy/WhatsApp%20Video%202026-08-21%20at%207.53.48%20AM.mp4";

const DEFAULTS: Answers = {
  phone: "",
  venezuela: null,
  fiber: null,
  headmount: null,
  dailyLoad: null,
  quality: null,
  noFaces: null,
  hoursCommitment: null,
  delivery: "",
  dailyHours: 4,
  days: [1, 2, 3, 4, 5, 6],
  activities: [],
};

const STORAGE_KEY = "minute-data-quiz-v2";

// Static export under /aitrainer/quiz → prefix raw links/assets with the basePath.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

function Logo({ className = "h-10" }: { className?: string }) {
  return (
    <img
      src="https://bypsolutionsbpo.com/img/logo.png"
      alt="ByP Solutions"
      className={`${className} w-auto object-contain`}
    />
  );
}

export default function QuizApp() {
  const [screen, setScreen] = useState<Screen>("landing");
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<Answers>(DEFAULTS);
  const [rethink, setRethink] = useState(false);
  const [leadName, setLeadName] = useState("");

  // Restaurar progreso guardado
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (saved?.screen === "quiz" && saved.step > 0) {
        setScreen("quiz");
        setStep(saved.step);
        setAnswers({ ...DEFAULTS, ...(saved.answers ?? {}) });
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    if (screen === "quiz") {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ screen, step, answers }));
      } catch {
        /* ignore */
      }
    }
  }, [screen, step, answers]);

  const plan: WeekPlan | null = useMemo(() => {
    if (!answers.phone) return null;
    return generatePlan({
      activityIds: answers.activities,
      avgDuration: CLIP_MINUTES,
      dailyHours: answers.dailyHours || 3,
      days: answers.days.length ? answers.days : [1, 2, 3, 4, 5, 6],
    });
  }, [answers]);

  const update = (patch: Partial<Answers>) => setAnswers((a) => ({ ...a, ...patch }));

  const goNext = () => {
    setRethink(false);
    setStep((s) => s + 1);
  };
  const goNoAplica = () => {
    setScreen("noaplica");
  };
  const restart = () => {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    setAnswers(DEFAULTS);
    setStep(0);
    setRethink(false);
    setScreen("landing");
  };
  const startQuiz = () => {
    setAnswers(DEFAULTS);
    setStep(0);
    setScreen("quiz");
  };

  const handleSubmit = async ({ name, whatsapp, email, idNumber }: LeadContact) => {
    if (!plan) throw new Error("Plan no disponible");

    const days = answers.days.length ? answers.days : [1, 2, 3, 4, 5, 6];
    const diasTexto = WEEK_ORDER.filter((d) => days.includes(d))
      .map((d) => DAY_LABELS[d].label)
      .join(", ");

    const respuestasQuiz = {
      telefono: answers.phone || null,
      reside_venezuela: answers.venezuela ?? true,
      fibra_optica: answers.fiber ?? true,
      disponible_con_headmount: answers.headmount ?? true,
      entrega_headmount: answers.delivery || null,
      acepta_3_a_5h_diarias: answers.dailyLoad ?? true,
      horas_dia: answers.dailyHours,
      dias: days,
      dias_texto: diasTexto,
      actividad_ids: answers.activities,
      horas_mes: plan.monthlyHours,
      tarifa_hora: plan.rate,
      salario_estimado: plan.salary,
      confirma_compromiso_horas: answers.hoursCommitment ?? true,
      acepta_solo_minutos_aprobados: answers.quality ?? true,
      acepta_cero_rostros: answers.noFaces ?? true,
      fit_score: plan.score,
      fecha_envio: new Date().toISOString(),
    };

    const row: AitrainerClientRow = {
      nombre: name,
      whatsapp,
      email,
      id_number: idNumber.toString().toUpperCase().trim(),
      dispositivo: answers.phone || null,
      // Confirmaciones → confirmo_* (llegar al formulario implica haberlas superado)
      confirmo_venezuela: answers.venezuela ?? true,
      confirmo_fibra: answers.fiber ?? true,
      confirmo_headmount: answers.headmount ?? true,
      confirmo_calidad: answers.quality ?? true,
      confirmo_sin_caras: answers.noFaces ?? true,
      confirmo_compromiso_horas: answers.hoursCommitment ?? true,
      fit_score: plan.score,
      entrega_headmount: answers.delivery || null,
      horas_dia: answers.dailyHours,
      dias_semana: JSON.stringify(days),
      dias_por_semana: days.length,
      horas_mes: plan.monthlyHours,
      tarifa_hora: plan.rate,
      salario_estimado: plan.salary,
      duracion_clip_min: CLIP_MINUTES,
      actividades: answers.activities,
      plan_semanal: plan,
      respuestas_quiz: respuestasQuiz,
      origen: "quiz-aitrainer",
      created_at: new Date().toISOString(),
    };

    // Inserta DIRECTAMENTE a Supabase desde el navegador (export estático:
    // no hay servidor Next.js, por eso /api/leads devolvía 405).
    const res = await insertAitrainerLeadClient(row);
    if (!res.ok) {
      console.error("[quiz] guardar lead en Supabase:", res.skipped ? res.reason : res.error);
      throw new Error("No pudimos guardar tu preselección. Intenta de nuevo.");
    }

    setLeadName(name);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      /* ignore */
    }
    setScreen("success");
  };

  /* ------------------------------- Landing -------------------------------- */
  if (screen === "landing") return <Landing onStart={startQuiz} />;

  /* ------------------------------ No aplica -------------------------------- */
  if (screen === "noaplica")
    return (
      <QuizShell onRestart={restart}>
        <NoAplica onRestart={restart} />
      </QuizShell>
    );

  /* ------------------------------- Success --------------------------------- */
  if (screen === "success" && plan) {
    return (
      <QuizShell onRestart={restart}>
        <ScheduleView plan={plan} name={leadName} />
      </QuizShell>
    );
  }

  /* ------------------------------ Paso actual ------------------------------ */
  const renderStep = () => {
    switch (step) {
      case 0:
        return (
          <>
            <PhoneStep
              value={answers.phone}
              onPick={(v) => {
                update({ phone: v });
                goNext();
              }}
              onNoAplica={goNoAplica}
            />
            <p className="mt-4 text-center text-xs text-slate-400">
              ⓘ Tu respuesta no te descarta: solo verificamos compatibilidad técnica.
            </p>
          </>
        );
      case 1:
        return <PovStep onNext={goNext} />;
      case 2:
        return (
          <YesNoStep
            step={3}
            total={TOTAL_STEPS}
            icon="🇻🇪"
            title="¿Resides en Venezuela?"
            subtitle="El envío y la entrega del headmount se coordinan dentro de Venezuela (Caracas, Maracay y oficinas Zoom en todo el país)."
            yesLabel="Sí, vivo en Venezuela"
            noLabel="No, vivo fuera de Venezuela"
            onYes={() => {
              update({ venezuela: true });
              goNext();
            }}
            onNo={() => {
              update({ venezuela: false });
              goNoAplica();
            }}
          />
        );
      case 3:
        return (
          <YesNoStep
            step={4}
            total={TOTAL_STEPS}
            icon="🌐"
            title="¿Tienes internet de fibra óptica estable?"
            subtitle="Cada video puede pesar cientos de MB: necesitas buena velocidad de subida para que tus horas se registren y se aprueben sin problemas."
            yesLabel="Sí, fibra óptica con buena subida"
            noLabel="No, mi conexión es inestable o lenta"
            onYes={() => {
              update({ fiber: true });
              goNext();
            }}
            onNo={() => {
              update({ fiber: false });
              goNoAplica();
            }}
          />
        );
      case 4:
        return (
          <HeadmountStep
            onYes={() => {
              update({ headmount: true });
              goNext();
            }}
            onNo={() => setRethink(true)}
            showRethink={rethink}
            onReconsider={() => {
              update({ headmount: true });
              goNext();
            }}
            onExit={goNoAplica}
            exitLabel="No, salir del proceso"
            rethinkMessage={
              <>
                El headmount llega <strong>100% gratis</strong> y no hay presión: tú decides tu
                ritmo. La mayoría empieza con 1–2 videos al día y va subiendo. Además, después de
                tus primeras 100 horas de grabación, el headmount es{" "}
                <strong>tuyo para siempre</strong>. ¿Seguro que no podrás participar una vez lo
                recibas?
              </>
            }
          />
        );
      case 5:
        return (
          <DeliveryStep
            value={answers.delivery}
            onPick={(v) => {
              update({ delivery: v });
              goNext();
            }}
          />
        );
      case 6:
        return (
          <DailyCommitmentStep
            onYes={() => {
              update({ dailyLoad: true });
              goNext();
            }}
            onNo={() => setRethink(true)}
            showRethink={rethink}
            onReconsider={() => {
              update({ dailyLoad: true });
              goNext();
            }}
            onExit={goNoAplica}
            exitLabel="No, salir del proceso"
            rethinkMessage={
              <>
                El trabajo es <strong>totalmente flexible</strong>: tú decides tu ritmo diario. El
                mínimo del proyecto son 101 horas aprobadas al mes (≈ 3 h 20 min al día). Puedes
                arrancar con 3 horas e ir escalando. ¿Crees que podrías comprometerte con un ritmo
                flexible de 3–5 horas diarias?
              </>
            }
          />
        );
      case 7:
        return (
          <>
            <HoursStep
              dailyHours={answers.dailyHours}
              days={answers.days}
              onChange={(h, d) => update({ dailyHours: h, days: d })}
            />
            <div className="mt-4">
              <PrimaryButton onClick={goNext}>
                Me gusta mi meta — elegir mis actividades →
              </PrimaryButton>
            </div>
          </>
        );
      case 8:
        return (
          <>
            <ActivitiesStep
              selected={answers.activities}
              onToggle={(id) => {
                const has = answers.activities.includes(id);
                update({
                  activities: has
                    ? answers.activities.filter((x) => x !== id)
                    : [...answers.activities, id],
                });
              }}
              onToggleCategory={(cat: CategoryKey, ids: number[]) => {
                const allIn = ids.every((i) => answers.activities.includes(i));
                const base = answers.activities.filter((i) => !ids.includes(i));
                update({ activities: allIn ? base : [...new Set([...base, ...ids])] });
              }}
            />
            <div className="mt-4">
              <PrimaryButton onClick={goNext} disabled={answers.activities.length < 4}>
                {answers.activities.length < 4
                  ? `Selecciona al menos 4 actividades (${answers.activities.length}/4)`
                  : `¡Listo! Calcular mi salario 💸`}
              </PrimaryButton>
            </div>
          </>
        );
      case 9:
        return plan ? (
          <SalaryStep
            plan={plan}
            onYes={() => {
              update({ hoursCommitment: true });
              goNext();
            }}
            onNo={() => {
              update({ hoursCommitment: false });
              goNoAplica();
            }}
          />
        ) : null;
      case 10:
        return (
          <RulesStep
            step={11}
            total={TOTAL_STEPS}
            title="Regla de pago: solo minutos aprobados"
            subtitle="Entiendo que solo se compensan los minutos aprobados por la IA: los videos con errores de encuadre, luz o edición no se remuneran."
            bullets={[
              {
                emoji: "🤖",
                text: "La IA evalúa cada video: encuadre, luz, estabilidad y tarea seleccionada.",
              },
              {
                emoji: "✅",
                text: "Siguiendo las reglas de oro, más del 90% de tus minutos se aprueban.",
              },
              { emoji: "📈", text: "Tu tablero muestra tus horas aprobadas en tiempo real." },
            ]}
            onYes={() => {
              update({ quality: true });
              goNext();
            }}
            onNo={() => setRethink(true)}
            showRethink={rethink}
            onReconsider={() => {
              update({ quality: true });
              goNext();
            }}
            onExit={goNoAplica}
            exitLabel="No, salir del proceso"
            rethinkMessage={
              <>
                Esta regla protege el proyecto <strong>y a ti</strong>: quienes siguen las pautas
                (manos visibles, buena luz, tarea correcta en la app) tienen tasas de aprobación
                muy altas y cobran más. Nuestro equipo te acompaña en tus primeros videos. ¿Quieres
                continuar?
              </>
            }
          />
        );
      case 11:
        return (
          <RulesStep
            step={12}
            total={TOTAL_STEPS}
            title="Compromiso de privacidad"
            subtitle="Acepto que ningún rostro debe aparecer en los videos (ni el mío, ni reflejos, ni fotos de personas) y que el headmount se porta durante las sesiones de grabación."
            bullets={[
              {
                emoji: "🎭",
                text: "Ningún rostro, ni en reflejos de espejos, ventanas o fotos enmarcadas.",
              },
              { emoji: "🎥", text: "El headmount se usa durante toda la sesión de grabación." },
              { emoji: "🔒", text: "Tus videos se usan exclusivamente para entrenar IA doméstica." },
            ]}
            onYes={() => {
              update({ noFaces: true });
              goNext();
            }}
            onNo={() => setRethink(true)}
            showRethink={rethink}
            onReconsider={() => {
              update({ noFaces: true });
              goNext();
            }}
            onExit={goNoAplica}
            exitLabel="No, salir del proceso"
            rethinkMessage={
              <>
                Es una regla de seguridad para todos los agentes y para ti: el headmount está
                diseñado para que sea natural grabar sin mostrar tu rostro. ¿Aceptas esta condición
                y quieres continuar con el último paso?
              </>
            }
          />
        );
      case 12:
        return plan ? <LeadFormStep plan={plan} onSubmit={handleSubmit} /> : null;
      default:
        return null;
    }
  };

  return (
    <QuizShell onRestart={restart}>
      <div className="mx-auto w-full max-w-2xl">{renderStep()}</div>
    </QuizShell>
  );
}

/* --------------------------------- Shell quiz ------------------------------- */

function QuizShell({ children, onRestart }: { children: ReactNode; onRestart: () => void }) {
  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#F5F9FE] text-slate-800">
      <Background />
      <header className="relative z-10 mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-5">
        <button onClick={onRestart} className="flex items-center gap-3 text-left">
          <Logo className="h-10" />
          <span>
            <span className="block text-sm font-bold leading-none text-slate-900">
              Entrena la IA
            </span>
            <span className="block text-[11px] font-medium text-slate-500">Minute Data</span>
          </span>
        </button>
        <button
          onClick={onRestart}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-500 transition hover:bg-slate-50"
        >
          ↺ Reiniciar
        </button>
      </header>
      <main className="relative z-10 mx-auto w-full max-w-5xl px-4 pb-20 pt-4">{children}</main>
      <footer className="relative z-10 border-t border-slate-200 py-6 text-center text-xs text-slate-400">
        <a href="https://bypsolutionsbpo.com" target="_blank" rel="noopener noreferrer" className="hover:text-slate-600">
          bypsolutionsbpo.com
        </a>{" "}
        ·{" "}
        <a href={`${basePath}/admin`} className="hover:text-slate-600">
          Panel
        </a>
      </footer>
    </div>
  );
}

/* --------------------------------- Landing --------------------------------- */

function Landing({ onStart }: { onStart: () => void }) {
  return (
    <div className="relative min-h-screen overflow-x-hidden bg-[#F5F9FE] text-slate-800">
      <Background />
      <div className="relative z-10 mx-auto max-w-6xl px-4 pb-20">
        <header className="flex items-center justify-between py-6">
          <div className="flex items-center gap-3">
            <Logo className="h-10" />
            <span>
              <span className="block text-sm font-bold leading-none text-slate-900">
                Entrena la IA
              </span>
              <span className="block text-[11px] font-medium text-slate-500">Minute Data</span>
            </span>
          </div>
          <a
            href="https://bypsolutionsbpo.com"
            target="_blank"
            rel="noopener noreferrer"
            className="hidden rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50 md:block"
          >
            Proyecto oficial ↗
          </a>
        </header>

        <section className="grid items-center gap-10 pt-8 md:grid-cols-2 md:pt-16">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-sky-200 bg-sky-50 px-4 py-1.5 text-xs font-semibold text-sky-700">
              🎥 Proyecto remoto de recolección de datos · Entrenamiento para IA
            </div>
            <h1 className="mt-5 text-4xl font-bold leading-[1.1] tracking-tight text-slate-900 md:text-5xl">
              Tu rutina del hogar puede{" "}
              <span className="bg-gradient-to-r from-sky-500 to-blue-600 bg-clip-text text-transparent">
                entrenar robots
              </span>{" "}
              — y pagarte en USDT
            </h1>
            <p className="mt-5 text-lg leading-relaxed text-slate-600">
              Graba tus actividades cotidianas en{" "}
              <strong className="text-slate-900">primera persona</strong> con un headmount{" "}
              <strong className="text-sky-600">100% gratis</strong> y convierte 3 horas de tu día
              en ingresos remotos. Sin experiencia previa, sin horario fijo, sin hablar inglés.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <button
                onClick={onStart}
                className="rounded-2xl bg-gradient-to-r from-sky-500 to-blue-500 px-8 py-4 text-lg font-bold text-white shadow-lg shadow-sky-500/25 transition hover:from-sky-600 hover:to-blue-600"
              >
                🎯 Inicia cuestionario de pre-selección
              </button>
              <a
                href="#como-funciona"
                className="rounded-2xl border border-slate-200 bg-white px-8 py-4 text-center text-lg font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                ¿Cómo funciona?
              </a>
            </div>
            <div className="mt-8 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              {[
                { v: "~$448", l: "USDT/mes máximo" },
                { v: "$2–2.80", l: "USD por hora" },
                { v: "$0", l: "Costo del headmount" },
                { v: "3–5 h", l: "Al día, a tu ritmo" },
              ].map((s) => (
                <div
                  key={s.l}
                  className="rounded-2xl border border-slate-200 bg-white p-3 text-center shadow-sm"
                >
                  <p className="text-lg font-bold text-sky-600">{s.v}</p>
                  <p className="text-[11px] text-slate-500">{s.l}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="relative">
            <div className="relative overflow-hidden rounded-3xl border border-slate-200 bg-slate-100 shadow-xl shadow-sky-200/40">
              <video
                src={HERO_VIDEO}
                autoPlay
                muted
                loop
                playsInline
                preload="metadata"
                aria-label="Agente grabando tareas del hogar en primera persona con el headmount"
                className="h-[420px] w-full object-cover"
              />
              <div className="pointer-events-none absolute left-4 top-4 flex items-center gap-2 rounded-full bg-white/90 px-3 py-1.5 text-[11px] font-bold text-slate-700 shadow-sm backdrop-blur">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-400 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-500" />
                </span>
                Grabación real · POV con headmount
              </div>
            </div>
            <div className="absolute -bottom-5 left-6 rounded-2xl border border-slate-200 bg-white/95 px-5 py-3 shadow-lg backdrop-blur">
              <p className="text-xs font-semibold text-slate-400">Meta del proyecto</p>
              <p className="text-sm font-bold text-sky-600">160 h/mes = $448 USDT 🚀</p>
            </div>
          </div>
        </section>

        {/* Cómo funciona */}
        <section id="como-funciona" className="mt-24">
          <h2 className="text-center text-3xl font-bold tracking-tight text-slate-900">
            De tu rutina a tus ingresos en{" "}
            <span className="bg-gradient-to-r from-sky-500 to-blue-600 bg-clip-text text-transparent">
              3 pasos
            </span>
          </h2>
          <div className="mt-10 grid gap-5 md:grid-cols-3">
            {[
              {
                n: "1",
                emoji: "🧠",
                title: "Haz el quiz (3 min)",
                text: "El sistema califica tu perfil, calcula tus horas posibles y arma tu rutina semanal exacta: qué grabar cada día, a qué hora y por cuánto tiempo.",
              },
              {
                n: "2",
                emoji: "📦",
                title: "Recibe tu headmount gratis",
                text: "Validamos tu equipo por WhatsApp y te enviamos el soporte de cabeza sin costo, o lo retiras en Caracas / Maracay. Tras tus primeras 100 horas, es tuyo.",
              },
              {
                n: "3",
                emoji: "🎬",
                title: "Graba y cobra en USDT",
                text: "Descargas la app Minute Data, grabas tus tareas en primera persona y cobras los primeros 7 días de cada mes por Binance.",
              },
            ].map((s) => (
              <div
                key={s.n}
                className="relative rounded-3xl border border-slate-200 bg-white p-7 shadow-sm"
              >
                <span className="absolute right-6 top-5 text-5xl font-bold text-slate-100">
                  {s.n}
                </span>
                <span className="text-3xl">{s.emoji}</span>
                <h3 className="mt-4 text-lg font-bold text-slate-900">{s.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-slate-500">{s.text}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Tabla de pago */}
        <section className="mt-24 grid gap-6 md:grid-cols-2">
          <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
            <h2 className="text-2xl font-bold text-slate-900">💸 Tu tarifa, según tus horas</h2>
            <p className="mt-2 text-sm text-slate-500">
              Mientras más horas aprobadas en el mes, más vale cada una. La tarifa superior aplica
              a TODAS tus horas del mes.
            </p>
            <div className="mt-6 space-y-3">
              {[
                { range: "Hasta 100 h/mes", rate: "$2.00/h", detail: "Tarifa base", hot: false },
                {
                  range: "101 – 159 h/mes",
                  rate: "$2.50/h",
                  detail: "Ej: 101 h = $252.50",
                  hot: true,
                },
                {
                  range: "160+ h/mes",
                  rate: "$2.80/h",
                  detail: "Con bono de volumen: 160 h = $448",
                  hot: true,
                },
              ].map((r) => (
                <div
                  key={r.range}
                  className={`flex items-center justify-between rounded-2xl border p-4 ${
                    r.hot ? "border-sky-200 bg-sky-50" : "border-slate-200 bg-slate-50"
                  }`}
                >
                  <div>
                    <p className="font-bold text-slate-900">{r.range}</p>
                    <p className="text-xs text-slate-500">{r.detail}</p>
                  </div>
                  <p
                    className={`text-2xl font-bold ${r.hot ? "text-sky-600" : "text-slate-600"}`}
                  >
                    {r.rate}
                  </p>
                </div>
              ))}
            </div>
            <p className="mt-4 text-xs text-slate-400">
              💳 Pago directo del cliente vía Binance (USDT), los primeros 7 días de cada mes.
            </p>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
            <h2 className="text-2xl font-bold text-slate-900">✅ Requisitos para participar</h2>
            <ul className="mt-6 space-y-3 text-sm text-slate-600">
              {[
                "📱 iPhone 12+, Samsung S21+ o Google Pixel 6+",
                "🇻🇪 Residir en Venezuela",
                "🌐 Internet de fibra óptica con buena velocidad de subida",
                "⏳ Mínimo de 101 horas aprobadas al mes (≈ 3 h 20 min al día)",
                "🤲 Honestidad, constancia y capacidad de seguir instrucciones",
                "🎥 Disposición a usar el headmount durante las grabaciones",
              ].map((r) => (
                <li key={r} className="flex items-start gap-2">
                  <span>{r}</span>
                </li>
              ))}
            </ul>
            <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs leading-relaxed text-amber-800">
              ⚠️ Buscamos personas <strong>serias y constantes</strong>. Si te gusta la idea de que
              tus videos entrenen a la próxima generación de robótica doméstica, esta es tu
              oportunidad — pero el compromiso de horas es real.
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section className="mt-24">
          <h2 className="text-center text-3xl font-bold text-slate-900">Preguntas frecuentes</h2>
          <div className="mx-auto mt-8 max-w-3xl space-y-3">
            {[
              {
                q: "¿Necesito experiencia en Inteligencia Artificial?",
                a: "No. Es una oportunidad entry level: solo necesitas un teléfono compatible, constancia y ganas de aprender. La app y los supervisores están en español.",
              },
              {
                q: "¿El headmount tiene algún costo?",
                a: "Cero. Te lo entregamos gratis (envío o entrega física en Caracas/Maracay). Si el envío es cobro en destino, te reembolsamos ese monto con tu primera mensualidad. Tras 100 horas de grabación, es tuyo para siempre.",
              },
              {
                q: "¿Qué grabo exactamente?",
                a: "Actividades cotidianas de limpieza y mantenimiento del hogar en primera persona: hacer la cama, preparar café, guardar compras, lavar el auto… Hay ~50 tareas disponibles cada día y el quiz te arma la rotación exacta.",
              },
              {
                q: "¿Cómo me pagan?",
                a: "Por Binance, en USDT, los primeros 7 días de cada mes. Cobras por las horas aprobadas por la IA: $2.00/h hasta 100 h, $2.50/h desde 101 h y $2.80/h efectivas desde 160 h (con bono de volumen).",
              },
              {
                q: "¿Y si mis videos salen mal?",
                a: "Solo se pagan los minutos aprobados. Por eso el quiz te entrega las reglas de oro (manos visibles, buena luz, una tarea por clip) y un plan semanal que elimina la improvisación.",
              },
            ].map((f) => (
              <details
                key={f.q}
                className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <summary className="cursor-pointer list-none font-bold text-slate-900 marker:hidden">
                  <span className="mr-2 inline-block text-sky-500 transition group-open:rotate-90">
                    ▸
                  </span>
                  {f.q}
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-slate-500">{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* CTA final */}
        <section className="mt-24 text-center">
          <div className="mx-auto max-w-3xl rounded-3xl border border-sky-200 bg-gradient-to-b from-sky-50 to-blue-50 p-10 md:p-14">
            <p className="text-4xl">🎥</p>
            <h2 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 md:text-4xl">
              Tus videos entrenan a la próxima generación de robots domésticos
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-slate-600">
              Completa el quiz interactivo, recibe tu rutina semanal personalizada y descubre
              exactamente cuánto podrías ganar cada mes.
            </p>
            <button
              onClick={onStart}
              className="mt-8 rounded-2xl bg-gradient-to-r from-sky-500 to-blue-500 px-10 py-5 text-lg font-bold text-white shadow-lg shadow-sky-500/25 transition hover:from-sky-600 hover:to-blue-600"
            >
              Empezar mi quiz ahora →
            </button>
            <p className="mt-4 text-xs text-slate-400">
              ⏱️ Toma ~3 minutos · 100% gratis · Sin compromiso
            </p>
          </div>
        </section>

        <footer className="mt-20 border-t border-slate-200 pt-8 text-center text-xs text-slate-400">
          <div className="mb-4 flex justify-center">
            <Logo className="h-8" />
          </div>
          <p>
            Proyecto Minute Data ·{" "}
            <a
              href="https://bypsolutionsbpo.com"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-slate-600"
            >
              bypsolutionsbpo.com
            </a>
          </p>
          <p className="mt-2">
            ¿Dudas? Escríbenos por WhatsApp:{" "}
            <a
              href="https://wa.me/584128913842"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-slate-500 hover:text-sky-600"
            >
              +58 412 8913842
            </a>
          </p>
          <p className="mt-2">
            <a href={`${basePath}/admin`} className="hover:text-slate-600">
              Panel de preselección
            </a>
          </p>
        </footer>
      </div>
    </div>
  );
}

/* ------------------------------ Fondo decorativo ----------------------------- */

function Background() {
  return (
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden>
      <div className="absolute inset-0 bg-[#F5F9FE]" />
      <div className="absolute -top-40 left-1/2 h-[500px] w-[800px] -translate-x-1/2 rounded-full bg-sky-200/40 blur-[120px]" />
      <div className="absolute top-1/3 -left-40 h-[400px] w-[400px] rounded-full bg-blue-200/40 blur-[100px]" />
      <div className="absolute bottom-0 -right-40 h-[400px] w-[400px] rounded-full bg-indigo-200/30 blur-[100px]" />
    </div>
  );
}
