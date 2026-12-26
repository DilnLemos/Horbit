import type { ComponentProps, CSSProperties, ReactNode } from 'react';

import type { CompanyRef, TaskStatus } from '../api/types';
import { STATUS_LABELS } from '../lib/format';
import { stickerFill } from '../lib/stickers';
import planetUrl from './planet-undiscovered.svg?url';

/* ── Fases lunares: el estado de una actividad sin depender del color ── */

export function PhaseGlyph({ status, className = 'size-4' }: { status: TaskStatus; className?: string }) {
  const common = { className: `${className} shrink-0`, viewBox: '0 0 16 16', fill: 'none', 'aria-hidden': true };
  switch (status) {
    case 'pending':
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeWidth="1.5" />
        </svg>
      );
    case 'in_progress':
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="6.25" stroke="currentColor" strokeWidth="1.5" />
          <path d="M8 1.75a6.25 6.25 0 0 0 0 12.5V1.75Z" fill="currentColor" />
        </svg>
      );
    case 'completed':
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="7" fill="currentColor" />
        </svg>
      );
    case 'delivered':
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="7" fill="var(--color-success)" />
          <path
            d="M4.9 8.2 7 10.3l4.2-4.4"
            stroke="white"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'cancelled':
      return (
        <svg {...common}>
          <circle cx="8" cy="8" r="6.25" stroke="var(--color-ink-3)" strokeWidth="1.5" />
          <path d="M3.6 12.4 12.4 3.6" stroke="var(--color-ink-3)" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
  }
}

const pillTone: Record<TaskStatus, string> = {
  pending: 'border-line bg-surface text-ink',
  in_progress: 'border-line bg-surface text-ink',
  completed: 'border-line bg-surface text-ink',
  delivered: 'border-success/50 bg-success-soft text-success',
  cancelled: 'border-line bg-surface text-ink-3 line-through',
};

export function statusPillClass(status: TaskStatus) {
  return `inline-flex h-8 items-center gap-2 rounded-full border-[1.5px] px-3 text-[0.8125rem] font-medium whitespace-nowrap ${pillTone[status]}`;
}

export function StatusPill({ status }: { status: TaskStatus }) {
  return (
    <span className={statusPillClass(status)}>
      <PhaseGlyph status={status} className="size-3.5" />
      {STATUS_LABELS[status]}
    </span>
  );
}

/* ── Planetas: cada empresa es una pegatina de su color ── */

export function Planet({
  color,
  className = 'size-6',
  style,
  edge,
}: {
  /** Color guardado de la empresa (se traduce a su pegatina). */
  color: string;
  className?: string;
  style?: CSSProperties;
  /** Contorno; por defecto tinta. */
  edge?: string;
}) {
  return (
    <span
      className={`planet ${className}`}
      style={{ '--c': stickerFill(color), ...(edge ? { '--planet-edge': edge } : {}), ...style } as CSSProperties}
      aria-hidden="true"
    />
  );
}

/** Punto de empresa para listas densas (pegatina de 12 px). */
export function CompanyDot({ color, className = 'size-3' }: { color: string; className?: string }) {
  return <Planet color={color} className={className} />;
}

export function CompanyName({ company, className = '' }: { company: CompanyRef; className?: string }) {
  return (
    <span className={`inline-flex min-w-0 items-center gap-2 ${className}`}>
      <CompanyDot color={company.color} />
      <span className="truncate">{company.name}</span>
      {company.status === 'archived' && <span className="text-[0.75rem] text-ink-3">(archivada)</span>}
    </span>
  );
}

/* ── Cifras: los números en display alto y estrecho, las unidades pequeñas ── */

/**
 * «4 h 12 min» → «4» y «12» grandes, «h» y «min» pequeños. «$ 1.794.000» → «$» pequeño.
 * Solo presenta: el texto completo queda igual para lectores de pantalla.
 */
export function Figure({
  value,
  className = 'text-[2.75rem]',
  unitClassName = 'text-[0.42em]',
  style,
}: {
  value: string;
  className?: string;
  unitClassName?: string;
  style?: CSSProperties;
}) {
  const parts = value.split(/([\d][\d.,:]*)/).filter(Boolean);
  return (
    <span className={`numeral inline-flex items-baseline whitespace-nowrap ${className}`} style={style}>
      {parts.map((part, i) =>
        /^\d/.test(part) ? (
          <span key={i}>{part}</span>
        ) : (
          <span key={i} className={`${unitClassName} font-bold whitespace-pre`}>
            {part}
          </span>
        ),
      )}
    </span>
  );
}

/* ── Encabezados, tarjetas y estados ── */

export function PageHeader({
  title,
  subtitle,
  actions,
  stacked = false,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  /** En móvil las acciones van debajo, apiladas, y el subtítulo usa todo el ancho. */
  stacked?: boolean;
}) {
  return (
    <header className="flex flex-wrap items-end gap-x-6 gap-y-4">
      <div className={`min-w-0 flex-1 ${stacked ? 'basis-72 max-sm:basis-full' : 'basis-60'}`}>
        <h1 className="display text-[2.75rem] sm:text-[4rem]">{title}</h1>
        {subtitle && <p className="mt-2 text-[0.9375rem] text-ink-2">{subtitle}</p>}
      </div>
      {actions && (
        <div
          className={`flex flex-wrap items-center gap-2.5 ${stacked ? 'max-sm:w-full max-sm:flex-col max-sm:items-stretch' : ''}`}
        >
          {actions}
        </div>
      )}
    </header>
  );
}

/** Tarjeta de la hoja: blanca, radio 20, sin sombra. */
export function Card({ className = '', children, ...rest }: ComponentProps<'section'>) {
  return (
    <section className={`min-w-0 rounded-[var(--radius-card)] bg-surface p-6 ${className}`} {...rest}>
      {children}
    </section>
  );
}

/** Estado vacío: planeta sin descubrir, título en display y una acción (Figma «Estado vacío»). */
export function EmptyState({
  title,
  children,
  action,
  as: Heading = 'h2',
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  as?: 'h1' | 'h2';
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-[var(--radius-card)] bg-surface px-6 py-12 text-center md:rounded-[var(--radius-space)]">
      <img src={planetUrl} alt="" width={260} height={150} className="mb-1" />
      <Heading className="max-w-[24ch] font-display text-[2rem] leading-[1.1] font-extrabold wrap-anywhere uppercase sm:text-[2.5rem]">
        {title}
      </Heading>
      {children && <div className="max-w-[26rem] text-[0.9375rem] text-ink-2">{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 rounded-[var(--radius-card)] border-[1.5px] border-danger/50 bg-danger-soft px-5 py-4 text-[0.9375rem]"
    >
      <svg
        className="size-5 shrink-0 text-danger"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.75"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="10" />
        <path d="M12 8v4M12 16h.01" strokeLinecap="round" />
      </svg>
      <span className="flex-1 font-medium text-danger">{message}</span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="touch-target h-9 rounded-full border-[1.5px] border-ink bg-surface px-4 text-[0.8125rem] font-semibold text-ink"
        >
          Reintentar
        </button>
      )}
    </div>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`skeleton rounded-[var(--radius-field)] ${className}`} aria-hidden="true" />;
}

/* ── Marca ── */

/** Planeta Solar con anillo y satélite (geometría del logotipo, rotación −24°). */
export function OrbitGlyph({ className = 'size-8', onSpace = true }: { className?: string; onSpace?: boolean }) {
  const line = onSpace ? '#F5F5F7' : '#0D0D12';
  return (
    <svg className={className} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <circle cx="16" cy="16" r="7" fill="#FF5A1F" stroke={line} strokeWidth="1.5" />
      <path
        d="M28.79 10.306c1.168 2.623-3.611 7.3-10.675 10.444-7.064 3.145-13.737 3.568-14.905.944-1.168-2.623 3.611-7.3 10.675-10.445 7.064-3.145 13.737-3.567 14.905-.943Z"
        stroke={line}
        strokeWidth="1.6"
      />
      <circle cx="28.2" cy="10.6" r="2.4" fill={line} />
    </svg>
  );
}

export function Logo({ className = '', onSpace = true }: { className?: string; onSpace?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <OrbitGlyph className="size-8" onSpace={onSpace} />
      <span className="display text-[1.75rem] leading-[0.9] font-extrabold tracking-[0.04em]">Horbit</span>
    </span>
  );
}

/* ── Control segmentado: la pastilla activa en tinta ── */

interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (value: T) => void;
  className?: string;
}

/** Control segmentado accesible (grupo de botones con aria-pressed). */
export function Segmented<T extends string>({ label, value, options, onChange, className = '' }: SegmentedProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`inline-flex h-11 w-fit items-center rounded-full border-[1.5px] border-edge bg-surface p-[3px] pointer-coarse:h-auto ${className}`}
    >
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`touch-target h-full rounded-full px-4 text-[0.8125rem] font-medium transition-colors duration-150 ease-[ease] ${
            o.value === value ? 'bg-action font-semibold text-on-action' : 'text-ink-2 hover:text-ink'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
