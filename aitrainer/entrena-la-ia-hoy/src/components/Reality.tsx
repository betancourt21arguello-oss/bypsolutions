import { Reveal, Tag } from "./ui";

/**
 * Sección 02 — ADMISIÓN PERJUDICIAL (Damaging Admission / Negative Sell)
 *
 * Principio aplicado: cuando admites un defecto o lo difícil que es algo,
 * tu credibilidad se dispara instantáneamente. El marco puramente negativo
 * rinde menos que el balanceado: hay que admitir la dureza y después aterrizar
 * la ventaja concreta (hecho en WhyWePay).
 *
 * Aquí se enumera lo incómodo del rol ANTES de que el candidato llene nada,
 * activando la auto-selección: quien sí cumple siente que pertenece a un
 * grupo filtrado (reactancia a favor).
 */

const PAIN_ITEMS = [
  {
    title: "Es físicamente incómodo",
    body: (
      <>
        Llevas un soporte en la cabeza con el teléfono montado durante varias horas al día mientras
        haces tus tareas. Requiere adaptación física real. Las primeras jornadas cansan el cuello.
      </>
    ),
  },
  {
    title: "Es repetitivo por diseño",
    body: (
      <>
        Grabarás las mismas acciones cotidianas una y otra vez: lavar, doblar, picar, guardar. Es un
        trabajo de resistencia y atención al detalle, no un contenido creativo.
      </>
    ),
  },
  {
    title: "La IA que revisa no tiene sentimientos",
    body: (
      <>
        Si la luz falla, si el ángulo se desvía, si grabaste en vertical o si aparece un rostro por
        error —incluso reflejado en un espejo— el video se rechaza y no se paga. Solo se pagan
        minutos validados.
      </>
    ),
  },
  {
    title: "Exige constancia, no ratos libres",
    body: (
      <>
        La meta es de 100 horas útiles al mes, cerca de 6 horas diarias de lunes a viernes. Quien
        solo puede grabar un par de horas sueltas a la semana no alcanza el primer nivel de pago.
      </>
    ),
  },
] as const;

const FITS = [
  "Tienes rutina doméstica estable y un hogar con cocina, dormitorio, sala y baño en uso.",
  "Sigues instrucciones técnicas al pie de la letra sin improvisar.",
  "Puedes sostener un compromiso mensual, no una semana de entusiasmo.",
  "Posees uno de los tres dispositivos con sensor compatible.",
] as const;

const DONT_FITS = [
  "Buscas ingresos inmediatos esta semana o un pago por adelantado.",
  "Quieres algo ocasional, en ratos libres o sin meta mensual.",
  "Te incomoda que un sistema audite tu trabajo y rechace lo que no cumple.",
  "No tienes conexión estable para subir varios GB de video.",
] as const;

export default function Reality() {
  return (
    <section className="bg-ink py-16 sm:py-24 text-cream">
      <div className="mx-auto max-w-6xl px-4">
        <Reveal>
          <div className="max-w-3xl">
            <Tag className="text-signal">02 · ADMISIÓN PERJUDICIAL</Tag>
            <h2 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-4xl">
              Lo que nadie te dice: por qué este trabajo no es para todos
            </h2>
            <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-cream/70">
              Preferimos perder un postulante ahora que perder un operador entrenado en la semana
              tres. Esto es lo incómodo del rol, antes de que llenes nada.
            </p>
          </div>
        </Reveal>

        {/* Ítems de fricción */}
        <Reveal delay={80} className="mt-10 grid gap-6 sm:gap-8">
          {PAIN_ITEMS.map((item) => (
            <div
              key={item.title}
              className="flex gap-4 rounded-lg border border-cream/10 bg-ink2/50 p-5"
            >
              <span
                aria-hidden="true"
                className="mt-0.5 flex shrink-0 items-center justify-center text-signal"
              >
                <svg
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="size-4"
                >
                  <path d="M12.5 3.5 3.5 12.5M12.5 12.5 3.5 3.5" />
                </svg>
              </span>
              <div>
                <h3 className="font-display text-lg font-semibold text-signal">{item.title}</h3>
                <p className="mt-1 text-[14px] leading-relaxed text-cream/75">{item.body}</p>
              </div>
            </div>
          ))}
        </Reveal>

        {/* Checklist contrapeso: encasas / no apliques */}
        <Reveal delay={100} className="mt-12">
          <div className="grid gap-8 sm:grid-cols-2 sm:gap-6">
            {/* ✓ ENCAJAS SI */}
            <div className="rounded-lg border border-live/30 bg-live/5 p-5">
              <h3 className="mb-3 font-display text-lg font-semibold text-live flex items-center gap-2.5">
                <svg
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="size-4"
                  aria-hidden="true"
                >
                  <path d="M2.5 8.5l3.5 3.5 7.5-8" />
                </svg>
                ENCAJAS SI…
              </h3>
              <ul className="space-y-2.5">
                {FITS.map((t) => (
                  <li key={t} className="flex items-start gap-2 text-[13px] leading-snug text-cream/80">
                    <svg
                      viewBox="0 0 16 16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="mt-0.5 size-3.5 shrink-0 text-live"
                      aria-hidden="true"
                    >
                      <path d="M2.5 8.5l3.5 3.5 7.5-8" />
                    </svg>
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* ✕ NO APLIQUES SI */}
            <div className="rounded-lg border border-signal/30 bg-signal/5 p-5">
              <h3 className="mb-3 font-display text-lg font-semibold text-signal flex items-center gap-2.5">
                <svg
                  viewBox="0 0 16 16"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="size-4"
                  aria-hidden="true"
                >
                  <path d="M12.5 3.5 3.5 12.5M12.5 12.5 3.5 3.5" />
                </svg>
                NO APLIQUES SI…
              </h3>
              <ul className="space-y-2.5">
                {DONT_FITS.map((t) => (
                  <li key={t} className="flex items-start gap-2 text-[13px] leading-snug text-cream/80">
                    <svg
                      viewBox="0 0 16 16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="mt-0.5 size-3.5 shrink-0 text-signal"
                      aria-hidden="true"
                    >
                      <path d="M12.5 3.5 3.5 12.5M12.5 12.5 3.5 3.5" />
                    </svg>
                    <span>{t}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Reveal>

        {/* Beneficios concretos de pasar el filtro */}
        <Reveal delay={100} className="mt-8">
          <div className="max-w-3xl rounded-lg border border-live/30 bg-live/5 p-5">
            <h3 className="mb-3 font-display text-lg font-semibold text-live">
              Lo que ganas al pasar la preselección
            </h3>
            <ul className="space-y-2.5 text-[13px] leading-snug text-cream/80">
              <li className="flex items-start gap-2">
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 size-3.5 shrink-0 text-live" aria-hidden="true">
                  <path d="M2.5 8.5l3.5 3.5 7.5-8" />
                </svg>
                <span>Pago puntual por hora validada, sin retrasos ni pretextos.</span>
              </li>
              <li className="flex items-start gap-2">
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 size-3.5 shrink-0 text-live" aria-hidden="true">
                  <path d="M2.5 8.5l3.5 3.5 7.5-8" />
                </svg>
                <span>Supervisión técnica directa y feedback continuo para que mejores tu score.</span>
              </li>
              <li className="flex items-start gap-2">
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="mt-0.5 size-3.5 shrink-0 text-live" aria-hidden="true">
                  <path d="M2.5 8.5l3.5 3.5 7.5-8" />
                </svg>
                <span>Comunidad de operadores activa: resolución de dudas, tips y mejores prácticas.</span>
              </li>
            </ul>
          </div>
        </Reveal>

        {/* Cierre: confirmación de autoselección */}
        <Reveal delay={120} className="mt-10 text-center">
          <p className="max-w-2xl text-center text-[15px] leading-relaxed text-cream/60">
            Si después de leer esto el rol te sigue pareciendo razonable, eres exactamente el
            perfil que buscamos. Esta preselección es el primer paso para integrarte a un equipo
            élite de operadores: no es un trámite, es el inicio de una selección.
          </p>
        </Reveal>
      </div>
    </section>
  );
}
