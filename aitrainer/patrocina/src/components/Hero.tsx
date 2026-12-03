import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from 'react';
import { HOURS_MAX, HOURS_MIN, RATE, UNIT_PRICE, closeLabel, dateLong, dateShort, type Cycle } from '@/lib/cycle';
import { equipos, usd, usd0 } from '@/lib/format';
import { prefersReducedMotion, useAnimatedNumber, useInView } from '@/lib/hooks';
import { IconArrow, IconCheck, Num, Reveal, Stepper } from './ui';

type Props = {
  units: number;
  setUnits: (n: number) => void;
  onReserve: () => void;
  cycle: Cycle;
};

/* Posición de cada teléfono en el abanico: el principal al centro, el resto alterna a los lados. */
const SLOTS = [0, 1, -1, 2, -2];
const DEVICES = [
  { code: 'BYP-IP12-001', imei: '4829', hours: 74 },
  { code: 'BYP-IP12-002', imei: '8492', hours: 98 },
  { code: 'BYP-IP12-003', imei: '1375', hours: 61 },
  { code: 'BYP-IP12-004', imei: '6021', hours: 112 },
  { code: 'BYP-IP12-005', imei: '3957', hours: 87 },
];
const PRESETS = [1, 3, 5];

function Screen({ code, imei, hours }: { code: string; imei: string; hours: number }) {
  return (
    <div className="phone__glass">
      <div className="phone__display">
        <i className="phone__notch" />
        <span className="ph-status">
          <i />
          Produciendo
        </span>
        <span className="ph-code">{code}</span>
        <span className="ph-hours">
          {Math.round(hours)}
          <small>h</small>
        </span>
        <span className="ph-label">de 100 h mínimas</span>
        <span className="ph-bar">
          <i style={{ transform: `scaleX(${Math.min(1, hours / HOURS_MIN)})` }} />
        </span>
        <span className="ph-label ph-gap">A cobrar el día 10</span>
        <span className="ph-money">{usd(hours * RATE)}</span>
        <span className="ph-imei">IMEI ••••{imei}</span>
      </div>
    </div>
  );
}

/** Teléfono principal: suma una hora ilustrativa cada pocos segundos y emite su "+$0.30". */
function LiveScreen() {
  const [hours, setHours] = useState(DEVICES[0].hours);
  const shown = useAnimatedNumber(hours, 900, 0);

  useEffect(() => {
    if (prefersReducedMotion()) return;
    const id = window.setInterval(() => setHours((h) => (h >= HOURS_MAX ? 1 : h + 1)), 4200);
    return () => window.clearInterval(id);
  }, []);

  return (
    <>
      <span key={hours} className="chip chip--once">
        +$0.30
      </span>
      <Screen code={DEVICES[0].code} imei={DEVICES[0].imei} hours={shown} />
    </>
  );
}

function FleetStage({ units }: { units: number }) {
  const visible = Math.min(units, SLOTS.length);
  const mean = SLOTS.slice(0, visible).reduce((a, b) => a + b, 0) / visible;

  const tilt = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') return;
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--rx', (((e.clientX - r.left) / r.width) * 2 - 1).toFixed(3));
    el.style.setProperty('--ry', (((e.clientY - r.top) / r.height) * 2 - 1).toFixed(3));
  };
  const rest = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.style.setProperty('--rx', '0');
    e.currentTarget.style.setProperty('--ry', '0');
  };

  return (
    <div className="stage" onPointerMove={tilt} onPointerLeave={rest}>
      <div className="stage__inner">
        <span className="stage__note">Simulación</span>
        {units > SLOTS.length && (
          <span key={units} className="stage__more pop">
            +{units - SLOTS.length}
          </span>
        )}

        <div className="fleet" aria-hidden="true">
          {SLOTS.map((raw, i) => {
            const shown = i < visible;
            const slot = (shown ? raw : 0) - mean;
            const style = {
              '--slot': slot,
              '--abs': Math.abs(slot),
              '--chip-delay': `${i * 0.84}s`,
              zIndex: SLOTS.length - i,
            } as CSSProperties;
            const d = DEVICES[i];
            return (
              <div
                key={d.code}
                className="phone"
                data-shown={shown}
                data-side={shown && slot > 0 ? 'right' : 'left'}
                style={style}
              >
                {i === 0 ? (
                  <LiveScreen />
                ) : (
                  <>
                    <span className="chip chip--loop">+$0.30</span>
                    <Screen {...d} />
                  </>
                )}
              </div>
            );
          })}
        </div>

        <span className="stage__tag">
          <IconCheck width={14} height={14} strokeWidth={2.6} />
          Activo verificado • $200 USD c/u
        </span>
      </div>
      <p className="sr-only">
        Ilustración: {equipos(units)} iPhone 12 con su código de activo, sus horas del mes y el monto acumulado a cobrar
        el día 10. Las cifras de la ilustración son de ejemplo.
      </p>
    </div>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-baseline justify-between gap-4 py-3">
      <dt className="text-sm text-ink-600">
        {label}
        {hint && <span className="block text-xs text-ink-500">{hint}</span>}
      </dt>
      <dd className="shrink-0 text-right font-medium whitespace-nowrap tabular-nums text-ink-950">{children}</dd>
    </div>
  );
}

function Configurator({ units, setUnits, onReserve, cycle }: Props) {
  const total = units * UNIT_PRICE;

  return (
    <div className="card p-2">
      <FleetStage units={units} />

      <div className="px-3 pt-5 pb-3 sm:px-5 sm:pb-5">
        <h2 className="font-display text-xl font-semibold tracking-tight">Configura tu flota</h2>
        <p className="mt-0.5 text-sm text-ink-600">iPhone 12 · 64/128 GB · Grado A operativo</p>

        <div className="mt-4 flex items-center justify-between gap-4">
          <p className="text-sm font-medium text-ink-950">Equipos a patrocinar</p>
          <Stepper value={units} onChange={setUnits} />
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2" role="group" aria-label="Cantidades rápidas">
          {PRESETS.map((n) => (
            <button key={n} type="button" className="preset" aria-pressed={units === n} onClick={() => setUnits(n)}>
              <b>{equipos(n)}</b>
              {usd0(n * UNIT_PRICE)}
            </button>
          ))}
        </div>

        <dl className="mt-4 divide-y divide-ice-200 border-y border-ice-200">
          <Row label="Aporte total" hint={equipos(units)}>
            <Num value={total} format={usd0} /> USD
          </Row>
          <Row label="Fecha de activación">{dateLong(cycle.activation)}</Row>
          <Row label="Pago mensual estimado" hint={`${HOURS_MIN} – ${HOURS_MAX} h por equipo`}>
            <span className="text-azure-700">
              <Num value={units * HOURS_MIN * RATE} format={usd} /> –{' '}
              <Num value={units * HOURS_MAX * RATE} format={usd} />
            </span>
          </Row>
          <Row label="Primer pago">{dateLong(cycle.firstPayment)}</Row>
        </dl>

        <button type="button" className="btn btn-primary mt-5 w-full" onClick={onReserve}>
          Reservar {equipos(units)} · {usd0(total)}
          <IconArrow className="btn-arrow max-[360px]:hidden" />
        </button>
        <p className="mt-3 text-center text-xs text-ink-500">
          Permanencia mínima de 3 meses en producción. Recompra disponible desde el {dateLong(cycle.buybackFrom)}.
        </p>
      </div>
    </div>
  );
}

function Metrics() {
  const [ref, inView] = useInView<HTMLDListElement>();
  // Las cifras reales son el estado por defecto; el conteo al entrar en pantalla es solo una mejora.
  const [p, setP] = useState(1);

  useEffect(() => {
    if (!inView || prefersReducedMotion()) return;
    let raf = 0;
    const t0 = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / 1500);
      setP(k === 1 ? 1 : 1 - Math.pow(1 - k, 4));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    setP(0);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [inView]);

  const items = [
    { value: `+$${(4.5 * p).toFixed(2)}/h`, label: 'Valor comercial de producción' },
    { value: `100 – ${Math.round(100 + 60 * p)}h`, label: 'Producción mensual estimada por agente' },
    { value: `Día ${Math.max(1, Math.round(10 * p))}`, label: 'Fecha fija de pago mensual' },
    { value: `${Math.round(100 * p)}%`, label: 'Respaldo físico con Serial/IMEI' },
  ];

  return (
    <dl
      ref={ref}
      className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl border border-ice-200 bg-ice-200 lg:grid-cols-4"
    >
      {items.map((m) => (
        <div key={m.label} className="flex flex-col-reverse justify-end gap-1.5 bg-ice-50 p-5 sm:p-6">
          <dt className="text-[0.82rem] leading-snug text-ink-600 sm:text-sm">{m.label}</dt>
          <dd className="font-display text-[clamp(1.5rem,4.6vw,2.3rem)] font-semibold leading-none tracking-tight tabular-nums text-ink-950">
            {m.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}

export function Hero(props: Props) {
  const { onReserve, cycle } = props;
  const gridRef = useRef<HTMLDivElement>(null);

  // El plano técnico del fondo se ilumina alrededor del cursor.
  const onMove = (e: PointerEvent<HTMLElement>) => {
    const grid = gridRef.current;
    if (e.pointerType !== 'mouse' || !grid) return;
    const r = e.currentTarget.getBoundingClientRect();
    grid.style.setProperty('--mx', `${e.clientX - r.left}px`);
    grid.style.setProperty('--my', `${e.clientY - r.top}px`);
  };

  return (
    <section id="inicio" className="relative isolate overflow-clip" onPointerMove={onMove}>
      <div className="hero-wash" aria-hidden="true" />
      <div ref={gridRef} className="blueprint" aria-hidden="true" />

      <div className="wrap relative grid items-start gap-10 pt-26 pb-12 sm:pt-32 lg:grid-cols-[minmax(0,1.14fr)_minmax(0,0.86fr)] lg:gap-14 lg:pt-36 lg:pb-16">
        <div className="hero-copy lg:pt-6">
          <p className="eyebrow">
            <span className="live-dot" aria-hidden="true" />
            Programa de infraestructura operativa • Venezuela
          </p>
          <h1 className="h-display mt-5">
            Patrocina un equipo operativo y genera <span className="mark">$0.30&nbsp;USD</span> por cada hora trabajada
          </h1>

          <Reveal delay={60}>
            <p className="lead mt-6 max-w-[35rem]">
              Adquiere un iPhone 12 operativo por $200 USD, asígnalo bajo contrato de comodato a un agente verificado de
              nuestra red y recibe pagos mensuales directos por el alquiler de su producción.
            </p>
          </Reveal>

          <Reveal delay={140} className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
            <button id="hero-cta" type="button" className="btn btn-primary" onClick={onReserve}>
              Patrocinar un equipo ahora ($200)
              <IconArrow className="btn-arrow" />
            </button>
            <a href="#como-funciona" className="btn btn-ghost">
              Ver cómo funciona
            </a>
          </Reveal>

          <Reveal delay={220}>
            <p className="mt-8 flex flex-wrap items-center gap-x-2.5 gap-y-2 font-mono text-[0.72rem] text-ink-600">
              <span className="pill pill-ink">{closeLabel(cycle.daysLeft)}</span>
              <IconArrow width={12} height={12} />
              <span>
                Activación <strong className="font-semibold text-ink-950">{dateShort(cycle.activation)}</strong>
              </span>
              <IconArrow width={12} height={12} />
              <span>
                Primer pago <strong className="font-semibold text-ink-950">{dateShort(cycle.firstPayment)}</strong>
              </span>
            </p>
            <p className="mt-4 max-w-[35rem] text-sm text-ink-500">
              Pagos cada día 10 vía Binance (USDT), Zelle o Banesco Panamá.
            </p>
          </Reveal>
        </div>

        <Reveal delay={120}>
          <Configurator {...props} />
        </Reveal>
      </div>

      <div className="wrap relative pb-16 sm:pb-20">
        <Metrics />
      </div>
    </section>
  );
}
