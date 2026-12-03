import { useEffect, useState } from 'react';
import { cn } from '@/utils/cn';
import { UNIT_PRICE, closeLabel, type Cycle } from '@/lib/cycle';
import { equipos, usd0 } from '@/lib/format';
import { IconClose, IconMenu } from './ui';

const LINKS = [
  { href: '#como-funciona', label: 'Cómo funciona' },
  { href: '#simulador', label: 'Simulador' },
  { href: '#blindaje', label: 'Blindaje' },
  { href: '#panel', label: 'Tu panel' },
  { href: '#faq', label: 'Preguntas' },
];

export function Brand() {
  return (
    <a href="#inicio" className="flex items-center gap-2.5" aria-label="ByP Hardware Fleet, ir al inicio">
      <svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true">
        <rect width="28" height="28" rx="8" fill="var(--color-ink-950)" />
        <rect
          x="9.25"
          y="5.25"
          width="9.5"
          height="17.5"
          rx="2.75"
          fill="none"
          stroke="var(--color-ice-300)"
          strokeWidth="1.5"
        />
        <path d="M11.5 16.5h5M11.5 13.5h3" stroke="white" strokeWidth="1.5" strokeLinecap="round" />
      </svg>
      <span className="font-display text-[1.05rem] font-semibold tracking-tight text-ink-950">
        ByP <span className="font-normal text-ink-600">Hardware Fleet</span>
      </span>
    </a>
  );
}

export function Nav({ onReserve }: { onReserve: () => void }) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Resalta en la navegación la sección que cruza el centro de la pantalla.
  useEffect(() => {
    if (!('IntersectionObserver' in window)) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          const href = `#${e.target.id}`;
          if (e.isIntersecting) setActive(href);
          else setActive((current) => (current === href ? null : current));
        }
      },
      { rootMargin: '-45% 0px -50% 0px' },
    );
    for (const l of LINKS) {
      const section = document.querySelector(l.href);
      if (section) io.observe(section);
    }
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <header
      className={cn(
        'fixed inset-x-0 top-0 z-40 transition-[background-color,box-shadow] duration-300',
        scrolled && 'bg-ice-50/85 shadow-[0_1px_0_0_var(--color-ice-200)] backdrop-blur-md',
        open && 'bg-ice-50/95 shadow-[0_1px_0_0_var(--color-ice-200)] backdrop-blur-md',
      )}
    >
      <div className="wrap flex h-16 items-center justify-between gap-4">
        <Brand />

        <nav aria-label="Secciones" className="hidden items-center gap-7 lg:flex">
          {LINKS.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="nav-link"
              aria-current={active === l.href ? 'location' : undefined}
            >
              {l.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-1.5">
          <button type="button" className="btn btn-primary btn-sm hidden sm:inline-flex" onClick={onReserve}>
            Patrocinar equipo
          </button>
          <button
            type="button"
            className="icon-btn lg:hidden"
            aria-expanded={open}
            aria-controls="menu-movil"
            aria-label={open ? 'Cerrar menú' : 'Abrir menú'}
            onClick={() => setOpen((v) => !v)}
          >
            {open ? <IconClose /> : <IconMenu />}
          </button>
        </div>
      </div>

      {open && (
        <nav id="menu-movil" aria-label="Secciones" className="wrap pb-5 lg:hidden">
          {LINKS.map((l) => (
            <a
              key={l.href}
              href={l.href}
              className="flex min-h-13 items-center border-b border-ice-200 font-display text-lg font-medium"
              onClick={() => setOpen(false)}
            >
              {l.label}
            </a>
          ))}
          <button
            type="button"
            className="btn btn-primary mt-5 w-full"
            onClick={() => {
              setOpen(false);
              onReserve();
            }}
          >
            Patrocinar un equipo ahora ($200)
          </button>
        </nav>
      )}
    </header>
  );
}

/**
 * Barra de reserva al alcance del pulgar (solo móvil / tablet).
 * Aparece al pasar el botón del hero y se oculta al llegar al cierre de la página.
 */
export function MobileBar({ units, cycle, onReserve }: { units: number; cycle: Cycle; onReserve: () => void }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const hero = document.getElementById('hero-cta');
    const end = document.getElementById('cierre');
    if (!hero || !end || !('IntersectionObserver' in window)) return;
    let pastHero = false;
    let atEnd = false;
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        if (e.target === hero) pastHero = !e.isIntersecting && e.boundingClientRect.top < 0;
        else atEnd = e.isIntersecting;
      }
      setShow(pastHero && !atEnd);
    });
    io.observe(hero);
    io.observe(end);
    return () => io.disconnect();
  }, []);

  return (
    <div
      className={cn(
        'fixed inset-x-0 bottom-0 z-30 px-3 transition-transform duration-500 ease-out-quint lg:hidden',
        show ? 'translate-y-0' : 'translate-y-[130%]',
      )}
      style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
      inert={!show}
    >
      <div className="mx-auto flex max-w-xl items-center justify-between gap-3 rounded-[1.4rem] border border-ice-200 bg-white/92 p-2 pl-4 shadow-[0_18px_40px_-18px_oklch(0.3_0.1_262/0.55)] backdrop-blur-md">
        <div className="min-w-0">
          <p className="truncate font-mono text-[0.64rem] font-medium uppercase tracking-[0.1em] text-azure-700">
            {closeLabel(cycle.daysLeft)}
          </p>
          <p className="truncate text-sm font-medium text-ink-950">
            {equipos(units)} · {usd0(units * UNIT_PRICE)} USD
          </p>
        </div>
        <button type="button" className="btn btn-primary btn-sm shrink-0" onClick={onReserve}>
          Reservar
        </button>
      </div>
    </div>
  );
}
