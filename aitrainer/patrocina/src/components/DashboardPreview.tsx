import { useMemo, useState, type CSSProperties, type PointerEvent } from 'react';
import { cn } from '@/utils/cn';
import {
  BUYBACK_LAST_DAY,
  HOURS_MIN,
  RATE,
  UNIT_PRICE,
  dateShort,
  dayMonth,
  monthName,
  monthShort,
  type Cycle,
} from '@/lib/cycle';
import { clamp, equipos, pad2, pct, plural, sum, usd } from '@/lib/format';
import { buildDemoFleet, type DemoDevice } from '@/data/demo';
import { IconCheck, IconLock, Num, Reveal, SectionHead } from './ui';

/** A inicio de mes casi no hay producción que mostrar: la demo arranca a mitad de mes y "Hoy" lleva al día real. */
const initialDemoDay = (today: number) => (today < 12 ? 14 : today);

const LOGISTIC_LABELS = ['En preparación', 'Comodato firmado', 'Asignado'];
/** En la demo, el avance logístico del equipo nuevo depende del día simulado. */
const logisticStep = (day: number) => (day <= 4 ? 0 : day <= 11 ? 1 : 2);

/* ─────────────── Regla del día 1–20 / día 21+ ─────────────── */
function Buyback({
  day,
  requested,
  onToggle,
  payDate,
}: {
  day: number;
  requested: boolean;
  onToggle: () => void;
  payDate: string;
}) {
  if (requested) {
    return (
      <div className="mx-3 mb-3 rounded-xl bg-sand-100 px-3.5 py-2.5 text-sm text-sand-700">
        <p>Liquidación programada: el {payDate} recibes $200 más las horas de este mes.</p>
        <button type="button" className="min-h-11 font-medium underline underline-offset-4" onClick={onToggle}>
          Deshacer solicitud
        </button>
      </div>
    );
  }

  if (day <= BUYBACK_LAST_DAY) {
    const left = BUYBACK_LAST_DAY - day;
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-t border-ice-200 px-4 py-3">
        <p className="text-xs text-ink-600">
          Ventana de retiro abierta ·{' '}
          {left === 0 ? 'cierra hoy' : `cierra el día 20 (en ${left} ${plural(left, 'día', 'días')})`}
        </p>
        <button type="button" className="btn btn-ghost btn-sm" onClick={onToggle}>
          Solicitar recompra ($200)
        </button>
      </div>
    );
  }

  return (
    <div className="border-t border-ice-200 px-4 py-3">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <span className="pill pill-mint">
          <IconLock width={12} height={12} />
          Ciclo renovado automáticamente
        </span>
        <button type="button" className="btn btn-ghost btn-sm" disabled>
          <IconLock width={14} height={14} />
          Recompra ($200)
        </button>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-ink-600">
        A partir del día 21 el equipo queda asignado al siguiente ciclo operativo. Tu próximo cobro será el día 10 y
        podrás gestionar la recompra del 1 al 20 del próximo mes.
      </p>
    </div>
  );
}

/* ─────────────── Tarjeta de equipo: estado, activo, progreso, acumulado ─────────────── */
function DeviceCard({
  d,
  day,
  hours,
  selected,
  onSelect,
  requested,
  onToggle,
  payDate,
  activationDate,
}: {
  d: DemoDevice;
  day: number;
  hours: number;
  selected: boolean;
  onSelect: () => void;
  requested: boolean;
  onToggle: () => void;
  payDate: string;
  activationDate: string;
}) {
  const producing = d.estado_logistico === 'en_produccion';

  return (
    <li className={cn('device', !selected && 'max-lg:hidden')} data-selected={selected}>
      <button
        type="button"
        className="block w-full rounded-[1.1rem] p-4 text-left"
        onClick={onSelect}
        aria-pressed={selected}
      >
        <span className="flex items-center justify-between gap-3">
          <span className="font-mono text-xs font-medium text-ink-950">{d.codigo_equipo}</span>
          {!producing ? (
            <span className="pill">{LOGISTIC_LABELS[logisticStep(day)]}</span>
          ) : requested ? (
            <span className="pill pill-sand">Liquidación programada</span>
          ) : (
            <span className="pill pill-mint">
              <i className="dot" />
              Produciendo
            </span>
          )}
        </span>
        <span className="mt-1.5 block text-sm text-ink-600">
          iPhone 12 · IMEI {d.imei} · Agente {d.agente_alias}
        </span>

        {producing ? (
          <>
            <span className="mt-4 flex items-baseline justify-between gap-3">
              <span className="text-sm text-ink-700">
                <strong className="font-display text-lg font-semibold tabular-nums text-ink-950">
                  {hours.toFixed(1)}
                </strong>{' '}
                / {HOURS_MIN} h mínimas
              </span>
              <span className="font-mono text-sm font-semibold tabular-nums text-mint-700">
                {usd(hours * d.tarifa_hora)}
              </span>
            </span>
            <span className="meter mt-2 block">
              <i style={{ transform: `scaleX(${Math.min(1, hours / HOURS_MIN)})` }} />
            </span>
            <span className="mt-2 flex justify-between gap-3 text-xs text-ink-500">
              <span>
                {hours >= HOURS_MIN
                  ? 'Meta mínima cumplida'
                  : `Faltan ${(HOURS_MIN - hours).toFixed(1)} h para la meta`}
              </span>
              <span className="text-right">A cobrar el {payDate}</span>
            </span>
          </>
        ) : (
          <span className="mt-3 block text-sm text-ink-600">
            Entra en producción el {activationDate}. Selecciónalo para ver su seguimiento logístico.
          </span>
        )}
      </button>

      {producing && <Buyback day={day} requested={requested} onToggle={onToggle} payDate={payDate} />}
    </li>
  );
}

/* ─────────────── Producción diaria ─────────────── */
function Chart({ d, day, monthAbbr }: { d: DemoDevice; day: number; monthAbbr: string }) {
  const [pick, setPick] = useState<number | null>(null);
  const n = d.horas_diarias.length;
  // Sin selección, el foco es el último día con horas aprobadas.
  let lastProductive = day - 1;
  while (lastProductive > 0 && d.horas_diarias[lastProductive] === 0) lastProductive -= 1;
  const focus = pick !== null && pick < day ? pick : lastProductive;
  const focusHours = d.horas_diarias[focus] ?? 0;
  const peak = Math.max(...d.horas_diarias, 1);

  const toDate = d.horas_diarias.slice(0, day);
  const monthHours = sum(toDate);
  const activeDays = toDate.filter((h) => h > 0).length;

  const recent: number[] = [];
  for (let i = day - 1; i >= 0 && recent.length < 5; i--) recent.push(i);

  const pickAt = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const i = clamp(Math.floor(((e.clientX - r.left) / r.width) * n), 0, n - 1);
    setPick(i < day ? i : null);
  };

  return (
    <div>
      <p className="font-mono text-[0.7rem] font-medium uppercase tracking-[0.1em] text-ink-500">
        Producción diaria · {d.codigo_equipo}
      </p>
      <p className="mt-1.5 text-sm text-ink-700">
        <strong className="font-semibold text-ink-950">
          {pad2(focus + 1)} {monthAbbr}:
        </strong>{' '}
        {focusHours > 0 ? (
          <>
            {focusHours.toFixed(1)} h aprobadas{' '}
            <span className="font-mono font-semibold text-mint-700">+{usd(focusHours * RATE)}</span>
          </>
        ) : (
          'día de descanso, sin horas registradas'
        )}
      </p>

      <div
        className="chart mt-5"
        role="img"
        aria-label={`Horas aprobadas por día del equipo ${d.codigo_equipo} hasta el día ${day}`}
        onPointerMove={pickAt}
        onPointerDown={pickAt}
        onPointerLeave={(e) => {
          if (e.pointerType === 'mouse') setPick(null);
        }}
      >
        {d.horas_diarias.map((h, i) => (
          <span
            key={i}
            className="chart__col"
            data-done={i < day}
            data-focus={i === focus}
            style={{ '--h': i < day ? h / peak : 0 } as CSSProperties}
          />
        ))}
      </div>
      <div className="relative mt-2 h-4 font-mono text-[0.62rem] text-ink-500" aria-hidden="true">
        {[1, 10, 20, n].map((label) => (
          <span key={label} className="absolute -translate-x-1/2" style={{ left: `${((label - 0.5) / n) * 100}%` }}>
            {pad2(label)}
          </span>
        ))}
      </div>

      <dl className="mt-4 grid grid-cols-3 gap-px overflow-hidden rounded-2xl border border-ice-200 bg-ice-200">
        {[
          ['Horas del mes', `${monthHours.toFixed(1)} h`],
          ['Promedio diario', `${(activeDays ? monthHours / activeDays : 0).toFixed(1)} h`],
          ['Acumulado', usd(monthHours * RATE)],
        ].map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse justify-end gap-1 bg-ice-50 px-3 py-3">
            <dt className="text-xs leading-snug text-ink-600">{label}</dt>
            <dd className="font-display text-lg font-semibold leading-none tracking-tight tabular-nums text-ink-950">
              {value}
            </dd>
          </div>
        ))}
      </dl>

      <ul className="mt-4 divide-y divide-ice-200 border-t border-ice-200">
        {recent.map((i) => (
          <li key={i} className="flex items-center justify-between gap-3 py-2.5 text-sm">
            <span className="w-14 font-mono text-xs text-ink-600">
              {pad2(i + 1)} {monthAbbr}
            </span>
            {d.horas_diarias[i] > 0 ? (
              <>
                <span className="flex-1 text-ink-700">{d.horas_diarias[i].toFixed(1)} h aprobadas</span>
                <span className="font-mono text-xs font-semibold tabular-nums text-mint-700">
                  +{usd(d.horas_diarias[i] * RATE)}
                </span>
              </>
            ) : (
              <>
                <span className="flex-1 text-ink-500">Día de descanso</span>
                <span className="font-mono text-xs text-ink-500">—</span>
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ─────────────── Seguimiento logístico (equipo nuevo) ─────────────── */
function Tracker({ d, day, activationDate }: { d: DemoDevice; day: number; activationDate: string }) {
  const current = logisticStep(day);
  const steps = [
    {
      title: 'En preparación',
      body: 'Equipo adquirido, cuenta corporativa bloqueada y herramientas de trabajo instaladas.',
    },
    { title: 'Contrato de comodato firmado', body: 'Agente verificado con cédula y huella.' },
    { title: 'Asignado', body: `Equipo en manos del agente · IMEI ${d.imei} registrado.` },
    { title: 'En producción', body: `Se activa automáticamente el ${activationDate}.` },
  ];

  return (
    <div>
      <p className="font-mono text-[0.7rem] font-medium uppercase tracking-[0.1em] text-ink-500">
        Seguimiento logístico · {d.codigo_equipo}
      </p>
      <p className="mt-1.5 text-sm text-ink-700">
        Mientras llega el día 1, cada avance del equipo queda registrado aquí.
      </p>
      <ol className="mt-5">
        {steps.map((s, i) => {
          const state = i < current ? 'done' : i === current ? 'current' : 'pending';
          return (
            <li key={s.title} className="track" data-state={state}>
              <span className="track__dot" aria-hidden="true">
                {state === 'done' && <IconCheck width={14} height={14} strokeWidth={3} />}
              </span>
              <div>
                <p className={cn('font-medium leading-snug', state === 'pending' ? 'text-ink-600' : 'text-ink-950')}>
                  {s.title}
                  <span className="sr-only">
                    {state === 'done' ? ' (completado)' : state === 'current' ? ' (en curso)' : ' (pendiente)'}
                  </span>
                </p>
                <p className="mt-0.5 text-sm text-ink-600">{s.body}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

/* ─────────────── Sección ─────────────── */
export function DashboardPreview({ cycle }: { cycle: Cycle }) {
  const fleet = useMemo(() => buildDemoFleet(cycle.lastDay, cycle.firstWeekday), [cycle.lastDay, cycle.firstWeekday]);
  const [day, setDay] = useState(() => initialDemoDay(cycle.day));
  const [selectedId, setSelectedId] = useState(fleet[0].equipo_id);
  const [buyback, setBuyback] = useState<string[]>([]);

  const month = monthName(cycle.today);
  const monthAbbr = monthShort(cycle.today);
  const payDate = dayMonth(cycle.nextPayDay);
  const activationDate = dayMonth(cycle.activation);

  const producing = fleet.filter((d) => d.estado_logistico === 'en_produccion');
  const hoursOf = (d: DemoDevice) => sum(d.horas_diarias.slice(0, day));
  const totalHours = sum(producing.map(hoursOf));
  const earned = totalHours * RATE;
  const monthlyPct = (earned / (producing.length * UNIT_PRICE)) * 100;
  const projectedPct = (monthlyPct / day) * cycle.lastDay;
  const windowOpen = day <= BUYBACK_LAST_DAY;
  const selected = fleet.find((d) => d.equipo_id === selectedId) ?? fleet[0];

  const toggleBuyback = (id: string) =>
    setBuyback((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]));

  const kpis = [
    {
      label: 'Capital activo en hardware',
      value: <Num value={fleet.length * UNIT_PRICE} format={usd} />,
      sub: `${fleet.length} iPhone 12`,
    },
    {
      label: 'Generado este mes',
      value: <Num value={earned} format={usd} />,
      sub: `${totalHours.toFixed(1)} h aprobadas × $0.30`,
    },
    {
      label: 'Retorno mensual actual',
      value: <Num value={monthlyPct} format={pct} />,
      sub: `Proyección al cierre: ${pct(projectedPct)}`,
    },
    {
      label: `Próximo depósito · ${dateShort(cycle.nextPayDay)}`,
      value: <Num value={earned + buyback.length * UNIT_PRICE} format={usd} />,
      sub: buyback.length ? `Incluye recompra de ${equipos(buyback.length)}` : 'Estado: acumulando',
    },
  ];

  return (
    <section id="panel" className="section">
      <div className="wrap">
        <SectionHead eyebrow="Tu panel" title="Audita cada hora, cada equipo y cada pago">
          Cada equipo patrocinado muestra su estado, su IMEI, el avance del mes y lo acumulado para el día 10. Mueve el
          día del mes y mira cómo responde el panel.
        </SectionHead>

        <Reveal className="card mt-10 overflow-hidden">
          {/* Barra de ventana */}
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-ice-200 bg-white/70 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-3">
              <span className="flex gap-1.5" aria-hidden="true">
                <i className="size-2.5 rounded-full bg-ice-300" />
                <i className="size-2.5 rounded-full bg-ice-300" />
                <i className="size-2.5 rounded-full bg-ice-300" />
              </span>
              <p className="font-mono text-xs text-ink-600">Panel del patrocinador · {month}</p>
            </div>
            <span className="pill pill-sand">Demo interactiva · datos de ejemplo</span>
          </div>

          {/* Simulador de día */}
          <div className="flex flex-col gap-2 border-b border-ice-200 px-4 py-4 sm:px-6 md:flex-row md:items-center md:gap-5">
            <label htmlFor="demo-day" className="flex shrink-0 items-center gap-2 text-sm font-medium text-ink-700">
              Simular día del mes
              <span className="inline-flex min-w-9 justify-center rounded-md bg-ink-950 px-1.5 py-0.5 font-mono text-xs text-white tabular-nums">
                {pad2(day)}
              </span>
            </label>
            <input
              id="demo-day"
              type="range"
              className="range md:flex-1"
              min={1}
              max={cycle.lastDay}
              value={day}
              onChange={(e) => setDay(Number(e.target.value))}
              style={{ '--fill': `${((day - 1) / (cycle.lastDay - 1)) * 100}%` } as CSSProperties}
              aria-valuetext={`Día ${day} de ${month}`}
            />
            <div className="flex shrink-0 items-center justify-between gap-3">
              <span className={cn('pill', windowOpen ? 'pill-mint' : 'pill-sand')}>
                {windowOpen ? 'Ventana de recompra abierta' : 'Ciclo renovado · recompra cerrada'}
              </span>
              <button
                type="button"
                className="min-h-11 px-1 text-sm font-medium text-azure-700 underline underline-offset-4 disabled:text-ink-400 disabled:no-underline"
                onClick={() => setDay(cycle.day)}
                disabled={day === cycle.day}
              >
                Hoy (día {cycle.day})
              </button>
            </div>
          </div>

          {/* Indicadores */}
          <dl className="grid grid-cols-2 gap-px border-b border-ice-200 bg-ice-200 lg:grid-cols-4">
            {kpis.map((k) => (
              <div key={k.label} className="bg-white p-4 sm:p-6">
                <dt className="text-xs text-ink-600 sm:text-sm">{k.label}</dt>
                <dd className="mt-2 font-display text-[clamp(1.3rem,4.4vw,1.9rem)] font-semibold leading-none tracking-tight text-ink-950">
                  {k.value}
                </dd>
                <dd className="mt-2 text-xs text-ink-500">{k.sub}</dd>
              </div>
            ))}
          </dl>

          {/* Equipos + detalle */}
          <div className="grid bg-ice-50/70 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
            <div className="p-4 sm:p-6 lg:border-r lg:border-ice-200">
              <div className="mb-3 flex gap-2 lg:hidden" role="group" aria-label="Elegir equipo">
                {fleet.map((d) => {
                  const on = d.equipo_id === selected.equipo_id;
                  return (
                    <button
                      key={d.equipo_id}
                      type="button"
                      aria-pressed={on}
                      onClick={() => setSelectedId(d.equipo_id)}
                      className={cn(
                        'min-h-11 flex-1 rounded-xl px-2 font-mono text-xs font-medium transition-colors',
                        on ? 'bg-ink-950 text-white' : 'bg-white text-ink-700 inset-ring inset-ring-ice-300',
                      )}
                    >
                      {d.codigo_equipo.replace('BYP-', '')}
                    </button>
                  );
                })}
              </div>
              <ul className="grid gap-3">
                {fleet.map((d) => (
                  <DeviceCard
                    key={d.equipo_id}
                    d={d}
                    day={day}
                    hours={hoursOf(d)}
                    selected={d.equipo_id === selected.equipo_id}
                    onSelect={() => setSelectedId(d.equipo_id)}
                    requested={buyback.includes(d.equipo_id)}
                    onToggle={() => toggleBuyback(d.equipo_id)}
                    payDate={payDate}
                    activationDate={activationDate}
                  />
                ))}
              </ul>
            </div>

            <div className="border-t border-ice-200 bg-white p-4 sm:p-6 lg:border-t-0">
              {selected.estado_logistico === 'en_produccion' ? (
                <Chart key={selected.equipo_id} d={selected} day={day} monthAbbr={monthAbbr} />
              ) : (
                <Tracker d={selected} day={day} activationDate={activationDate} />
              )}
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
