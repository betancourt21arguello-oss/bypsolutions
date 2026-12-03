import { useState, type CSSProperties } from 'react';
import { cn } from '@/utils/cn';
import { HOURS_MAX, HOURS_MIN, HOURS_STD, RATE, UNIT_PRICE } from '@/lib/cycle';
import { equipos, pct, usd, usd0 } from '@/lib/format';
import { IconArrow, Num, Reveal, SectionHead, Stepper } from './ui';

const SCENARIOS = [
  { name: 'Meta Mínima Exigida', short: 'Mínima', hours: HOURS_MIN },
  { name: 'Producción Estándar', short: 'Estándar', hours: HOURS_STD },
  { name: 'Alto Rendimiento', short: 'Alta', hours: HOURS_MAX },
];
const PERIODS = [3, 6, 12];

export function Simulator({
  units,
  setUnits,
  onReserve,
}: {
  units: number;
  setUnits: (n: number) => void;
  onReserve: () => void;
}) {
  const [hours, setHours] = useState(HOURS_STD);
  const [months, setMonths] = useState(3);

  const monthly = hours * RATE * units;
  const monthlyPct = ((hours * RATE) / UNIT_PRICE) * 100;
  const total = monthly * months;
  const totalPct = monthlyPct * months;
  const fill = ((hours - HOURS_MIN) / (HOURS_MAX - HOURS_MIN)) * 100;
  // El contrato de comodato equipara 100 h al mes con un promedio de 25 h semanales.
  const weekly = Math.round((hours / 4) * 10) / 10;

  return (
    <section id="simulador" className="section">
      <div className="wrap">
        <SectionHead eyebrow="Simulador de rendimiento" title="Proyección de ingresos por cada equipo ($200)">
          Mueve las horas validadas y el tamaño de tu flota. La cuenta es siempre la misma: horas × $0.30 × equipos.
        </SectionHead>

        <Reveal className="card mt-10 grid gap-7 p-5 sm:p-7 lg:grid-cols-2 lg:gap-10">
          {/* Controles */}
          <div className="flex flex-col justify-between gap-6">
            <div>
              <div className="flex items-end justify-between gap-4">
                <label htmlFor="sim-hours" className="text-sm font-medium text-ink-700">
                  Horas validadas al mes
                </label>
                <p className="font-display text-4xl font-semibold leading-none tracking-tight tabular-nums">
                  {hours}
                  <span className="ml-1 text-lg font-medium text-ink-500">h</span>
                </p>
              </div>
              <input
                id="sim-hours"
                type="range"
                className="range mt-2"
                min={HOURS_MIN}
                max={HOURS_MAX}
                step={5}
                value={hours}
                onChange={(e) => setHours(Number(e.target.value))}
                style={{ '--fill': `${fill}%` } as CSSProperties}
                aria-valuetext={`${hours} horas validadas al mes`}
              />
              <div className="grid grid-cols-3 font-mono text-[0.7rem] text-ink-600">
                {SCENARIOS.map((s, i) => (
                  <button
                    key={s.hours}
                    type="button"
                    onClick={() => setHours(s.hours)}
                    className={cn(
                      'min-h-11 py-1 leading-tight transition-colors hover:text-azure-700',
                      i === 0 && 'text-left',
                      i === 1 && 'text-center',
                      i === 2 && 'text-right',
                      hours === s.hours && 'font-semibold text-azure-700',
                    )}
                  >
                    {s.hours} h<span className="block">{s.short}</span>
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-ink-500">
                Equivale a un promedio de {weekly} h semanales de trabajo del agente.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between gap-4 border-t border-ice-200 pt-5">
                <p id="sim-period" className="text-sm font-medium text-ink-700">
                  Meses acumulados
                </p>
                <div className="segmented" role="group" aria-labelledby="sim-period">
                  {PERIODS.map((m) => (
                    <button key={m} type="button" aria-pressed={months === m} onClick={() => setMonths(m)}>
                      {m}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between gap-4 border-t border-ice-200 pt-5">
                <div>
                  <p className="text-sm font-medium text-ink-700">Equipos patrocinados</p>
                  <p className="text-xs text-ink-500 tabular-nums">{usd0(units * UNIT_PRICE)} USD en hardware</p>
                </div>
                <Stepper value={units} onChange={setUnits} />
              </div>
            </div>
          </div>

          {/* Resultado */}
          <div className="flex flex-col rounded-3xl bg-ice-100 p-5 sm:p-7">
            <p className="font-mono text-[0.7rem] uppercase tracking-[0.1em] text-ink-600">
              {hours} h × $0.30 × {equipos(units)}
            </p>
            <p className="mt-3 font-display text-[clamp(2.75rem,8vw,4rem)] font-semibold leading-none tracking-tight text-ink-950">
              <Num value={monthly} format={usd} />
            </p>
            <p className="mt-2 text-sm text-ink-600">Pago mensual proyectado</p>

            <dl className="mt-6 grid grid-cols-2 gap-4 border-t border-ice-300 pt-5">
              <div className="flex flex-col-reverse justify-end gap-1.5">
                <dt className="text-sm text-ink-600">Retorno mensual</dt>
                <dd className="font-display text-2xl font-semibold leading-none tracking-tight">
                  <Num value={monthlyPct} format={pct} />
                </dd>
              </div>
              <div className="flex flex-col-reverse justify-end gap-1.5">
                <dt className="text-sm text-ink-600">
                  Acumulado en {months} meses{' '}
                  <span className="font-medium whitespace-nowrap text-mint-700">(+{pct(totalPct)})</span>
                </dt>
                <dd className="font-display text-2xl font-semibold leading-none tracking-tight">
                  <Num value={total} format={usd} />
                </dd>
              </div>
            </dl>

            <div className="mt-7 flex flex-1 items-end">
              <button type="button" className="btn btn-primary w-full" onClick={onReserve}>
                Reservar {equipos(units)} · {usd0(units * UNIT_PRICE)}
                <IconArrow className="btn-arrow max-sm:hidden" />
              </button>
            </div>
          </div>
        </Reveal>

        {/* Tabla comparativa (por equipo) */}
        <Reveal delay={80} className="card mt-5 overflow-hidden">
          <table className="sim-table">
            <caption className="sr-only">Escenarios de producción por cada equipo de $200</caption>
            <thead>
              <tr>
                <th scope="col">Escenario de producción</th>
                <th scope="col">Horas validadas / mes</th>
                <th scope="col">Pago mensual ($0.30/h)</th>
                <th scope="col">Retorno mensual (%)</th>
                <th scope="col">Retorno acumulado (3 meses)</th>
              </tr>
            </thead>
            <tbody>
              {SCENARIOS.map((s) => {
                const pay = s.hours * RATE;
                const m = (pay / UNIT_PRICE) * 100;
                return (
                  <tr key={s.hours} data-active={hours === s.hours} onClick={() => setHours(s.hours)}>
                    <th scope="row">
                      <button
                        type="button"
                        className="text-left font-display text-[1.05rem] font-semibold tracking-tight"
                        aria-pressed={hours === s.hours}
                      >
                        {s.name}
                      </button>
                      <span className="meter mt-2 block max-w-44" aria-hidden="true">
                        <i style={{ transform: `scaleX(${s.hours / HOURS_MAX})` }} />
                      </span>
                    </th>
                    <td data-label="Horas / mes" className="text-ink-700">
                      {s.hours} horas
                    </td>
                    <td data-label="Pago mensual" className="font-medium text-ink-950">
                      {usd(pay)} USD
                    </td>
                    <td data-label="Retorno mensual" className="text-ink-700">
                      {pct(m)}
                    </td>
                    <td data-label="Acumulado 3 meses" className="font-medium text-ink-950">
                      {usd(pay * 3)} USD <span className="whitespace-nowrap text-mint-700">(+{pct(m * 3)})</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="border-t border-ice-200 px-5 py-4 text-sm text-ink-600 sm:px-6">
            Los pagos se calculan sobre horas validadas por control de calidad. Si posees 5 equipos patrocinados en
            producción estándar, tu ingreso mensual proyectado es de $195.00 USD.
          </p>
        </Reveal>

        <p className="mt-4 max-w-3xl text-xs text-ink-500">
          Cifras referenciales. El canon es variable y depende de las horas efectivamente validadas cada mes; no
          constituye una renta fija garantizada.
        </p>
      </div>
    </section>
  );
}
