import type { ReactNode } from 'react';
import { BUYBACK_LAST_DAY, PAY_DAY, type Cycle } from '@/lib/cycle';
import { trackPointer } from '@/lib/hooks';
import { Reveal, SectionHead } from './ui';

/* ─────────────── Ilustraciones (dibujadas en CSS/SVG) ─────────────── */

function AssetTag() {
  return (
    <div className="asset-tag">
      <div className="flex items-center justify-between font-mono text-[0.6rem] font-medium uppercase tracking-[0.14em] text-ink-500">
        <span>Activo patrocinado</span>
        <span>ByP Fleet</span>
      </div>
      <p className="mt-1.5 font-display text-[1.35rem] font-semibold leading-tight tracking-tight">BYP-IP12-001</p>
      <div className="scan mt-3 rounded-sm">
        <div className="barcode" />
      </div>
      <dl className="mt-3 grid grid-cols-2 gap-x-4 font-mono text-[0.66rem] leading-snug">
        <div>
          <dt className="text-ink-500">IMEI</dt>
          <dd className="text-ink-950">•••••••••••4829</dd>
        </div>
        <div>
          <dt className="text-ink-500">Serial</dt>
          <dd className="text-ink-950">••••••••7QK2</dd>
        </div>
      </dl>
    </div>
  );
}

function Contract() {
  return (
    <div className="paper">
      <div className="flex items-center justify-between gap-3">
        <p className="font-mono text-[0.6rem] font-medium uppercase tracking-[0.14em] text-ink-500">
          Contrato de comodato
        </p>
        <span className="pill pill-mint !px-2 !py-0.5 !text-[0.6rem]">ID verificada</span>
      </div>
      <div className="mt-3 grid gap-1.5">
        <i className="line w-full" />
        <i className="line w-[88%]" />
        <i className="line w-[94%]" />
        <i className="line w-[58%]" />
      </div>
      <div className="mt-4 flex items-end justify-between gap-4">
        <div className="min-w-0 flex-1">
          <svg
            viewBox="0 0 120 36"
            className="h-9 w-full text-azure-700"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path
              className="sig"
              pathLength={1}
              d="M4 26c8-16 13-20 15-13s-8 15-3 14 9-15 14-14-3 11 2 11 7-9 12-9 2 7 9 6 12-7 19-8 10 3 16 2 14-5 22-6"
            />
          </svg>
          <p className="border-t border-ice-400 pt-1 font-mono text-[0.56rem] font-medium uppercase tracking-[0.12em] text-ink-500">
            Firma del agente
          </p>
        </div>
        <div className="finger">
          <svg
            width="26"
            height="31"
            viewBox="0 0 40 48"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M8 41c-2-6-3-12-3-19a15 15 0 0 1 30 0c0 7-1 13-3 19" />
            <path d="M13 44c-2-7-3-14-3-22a10 10 0 0 1 20 0c0 8-1 15-3 22" />
            <path d="M18 46c-2-8-3-15-3-24a5 5 0 0 1 10 0c0 9-1 16-3 24" />
            <path d="M20 22v11" />
          </svg>
          <span className="font-mono text-[0.52rem] font-medium uppercase tracking-[0.12em] text-ink-500">Huella</span>
        </div>
      </div>
    </div>
  );
}

function BuybackCalendar({ cycle }: { cycle: Cycle }) {
  return (
    <div className="grid w-full justify-items-center">
      <ol className="grid w-full max-w-[14.5rem] grid-cols-7 gap-1" aria-hidden="true">
        {Array.from({ length: cycle.lastDay }, (_, i) => {
          const d = i + 1;
          const kind = d === PAY_DAY ? 'pay' : d <= BUYBACK_LAST_DAY ? 'open' : 'locked';
          return (
            <li key={d} className="cal-day" data-kind={kind} data-today={d === cycle.day}>
              {d}
            </li>
          );
        })}
      </ol>
      <ul
        className="mt-3 flex flex-wrap justify-center gap-x-3 gap-y-1 font-mono text-[0.56rem] font-medium uppercase tracking-[0.06em] text-ink-600"
        aria-hidden="true"
      >
        <li className="flex items-center gap-1">
          <i className="cal-day size-2.5 !rounded-[3px]" data-kind="open" />
          1–20 recompra
        </li>
        <li className="flex items-center gap-1">
          <i className="cal-day size-2.5 !rounded-[3px]" data-kind="pay" />
          Día 10 pago
        </li>
        <li className="flex items-center gap-1">
          <i className="cal-day size-2.5 !rounded-[3px]" data-kind="locked" />
          21+ renovado
        </li>
      </ul>
      <p className="sr-only">
        Calendario del mes: la recompra se solicita del día 1 al 20, el pago llega el día 10 y desde el día 21 el ciclo
        queda renovado. Hoy es día {cycle.day}.
      </p>
    </div>
  );
}

/* ─────────────── Sección ─────────────── */

function ShieldCard({
  question,
  title,
  body,
  delay,
  children,
}: {
  question: string;
  title: string;
  body: string;
  delay: number;
  children: ReactNode;
}) {
  return (
    <Reveal delay={delay} className="h-full">
      <article className="shield card spot flex h-full flex-col p-2" onPointerMove={trackPointer}>
        <div className="illus h-[16.5rem]">{children}</div>
        <div className="flex flex-1 flex-col px-4 pt-6 pb-5 sm:px-5">
          <p className="font-mono text-[0.72rem] font-medium text-azure-700">{question}</p>
          <h3 className="mt-2 text-[1.35rem] font-semibold leading-tight tracking-tight">{title}</h3>
          <p className="mt-3 text-[0.95rem] leading-relaxed text-ink-600">{body}</p>
        </div>
      </article>
    </Reveal>
  );
}

export function Shield({ cycle }: { cycle: Cycle }) {
  return (
    <section id="blindaje" className="section border-y border-ice-200 bg-ice-100/60">
      <div className="wrap">
        <SectionHead eyebrow="Transparencia y blindaje" title="Un modelo diseñado para proteger tu capital">
          Las tres preguntas que cualquier patrocinador se hace antes de aportar, respondidas con mecanismos concretos.
        </SectionHead>

        <div className="mt-10 grid gap-5 lg:grid-cols-3">
          <ShieldCard
            delay={0}
            question="¿Cómo sé que el teléfono existe?"
            title="Activo físico identificado (IMEI / Serial)"
            body="No inviertes en una promesa abstracta. Cada cupo corresponde a un iPhone 12 real cuyo número de serie e IMEI quedan vinculados a tu usuario en el panel de control."
          >
            <AssetTag />
          </ShieldCard>

          <ShieldCard
            delay={90}
            question="¿Qué pasa si el agente renuncia?"
            title="Contrato de comodato y supervisión"
            body="Los agentes no reciben el teléfono regalado ni a crédito. Firman un contrato legal de comodato con huella, verificación de identidad y supervisión diaria de métricas. Si un agente baja su ritmo, el equipo se reasigna de inmediato."
          >
            <Contract />
          </ShieldCard>

          <ShieldCard
            delay={180}
            question="¿Cómo recupero mis $200?"
            title="Fondo de recompra garantizada"
            body="El equipo es tuyo mientras decidas mantenerlo produciendo. Si deseas liquidar tu participación y recuperar tus $200 USD íntegros, solo debes solicitar la recompra en tu panel (tras cumplir el ciclo inicial de 3 meses y notificando antes del día 20) y recibirás tu capital completo el siguiente día 10."
          >
            <BuybackCalendar cycle={cycle} />
          </ShieldCard>
        </div>
      </div>
    </section>
  );
}
