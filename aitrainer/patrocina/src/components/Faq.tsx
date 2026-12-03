import { useState } from 'react';
import { dateLong, dayMonth, type Cycle } from '@/lib/cycle';
import { Reveal, SectionHead } from './ui';

export function Faq({ cycle }: { cycle: Cycle }) {
  const [open, setOpen] = useState<number | null>(0);

  const items = [
    {
      q: '¿Qué pasa si transfiero hoy, por ejemplo, un día 12 del mes?',
      a: 'Tu cupo queda asegurado de inmediato y entras en fase de preparación logística (compra del equipo, configuración de software y asignación de agente). Tu equipo comenzará a sumar horas facturables exactamente el día 1 del mes siguiente.',
      note: `Hoy es ${dayMonth(cycle.today)}: si reservas ahora, tu equipo empieza a sumar horas el ${dateLong(cycle.activation)}.`,
    },
    {
      q: '¿Qué ocurre si el agente no llega a las 100 horas mínimas?',
      a: 'Nuestra operación supervisa el cumplimiento semanal. Si un agente no cumple los estándares, reasignamos el equipo a otro candidato en lista de espera para proteger la continuidad de producción del activo.',
    },
    {
      q: '¿Puedo patrocinar más de un equipo?',
      a: 'Sí. Puedes patrocinar desde 1 equipo ($200) hasta flotas de 5, 10 o más unidades según disponibilidad de agentes verificados en espera.',
    },
    {
      q: '¿Por qué métodos recibo mis pagos los días 10?',
      a: 'Los pagos de alquiler operativo y liquidaciones de recompra se procesan puntualmente cada día 10 vía Binance (USDT) o transferencia bancaria internacional (Zelle / Banesco Panamá).',
    },
  ];

  return (
    <section id="faq" className="section border-t border-ice-200 bg-white/60">
      <div className="wrap grid gap-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-16">
        <SectionHead eyebrow="FAQ" title="Preguntas frecuentes">
          Las dudas operativas más comunes, resueltas antes de que tengas que escribir a soporte.
        </SectionHead>

        <Reveal delay={80} className="border-t border-ice-200">
          {items.map((it, i) => {
            const isOpen = open === i;
            return (
              <div key={it.q} className="border-b border-ice-200">
                <h3>
                  <button
                    type="button"
                    id={`faq-b-${i}`}
                    aria-expanded={isOpen}
                    aria-controls={`faq-p-${i}`}
                    onClick={() => setOpen(isOpen ? null : i)}
                    className="flex w-full items-center justify-between gap-5 py-5 text-left text-[1.1rem] font-medium leading-snug tracking-tight transition-colors hover:text-azure-700 sm:text-xl"
                  >
                    {it.q}
                    <span className="faq-icon" aria-hidden="true" />
                  </button>
                </h3>
                <div
                  id={`faq-p-${i}`}
                  role="region"
                  aria-labelledby={`faq-b-${i}`}
                  className="faq-panel"
                  data-open={isOpen}
                >
                  <div inert={!isOpen}>
                    <div className="pb-6 pr-2 sm:pr-14">
                      <p className="leading-relaxed text-ink-600">{it.a}</p>
                      {it.note && (
                        <p className="mt-3 flex items-start gap-2.5 rounded-xl bg-ice-100 px-3.5 py-2.5 text-sm text-ink-700">
                          <span className="live-dot mt-[0.45rem] shrink-0" aria-hidden="true" />
                          {it.note}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </Reveal>
      </div>
    </section>
  );
}
