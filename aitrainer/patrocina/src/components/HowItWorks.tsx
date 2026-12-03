import { useEffect, useRef, useState } from 'react';
import { dateLong, dateShort, type Cycle } from '@/lib/cycle';
import { clamp } from '@/lib/format';
import { prefersReducedMotion } from '@/lib/hooks';
import { Reveal, SectionHead } from './ui';

const STEP_COUNT = 4;

export function HowItWorks({ cycle }: { cycle: Cycle }) {
  const ref = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(0);

  const steps = [
    {
      when: 'Hoy',
      date: dateShort(cycle.today),
      title: 'Reserva tu unidad ($200 USD)',
      body: 'Eliges cuántos equipos quieres patrocinar ($200 por cada iPhone 12). Al confirmar, se bloquea tu cupo para el próximo ciclo de producción.',
    },
    {
      when: 'Antes del día 1',
      date: `hasta el ${dateShort(cycle.cycleEnd)}`,
      title: 'Compra, setup y asignación',
      body: 'Utilizamos el aporte para adquirir el iPhone 12, instalar las herramientas de trabajo, registrar su Serial/IMEI en tu panel y asignarlo bajo contrato de comodato a un agente filtrado.',
    },
    {
      when: 'Del día 1 al último del mes',
      date: `${dateShort(cycle.activation)} – ${dateShort(cycle.productionEnd)}`,
      title: 'Producción activa',
      body: 'El día 1° el equipo entra en operación. El agente cumple una meta mínima de 100 horas mensuales (pudiendo alcanzar hasta 160+ horas). Puedes auditar su avance desde tu panel.',
    },
    {
      when: 'Día 10 de cada mes',
      date: dateShort(cycle.firstPayment),
      title: 'Corte y cobro',
      body: 'Al cerrar el mes, se liquidan las horas validadas a $0.30 USD/hora y recibes tu transferencia el día 10. Tú decides si retiras tus ganancias, reinviertes o solicitas la recompra de tu equipo.',
    },
  ];

  // El riel se llena con el scroll y va activando cada paso al alcanzarlo.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (prefersReducedMotion()) {
      el.style.setProperty('--p', '1');
      setActive(STEP_COUNT);
      return;
    }
    const desktop = window.matchMedia('(min-width: 64rem)');
    const nodes = Array.from(el.querySelectorAll<HTMLElement>('[data-node]'));
    let raf = 0;

    const update = () => {
      raf = 0;
      const r = el.getBoundingClientRect();
      const vh = window.innerHeight;
      const p = clamp((vh * 0.8 - r.top) / (r.height + vh * 0.3), 0, 1);
      el.style.setProperty('--p', p.toFixed(4));

      const horizontal = desktop.matches;
      const length = horizontal ? r.width : r.height;
      let reached = 0;
      for (const node of nodes) {
        const nr = node.getBoundingClientRect();
        const pos = horizontal ? nr.left - r.left : nr.top - r.top;
        if (p > 0 && p * length >= pos) reached += 1;
      }
      setActive(reached);
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };

    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, []);

  return (
    <section id="como-funciona" className="section border-y border-ice-200 bg-white/60">
      <div className="wrap">
        <SectionHead eyebrow="Cómo funciona" title="Tu capital convertido en activo productivo en 4 pasos" />

        <Reveal delay={80} className="mt-6 flex items-start gap-2.5 text-sm text-ink-600">
          <span className="live-dot mt-[0.45rem] shrink-0" aria-hidden="true" />
          <p>
            Fechas calculadas para una reserva hecha hoy,{' '}
            <strong className="font-medium text-ink-950">{dateLong(cycle.today)}</strong> (hora de Venezuela).
          </p>
        </Reveal>

        <div ref={ref} className="steps relative mt-12">
          <span className="rail" aria-hidden="true">
            <i />
          </span>
          <ol className="grid gap-10 lg:grid-cols-4 lg:gap-8">
            {steps.map((s, i) => (
              <li key={s.title} className="step" data-active={i < active}>
                <span className="step__node" data-node aria-hidden="true">
                  {i + 1}
                </span>
                <Reveal delay={i * 90}>
                  <p className="font-mono text-[0.7rem] font-medium uppercase tracking-[0.1em] text-ink-600">
                    {s.when}
                  </p>
                  <p className="step__date mt-2">{s.date}</p>
                  <h3 className="mt-4 text-xl font-semibold tracking-tight">{s.title}</h3>
                  <p className="mt-2 text-[0.95rem] leading-relaxed text-ink-600">{s.body}</p>
                </Reveal>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
