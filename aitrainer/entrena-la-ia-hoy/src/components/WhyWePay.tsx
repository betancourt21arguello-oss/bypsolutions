import { Reveal, Tag } from "./ui";

/**
 * Sección 01 — EL PORQUÉ ECONÓMICO
 *
 * Explica la cadena de valor completa sin adornos para desarmar la sospecha central:
 * "¿de dónde sale el dinero?" Si no entiendes la lógica, asumes que la estafa eres tú.
 *
 * El pago por minuto validado se justifica como consecuencia lógica del modelo,
 * no como una trampa. Cierra con la línea que desarma la sospecha central:
 * "No vendemos cursos, no pedimos depósitos y no hay inversión inicial."
 */

const STEPS = [
  {
    n: "01",
    title: "La industria necesita datos",
    body: (
      <>
        Las grandes tecnológicas desarrollan robots domésticos y modelos de visión. Para que un
        robot aprenda a doblar una camisa, fregar un plato o servir agua de una jarra, primero debe
        procesar miles de horas de humanos reales haciéndolo.
      </>
    ),
  },
  {
    n: "02",
    title: "Tú produces el dato",
    body: (
      <>
        Grabas la perspectiva en primera persona de tus tareas domésticas siguiendo un protocolo
        técnico de encuadre, luz y resolución. Ese clip es la materia prima.
      </>
    ),
  },
  {
    n: "03",
    title: "Nosotros validamos",
    body: (
      <>
        Nuestro control de calidad y la IA revisan cada minuto contra la especificación. Lo que
        cumple se etiqueta y se empaqueta como conjunto de datos utilizable.
      </>
    ),
  },
  {
    n: "04",
    title: "El paquete se vende",
    body: (
      <>
        Vendemos esos paquetes de datos validados a desarrolladores de IA. De ese contrato sale tu
        tarifa por hora. Por eso solo se paga la data que pasa la validación: es lo único que
        podemos facturar.
      </>
    ),
  },
] as const;

export default function WhyWePay() {
  return (
    <section className="mx-auto max-w-6xl px-4 py-16 sm:py-24">
      <Reveal>
        <div className="max-w-3xl">
          <Tag>01 · EL PORQUÉ ECONÓMICO</Tag>
          <h2 className="mt-3 font-display text-3xl font-bold tracking-tight sm:text-4xl">
            ¿Por qué pagamos por esto? La lógica detrás del proyecto
          </h2>
          <p className="mt-3 max-w-2xl text-[15px] leading-relaxed text-mute">
            Si no entiendes de dónde sale el dinero, haces bien en desconfiar. Esta es la cadena de
            valor completa, sin adornos.
          </p>
        </div>
      </Reveal>

      {/* Cadena de valor numerada */}
      <Reveal delay={80} className="mt-10">
        <div className="relative border-l border-line pl-4 sm:pl-8">
          {STEPS.map((s, i) => (
            <div
              key={s.n}
              className={
                "relative mb-10 pb-4 last:mb-0 last:border-0 last:pb-0" +
                (i < STEPS.length - 1 ? " border-b border-linesoft" : "")
              }
            >
              {/* nodo + línea */}
              <span
                aria-hidden="true"
                className="absolute -left-[13px] top-0 flex h-7 w-7 items-center justify-center rounded-full border-2 border-signal bg-paper font-mono text-[10px] font-bold text-signal"
              >
                {s.n}
              </span>
              <h3 className="font-display text-xl font-semibold text-ink sm:text-2xl">{s.title}</h3>
              <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-mute">{s.body}</p>
            </div>
          ))}
        </div>
      </Reveal>

      {/* Línea de cierre anti-venta */}
      <Reveal delay={120} className="mt-10">
        <div className="max-w-3xl rounded-lg border border-line bg-cream/60 px-6 py-5">
          <p className="font-display text-lg font-semibold leading-snug text-ink">
            EN UNA LÍNEA · Es una transacción directa: intercambiamos tu tiempo y tu perspectiva por
            una tarifa por hora de data validada. No vendemos cursos, no pedimos depósitos y no hay
            inversión inicial de tu parte. Si en algún punto del proceso alguien te pide dinero, no
            somos nosotros.
          </p>
        </div>
      </Reveal>

      {/* Dato de escala */}
      <Reveal delay={120} className="mt-6">
        <div className="max-w-3xl rounded-lg border border-line bg-cream/60 px-6 py-5">
          <p className="font-display text-lg font-semibold leading-snug text-ink">
            Escala real · Procesamos miles de horas de video al mes para entrenar modelos de visión
            de IA de clientes globales. Cada minuto validado se empaqueta y se factura a
            desarrolladores de IA que necesitan datos de alta precisión.
          </p>
        </div>
      </Reveal>
    </section>
  );
}
