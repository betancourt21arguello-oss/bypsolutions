import type { CSSProperties, ElementType, ReactNode, SVGProps } from 'react';
import { cn } from '@/utils/cn';
import { MAX_UNITS } from '@/lib/cycle';
import { useAnimatedNumber, useInView } from '@/lib/hooks';

/** Revela el contenido al entrar en pantalla (una sola vez). */
export function Reveal({
  children,
  className,
  delay = 0,
  as: Tag = 'div',
}: {
  children: ReactNode;
  className?: string;
  delay?: number;
  as?: ElementType;
}) {
  const [ref, inView] = useInView<HTMLElement>();
  return (
    <Tag
      ref={ref}
      className={cn('reveal', inView && 'is-in', className)}
      style={{ '--d': `${delay}ms` } as CSSProperties}
    >
      {children}
    </Tag>
  );
}

/** Número que se interpola suavemente cuando cambia su valor. */
export function Num({
  value,
  format,
  duration,
  className,
}: {
  value: number;
  format: (n: number) => string;
  duration?: number;
  className?: string;
}) {
  const v = useAnimatedNumber(value, duration);
  return <span className={cn('tabular-nums', className)}>{format(v)}</span>;
}

export function SectionHead({
  eyebrow,
  title,
  children,
  className,
}: {
  eyebrow: string;
  title: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <Reveal className={cn('max-w-3xl', className)}>
      <p className="eyebrow">
        <svg width="11" height="11" viewBox="0 0 11 11" aria-hidden="true">
          <path d="M5.5 0v11M0 5.5h11" stroke="currentColor" />
        </svg>
        {eyebrow}
      </p>
      <h2 className="h-section mt-4">{title}</h2>
      {children && <div className="lead mt-5 max-w-2xl">{children}</div>}
    </Reveal>
  );
}

export function Stepper({
  value,
  onChange,
  min = 1,
  max = MAX_UNITS,
  label = 'Cantidad de equipos',
}: {
  value: number;
  onChange: (n: number) => void;
  min?: number;
  max?: number;
  label?: string;
}) {
  return (
    <div className="stepper" role="group" aria-label={label}>
      <button type="button" aria-label="Quitar un equipo" disabled={value <= min} onClick={() => onChange(value - 1)}>
        <IconMinus />
      </button>
      <span aria-live="polite" aria-atomic="true">
        <span key={value} className="stepper__value pop">
          {value}
        </span>
      </span>
      <button type="button" aria-label="Agregar un equipo" disabled={value >= max} onClick={() => onChange(value + 1)}>
        <IconPlus />
      </button>
    </div>
  );
}

/* ─────────────── Iconos (SVG en línea, sin dependencias) ─────────────── */
type IconProps = SVGProps<SVGSVGElement>;

function Icon({ children, ...props }: IconProps) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export const IconArrow = (p: IconProps) => (
  <Icon {...p}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </Icon>
);
export const IconPlus = (p: IconProps) => (
  <Icon {...p}>
    <path d="M12 5v14M5 12h14" />
  </Icon>
);
export const IconMinus = (p: IconProps) => (
  <Icon {...p}>
    <path d="M5 12h14" />
  </Icon>
);
export const IconCheck = (p: IconProps) => (
  <Icon {...p}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Icon>
);
export const IconClose = (p: IconProps) => (
  <Icon {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Icon>
);
export const IconMenu = (p: IconProps) => (
  <Icon {...p}>
    <path d="M4 8h16M4 16h16" />
  </Icon>
);
export const IconLock = (p: IconProps) => (
  <Icon {...p}>
    <rect x="5" y="11" width="14" height="9" rx="2.5" />
    <path d="M8 11V8a4 4 0 0 1 8 0v3" />
  </Icon>
);
