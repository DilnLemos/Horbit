import type { ReactNode } from 'react';

import type { CompanyRef, TaskStatus } from '../api/types';
import { STATUS_LABELS } from '../lib/format';

const statusColor: Record<TaskStatus, { fg: string; bg: string; dot: string }> = {
  pending: { fg: 'text-ink-2', bg: 'bg-ink-3/15', dot: 'bg-ink-3' },
  in_progress: { fg: 'text-brass-light', bg: 'bg-brass/15', dot: 'bg-brass' },
  completed: { fg: 'text-info', bg: 'bg-info/15', dot: 'bg-info' },
  delivered: { fg: 'text-success', bg: 'bg-success/15', dot: 'bg-success' },
  cancelled: { fg: 'text-danger', bg: 'bg-danger/15', dot: 'bg-danger' },
};

export function StatusPill({ status }: { status: TaskStatus }) {
  const c = statusColor[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[0.8125rem] font-medium whitespace-nowrap ${c.bg} ${c.fg}`}
    >
      <span className={`size-1.5 rounded-full ${c.dot}`} aria-hidden="true" />
      {STATUS_LABELS[status]}
    </span>
  );
}

export function CompanyDot({ color, className = 'size-2' }: { color: string; className?: string }) {
  return (
    <span
      className={`inline-block shrink-0 rounded-full ${className}`}
      style={{ background: color }}
      aria-hidden="true"
    />
  );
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

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-3">
      <div className="min-w-0 flex-1">
        <h1 className="text-2xl font-semibold tracking-[-0.012em]">{title}</h1>
        {subtitle && <p className="mt-1 text-[0.875rem] text-ink-3">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export function EmptyState({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-start gap-3 rounded-xl border border-dashed border-line-strong px-6 py-10 sm:items-center sm:text-center">
      <OrbitGlyph />
      <h2 className="text-lg font-semibold">{title}</h2>
      {children && <div className="max-w-md text-ink-2">{children}</div>}
      {action && <div className="mt-1">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center gap-3 rounded-xl border border-danger/40 bg-danger/10 px-5 py-4 text-[0.9375rem]"
    >
      <span className="flex-1 text-[#ffb4b2]">{message}</span>
      {onRetry && (
        <button type="button" onClick={onRetry} className="font-semibold text-ink underline">
          Reintentar
        </button>
      )}
    </div>
  );
}

export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-surface ${className}`} aria-hidden="true" />;
}

/** Glifo del planeta con anillo (misma geometría que el logotipo). */
export function OrbitGlyph({ className = 'size-9' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <circle cx="16" cy="16" r="6.5" fill="#E9ECF5" />
      <ellipse cx="16" cy="16" rx="14" ry="5.2" transform="rotate(-24 16 16)" stroke="#D9A441" strokeWidth="1.6" />
      <circle cx="28.2" cy="10.6" r="2.2" fill="#D9A441" />
    </svg>
  );
}

export function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <OrbitGlyph className="size-8" />
      <span className="text-[1.1875rem] font-bold tracking-[-0.02em]">horbit</span>
    </span>
  );
}

interface SegmentedProps<T extends string> {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (value: T) => void;
}

/** Control segmentado accesible (grupo de botones con aria-pressed). */
export function Segmented<T extends string>({ label, value, options, onChange }: SegmentedProps<T>) {
  return (
    <div role="group" aria-label={label} className="inline-flex w-fit rounded-lg border border-line bg-surface p-[3px]">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => onChange(o.value)}
          className={`touch-target rounded-md px-3.5 py-1.5 text-[0.8125rem] font-medium transition-colors duration-120 ${
            o.value === value ? 'bg-raised font-semibold text-ink' : 'text-ink-2 hover:text-ink'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
