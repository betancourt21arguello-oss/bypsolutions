import { closeLabel, dateLong, type Cycle } from '@/lib/cycle';
import { pad2 } from '@/lib/format';
import { useNow } from '@/lib/hooks';
import { Brand } from './Nav';
import { IconArrow, Reveal } from './ui';

/** Cuenta regresiva real al cierre de ciclo (medianoche de Venezuela del último día del mes). */
function Countdown({ closeAt }: { closeAt: number }) {
  const now = useNow(1000);
  const ms = Math.max(0, closeAt - now);
  const d = Math.floor(ms / 86_400_000);
  const h = Math.floor(ms / 3_600_000) % 24;
  const m = Math.floor(ms / 60_000) % 60;
  const s = Math.floor(ms / 1000) % 60;

  return (
    <div
      className="count mt-9"
      role="timer"
      aria-label={`Faltan ${d} días, ${h} horas y ${m} minutos para el cierre de ciclo`}
    >
      {[
        [d, 'días'],
        [h, 'horas'],
        [m, 'min'],
        [s, 'seg'],
      ].map(([value, unit]) => (
        <div key={unit} aria-hidden="true">
          <b>{pad2(Number(value))}</b>
          <span>{unit}</span>
        </div>
      ))}
    </div>
  );
}

export function FinalCta({ cycle, onReserve }: { cycle: Cycle; onReserve: () => void }) {
  return (
    <section id="reservar" className="wrap py-16 sm:py-24">
      <Reveal className="final px-5 py-14 text-center sm:px-12 sm:py-20">
        <div className="final__grid" aria-hidden="true" />
        <p className="eyebrow justify-center !text-ice-300">
          <span className="live-dot" aria-hidden="true" />
          {closeLabel(cycle.daysLeft)}
        </p>
        <h2 className="h-section mx-auto mt-5 max-w-3xl">
          Hay agentes verificados esperando equipo para arrancar este mes
        </h2>
        <p className="mx-auto mt-5 max-w-xl text-[1.08rem] leading-relaxed text-ice-300">
          Asegura tu unidad antes del cierre de ciclo para entrar en producción el próximo día 1°.
        </p>

        <Countdown closeAt={cycle.closeAt} />

        <button type="button" className="btn btn-light mt-9" onClick={onReserve}>
          Reservar mi equipo ahora ($200 USD)
          <IconArrow className="btn-arrow" />
        </button>
        <p className="mx-auto mt-6 max-w-lg font-mono text-[0.7rem] leading-relaxed text-ice-400">
          Cierre: {dateLong(cycle.cycleEnd)}, 11:59 p. m. (hora de Venezuela) · Activación: {dateLong(cycle.activation)}
        </p>
      </Reveal>
    </section>
  );
}

export function Footer({ onTerms }: { onTerms: () => void }) {
  return (
    <footer className="border-t border-ice-200 bg-white/60">
      <div className="wrap grid gap-10 py-12 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] lg:gap-16">
        <div>
          <Brand />
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-ink-600">
            Programa de infraestructura operativa de ByP Solutions BPO. Cagua, Estado Aragua, Venezuela.
          </p>
          <nav aria-label="Enlaces del pie" className="mt-5 flex flex-wrap gap-x-6 gap-y-1 text-sm">
            {[
              ['#como-funciona', 'Cómo funciona'],
              ['#simulador', 'Simulador'],
              ['#blindaje', 'Blindaje'],
              ['#faq', 'Preguntas'],
            ].map(([href, label]) => (
              <a
                key={href}
                href={href}
                className="flex min-h-11 items-center text-ink-700 transition-colors hover:text-azure-700"
              >
                {label}
              </a>
            ))}
            <button
              type="button"
              className="min-h-11 text-ink-700 underline underline-offset-4 transition-colors hover:text-azure-700"
              onClick={onTerms}
            >
              Términos del acuerdo
            </button>
          </nav>
        </div>

        <div className="text-sm leading-relaxed text-ink-600">
          <p className="font-mono text-[0.68rem] font-medium uppercase tracking-[0.12em] text-ink-500">
            Naturaleza del acuerdo
          </p>
          <p className="mt-3">
            El patrocinio de equipos es un acuerdo de naturaleza estrictamente comercial y operativa (arrendamiento de
            hardware). No constituye un instrumento financiero, captación pública de fondos, fondo de inversión ni
            promesa de renta fija garantizada.
          </p>
          <p className="mt-3">
            El canon es variable: se paga $0.30 USD por cada hora operativa validada por control de calidad. Las cifras
            de esta página son proyecciones referenciales y los ejemplos del panel usan datos de demostración.
          </p>
        </div>
      </div>
      <div className="border-t border-ice-200">
        <p className="wrap py-5 font-mono text-[0.68rem] text-ink-500">
          © {new Date().getFullYear()} ByP Solutions BPO · Fechas en hora de Venezuela (UTC−4)
        </p>
      </div>
    </footer>
  );
}
