import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { cn } from '@/utils/cn';
import { UNIT_PRICE, dateLong, dateShort, dayMonth, type Cycle } from '@/lib/cycle';
import { equipos, usd0 } from '@/lib/format';
import { PAY_METHODS, PLATFORM_CONNECTED, submitReservation, type PayMethod, type Reservation } from '@/lib/platform';
import { AGREEMENT } from '@/data/agreement';
import { IconArrow, IconCheck, IconClose, Stepper } from './ui';

/* ─────────────── Diálogo nativo: foco atrapado, Esc y fondo inerte sin librerías ─────────────── */
function Sheet({
  open,
  onClose,
  labelledBy,
  children,
}: {
  open: boolean;
  onClose: () => void;
  labelledBy: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    const root = document.documentElement;
    if (open) {
      if (!dialog.open) dialog.showModal();
      root.classList.add('is-locked');
    } else {
      if (dialog.open) dialog.close();
      root.classList.remove('is-locked');
    }
    return () => root.classList.remove('is-locked');
  }, [open]);

  return (
    <dialog
      ref={ref}
      className="sheet"
      aria-labelledby={labelledBy}
      onClose={onClose}
      onClick={(e) => {
        // Un clic directo sobre <dialog> solo ocurre en el fondo oscurecido.
        if (e.target === e.currentTarget) e.currentTarget.close();
      }}
    >
      {children}
    </dialog>
  );
}

function CloseButton() {
  return (
    <form method="dialog" className="-mr-2 -mt-1 shrink-0">
      <button className="icon-btn" aria-label="Cerrar">
        <IconClose />
      </button>
    </form>
  );
}

export function AgreementText() {
  return (
    <div className="mt-3 grid gap-3 text-sm leading-relaxed text-ink-700">
      <p>{AGREEMENT.intro}</p>
      {AGREEMENT.clauses.map((c) => (
        <p key={c.title}>
          <strong className="font-semibold text-ink-950">{c.title}:</strong> {c.body}
        </p>
      ))}
    </div>
  );
}

export function TermsDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Sheet open={open} onClose={onClose} labelledBy="terms-title">
      <header className="flex items-start justify-between gap-4 border-b border-ice-200 px-5 py-4 sm:px-7">
        <h2 id="terms-title" className="text-lg font-semibold leading-snug tracking-tight">
          {AGREEMENT.title}
        </h2>
        <CloseButton />
      </header>
      <div className="sheet__body" tabIndex={0} role="region" aria-label="Texto del acuerdo">
        <AgreementText />
      </div>
    </Sheet>
  );
}

/* ─────────────── Checkout express: cuenta → acuerdo → pago ─────────────── */
const STEPS = ['Cuenta', 'Acuerdo', 'Pago'];

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-ink-500">{label}</dt>
      <dd className="text-sm font-medium tabular-nums text-ink-950">{value}</dd>
    </div>
  );
}

function Flow({
  units,
  setUnits,
  cycle,
  onDone,
}: {
  units: number;
  setUnits: (n: number) => void;
  cycle: Cycle;
  onDone: () => void;
}) {
  const id = useId();
  const heading = useRef<HTMLHeadingElement>(null);
  const [step, setStep] = useState(0);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [tried, setTried] = useState(false);
  const [googleNote, setGoogleNote] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [method, setMethod] = useState<PayMethod>('binance_pay');
  const [reservation, setReservation] = useState<Reservation | null>(null);

  const total = units * UNIT_PRICE;
  const emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
  const passOk = password.length >= 8;

  // Al cambiar de paso, el foco pasa al título del paso nuevo.
  useEffect(() => {
    if (step > 0) heading.current?.focus();
  }, [step]);

  const submitAccount = (e: FormEvent) => {
    e.preventDefault();
    setTried(true);
    if (emailOk && passOk) setStep(1);
  };
  const submitTerms = (e: FormEvent) => {
    e.preventDefault();
    if (accepted) setStep(2);
  };
  const submitPayment = (e: FormEvent) => {
    e.preventDefault();
    setReservation(submitReservation({ email: email.trim(), units, total, method }));
    setPassword('');
    setStep(3);
    onDone();
  };

  return (
    <>
      <header className="flex items-start justify-between gap-4 border-b border-ice-200 px-5 pt-5 pb-4 sm:px-7">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 id="checkout-title" className="text-xl font-semibold tracking-tight">
              Reserva tu flota
            </h2>
            {!PLATFORM_CONNECTED && <span className="pill pill-sand">Vista previa</span>}
          </div>
          {step < 3 && (
            <ol className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
              {STEPS.map((label, i) => (
                <li
                  key={label}
                  className={cn('prog', i <= step && 'is-on')}
                  aria-current={i === step ? 'step' : undefined}
                >
                  {label}
                </li>
              ))}
            </ol>
          )}
        </div>
        <CloseButton />
      </header>

      {step === 0 && (
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={submitAccount} noValidate>
          <div className="sheet__body">
            <div className="rounded-2xl border border-ice-200 bg-white p-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="font-medium">iPhone 12 operativo</p>
                  <p className="text-sm text-ink-600">$200 USD por equipo</p>
                </div>
                <Stepper value={units} onChange={setUnits} />
              </div>
              <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-ice-200 pt-4">
                <Fact label="Aporte total" value={`${usd0(total)} USD`} />
                <Fact label="Activación" value={dateShort(cycle.activation)} />
                <Fact label="Primer pago" value={dateShort(cycle.firstPayment)} />
              </dl>
            </div>

            <div className="mt-5 grid gap-4">
              <div className="grid gap-1.5">
                <label htmlFor={`${id}-email`} className="text-sm font-medium">
                  Correo electrónico
                </label>
                <input
                  id={`${id}-email`}
                  className="field"
                  type="email"
                  name="email"
                  autoComplete="email"
                  inputMode="email"
                  placeholder="nombre@correo.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  aria-invalid={tried && !emailOk}
                  aria-describedby={tried && !emailOk ? `${id}-email-err` : undefined}
                />
                {tried && !emailOk && (
                  <p id={`${id}-email-err`} className="text-sm text-danger">
                    Escribe un correo válido, por ejemplo nombre@correo.com.
                  </p>
                )}
              </div>
              <div className="grid gap-1.5">
                <label htmlFor={`${id}-pass`} className="text-sm font-medium">
                  Crea una contraseña
                </label>
                <input
                  id={`${id}-pass`}
                  className="field"
                  type="password"
                  name="new-password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  aria-invalid={tried && !passOk}
                  aria-describedby={`${id}-pass-hint`}
                />
                <p id={`${id}-pass-hint`} className={cn('text-sm', tried && !passOk ? 'text-danger' : 'text-ink-500')}>
                  {tried && !passOk ? 'La contraseña necesita al menos 8 caracteres.' : 'Mínimo 8 caracteres.'}
                </p>
              </div>
            </div>

            <div className="my-5 flex items-center gap-3 text-xs text-ink-500">
              <span className="h-px flex-1 bg-ice-200" />o<span className="h-px flex-1 bg-ice-200" />
            </div>
            <button type="button" className="btn btn-ghost w-full" onClick={() => setGoogleNote(true)}>
              Continuar con Google
            </button>
            {googleNote && (
              <p role="status" className="mt-2.5 rounded-xl bg-sand-100 px-3.5 py-2.5 text-sm text-sand-700">
                El acceso con Google se activa al conectar Supabase Auth. En esta vista previa, continúa con tu correo.
              </p>
            )}
          </div>
          <div className="sheet__foot">
            <button type="submit" className="btn btn-primary w-full">
              Continuar
              <IconArrow className="btn-arrow" />
            </button>
          </div>
        </form>
      )}

      {step === 1 && (
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={submitTerms}>
          <div className="sheet__body" tabIndex={0} role="region" aria-label="Texto del acuerdo">
            <h3 ref={heading} tabIndex={-1} className="text-lg font-semibold leading-snug tracking-tight outline-none">
              Acuerdo de Arrendamiento Operativo de Activos
            </h3>
            <AgreementText />
          </div>
          <div className="sheet__foot">
            <label className="flex w-full items-start gap-3 text-sm text-ink-700">
              <input
                type="checkbox"
                className="check"
                checked={accepted}
                onChange={(e) => setAccepted(e.target.checked)}
              />
              <span>
                He leído y acepto los Términos y Condiciones del Acuerdo de Arrendamiento Operativo de Activos.
              </span>
            </label>
            <button type="button" className="btn btn-ghost" onClick={() => setStep(0)}>
              Atrás
            </button>
            <button type="submit" className="btn btn-primary flex-1" disabled={!accepted}>
              Aceptar y continuar
            </button>
          </div>
        </form>
      )}

      {step === 2 && (
        <form className="flex min-h-0 flex-1 flex-col" onSubmit={submitPayment}>
          <div className="sheet__body">
            <fieldset>
              <legend>
                <h3 ref={heading} tabIndex={-1} className="text-lg font-semibold tracking-tight outline-none">
                  Elige tu método de pago
                </h3>
              </legend>
              <div className="mt-3 grid gap-2.5">
                {PAY_METHODS.map((m) => (
                  <label key={m.id} className="pay-option">
                    <input
                      type="radio"
                      name="method"
                      value={m.id}
                      className="sr-only"
                      checked={method === m.id}
                      onChange={() => setMethod(m.id)}
                    />
                    <span className="pay-radio" aria-hidden="true" />
                    <span>
                      <span className="block font-medium leading-snug">{m.name}</span>
                      <span className="block text-sm text-ink-600">{m.detail}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <dl className="mt-5 divide-y divide-ice-200 rounded-2xl border border-ice-200 bg-white px-4 text-sm">
              {[
                ['Flota', `${equipos(units)} · iPhone 12`],
                ['Activación', dateLong(cycle.activation)],
                ['Primer pago', dateLong(cycle.firstPayment)],
                ['Aporte total', `${usd0(total)} USD`],
              ].map(([k, v]) => (
                <div key={k} className="flex items-baseline justify-between gap-4 py-3">
                  <dt className="text-ink-600">{k}</dt>
                  <dd className="text-right font-medium tabular-nums text-ink-950">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="sheet__foot">
            <button type="button" className="btn btn-ghost" onClick={() => setStep(1)}>
              Atrás
            </button>
            <button type="submit" className="btn btn-primary flex-1">
              Confirmar reserva · {usd0(total)}
            </button>
          </div>
        </form>
      )}

      {step === 3 && reservation && (
        <>
          <div className="sheet__body">
            <span className="done-badge">
              <IconCheck width={24} height={24} strokeWidth={2.5} />
            </span>
            <h3 ref={heading} tabIndex={-1} className="mt-4 text-2xl font-semibold tracking-tight outline-none">
              Reserva {reservation.ref} lista
            </h3>
            <p className="mt-1.5 text-ink-600">
              {equipos(reservation.units)} iPhone 12 · {usd0(reservation.total)} USD ·{' '}
              {PAY_METHODS.find((m) => m.id === reservation.method)?.name}
            </p>

            <ol className="mt-5">
              {[
                ['Hoy', 'Tu cupo queda bloqueado para el próximo ciclo de producción.'],
                [
                  `Antes del ${dayMonth(cycle.activation)}`,
                  'Compra, setup, registro de Serial/IMEI y asignación bajo comodato.',
                ],
                [dateLong(cycle.activation), 'Tu equipo entra en producción.'],
                [dateLong(cycle.firstPayment), 'Primer pago por las horas validadas.'],
              ].map(([when, what], i) => (
                <li key={when} className="track" data-state={i === 0 ? 'done' : 'pending'}>
                  <span className="track__dot" aria-hidden="true">
                    {i === 0 && <IconCheck width={14} height={14} strokeWidth={3} />}
                  </span>
                  <div>
                    <p className="font-medium leading-snug text-ink-950">{when}</p>
                    <p className="mt-0.5 text-sm text-ink-600">{what}</p>
                  </div>
                </li>
              ))}
            </ol>

            {!PLATFORM_CONNECTED && (
              <p className="mt-5 rounded-xl bg-sand-100 px-3.5 py-3 text-sm leading-relaxed text-sand-700">
                <strong className="font-semibold">Vista previa:</strong> esta reserva se guardó solo en este navegador;
                no se creó ninguna cuenta ni se cobró nada. Al conectar la plataforma, aquí aparecerán los datos de pago
                y la carga del comprobante.
              </p>
            )}
          </div>
          <div className="sheet__foot">
            <form method="dialog" className="w-full">
              <button className="btn btn-primary w-full">Entendido</button>
            </form>
          </div>
        </>
      )}
    </>
  );
}

export function Checkout({
  open,
  onClose,
  units,
  setUnits,
  cycle,
}: {
  open: boolean;
  onClose: () => void;
  units: number;
  setUnits: (n: number) => void;
  cycle: Cycle;
}) {
  const [session, setSession] = useState(0);
  const [done, setDone] = useState(false);

  // Tras completar una reserva, al cerrar se reinicia el flujo para la próxima vez.
  const handleClose = () => {
    onClose();
    if (done) {
      setDone(false);
      setSession((s) => s + 1);
    }
  };

  return (
    <Sheet open={open} onClose={handleClose} labelledBy="checkout-title">
      <Flow key={session} units={units} setUnits={setUnits} cycle={cycle} onDone={() => setDone(true)} />
    </Sheet>
  );
}
