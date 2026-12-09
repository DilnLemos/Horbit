/** Piezas del panel de administración (Figma «Componentes del panel»). */
import {
  Ban,
  Check,
  ChevronLeft,
  ChevronRight,
  KeyRound,
  LogOut,
  Shield,
  Terminal,
  UserCheck,
  UserCog,
  UserX,
  type LucideIcon,
} from 'lucide-react';
import type { ComponentProps, ReactNode } from 'react';
import { NavLink } from 'react-router';

import type { AdminUser, AuditEntry } from '../../api/types';
import { formatDate, formatTime } from '../../lib/format';
import { localDate } from '../../lib/zoned';
import { usePrefs } from '../../session';
import { IconButton } from '../../ui/Button';
import { CHEVRON } from '../../ui/Field';
import { actionLabel, auditDetail } from './rules';
import planetUrl from './planet-undiscovered.svg?url';

/* ── Insignias: siempre texto + forma, nunca solo color ── */

const badgeBase = 'inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-[0.8125rem] font-medium';

export function RoleBadge({ role }: { role: AdminUser['role'] }) {
  return role === 'admin' ? (
    <span className={`${badgeBase} bg-action text-on-action`}>
      <Shield className="size-3" strokeWidth={2} aria-hidden="true" />
      Admin
    </span>
  ) : (
    <span className={`${badgeBase} bg-sunken text-ink-2`}>Usuario</span>
  );
}

export function StatusBadge({ suspended }: { suspended: boolean }) {
  return suspended ? (
    <span className={`${badgeBase} bg-danger-soft text-danger`}>
      <Ban className="size-3" strokeWidth={2} aria-hidden="true" />
      Suspendida
    </span>
  ) : (
    <span className={`${badgeBase} bg-success-soft text-success`}>
      <span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
      Activa
    </span>
  );
}

export function YouBadge() {
  return <span className={`${badgeBase} border border-line bg-surface text-ink-2`}>Tú</span>;
}

/** Autor «cli»: acción hecha desde la línea de comandos. */
export function CliBadge() {
  return (
    <span className={`${badgeBase} bg-sunken text-ink`} title="Acción desde la línea de comandos">
      <Terminal className="size-3" strokeWidth={2} aria-hidden="true" />
      cli
    </span>
  );
}

/** Autor de una entrada: el correo del administrador, o la insignia «cli». */
export function Actor({ email }: { email: string }) {
  return email === 'cli' ? <CliBadge /> : <span className="truncate">{email}</span>;
}

/* ── Subnavegación: enlaces (cambian de URL), no pestañas ── */

const SECTIONS = [
  { to: '/app/admin', label: 'Resumen', end: true },
  { to: '/app/admin/users', label: 'Usuarios', end: false },
  { to: '/app/admin/audit', label: 'Auditoría', end: false },
];

export function AdminSubnav() {
  return (
    <nav aria-label="Administración" className="w-full sm:w-fit">
      <ul className="flex h-11 items-center gap-0.5 rounded-full border-[1.5px] border-edge bg-surface p-[3px]">
        {SECTIONS.map((s) => (
          <li key={s.to} className="h-full flex-1 sm:flex-none">
            <NavLink
              to={s.to}
              end={s.end}
              className={({ isActive }) =>
                `touch-target flex h-full items-center justify-center rounded-full px-4 text-[0.8125rem] font-medium transition-colors duration-150 ease-[ease] ${
                  isActive ? 'bg-action font-semibold text-on-action' : 'text-ink-2 hover:text-ink'
                }`
              }
            >
              {s.label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** Encabezado común de Resumen, Usuarios y Auditoría. */
export function AdminHeader({ actions }: { actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-end gap-x-6 gap-y-4">
      <div className="min-w-0 flex-1">
        <h1 className="display text-[2.75rem] sm:text-[4rem]">Administración</h1>
        <p className="mt-2 text-[0.9375rem] text-ink-2 max-md:hidden">
          Metadatos de las cuentas de Horbit. Aquí nunca ves lo que cada persona registra.
        </p>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 max-md:hidden">{actions}</div>}
    </header>
  );
}

/* ── Filtros ── */

/** Selector · píldora: `<select>` nativo dentro de una píldora con prefijo («Rol  Todos»). */
export function PillSelect({ prefix, className = '', ...props }: ComponentProps<'select'> & { prefix: string }) {
  return (
    <label
      className={`touch-target relative inline-flex h-11 shrink-0 cursor-pointer items-center rounded-full border-[1.5px] border-edge bg-surface pl-4 transition-colors duration-120 hover:bg-sunken has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-solar ${className}`}
    >
      <span className="text-[0.8125rem] text-ink-3">{prefix}</span>
      <select
        className="h-full cursor-pointer appearance-none bg-transparent [field-sizing:content] bg-[length:16px] bg-[right_0.875rem_center] bg-no-repeat pr-10 pl-1.5 text-[0.8125rem] font-medium text-ink focus-visible:outline-none"
        style={{ backgroundImage: CHEVRON }}
        {...props}
      />
    </label>
  );
}

/** Filtro de píldora con conteo opcional; activo = tinta con ✓. */
export function FilterChip({
  active,
  count,
  children,
  ...rest
}: ComponentProps<'button'> & { active: boolean; count?: number }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={`touch-target inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border-[1.5px] border-edge px-3.5 text-[0.8125rem] font-medium whitespace-nowrap transition-colors duration-120 ${
        active ? 'bg-action text-on-action' : 'bg-surface text-ink hover:bg-sunken'
      }`}
      {...rest}
    >
      {active && <Check className="size-3.5" strokeWidth={2.25} aria-hidden="true" />}
      {children}
      {count !== undefined && (
        <span className={`text-[0.6875rem] tnum ${active ? 'text-on-action/75' : 'text-ink-3'}`}>{count}</span>
      )}
    </button>
  );
}

/* ── Paginación ── */

export function Pagination({
  page,
  pages,
  summary,
  onPage,
}: {
  page: number;
  pages: number;
  summary: ReactNode;
  onPage: (page: number) => void;
}) {
  return (
    <nav aria-label="Paginación" className="flex items-center justify-between gap-3 text-[0.8125rem] text-ink-2">
      <span className="tnum">{summary}</span>
      <span className="flex items-center gap-2">
        <IconButton
          label="Página anterior"
          outlined
          className="size-11"
          disabled={page <= 1}
          onClick={() => onPage(page - 1)}
        >
          <ChevronLeft className="size-5" strokeWidth={1.75} aria-hidden="true" />
        </IconButton>
        <span className="font-medium text-ink tnum max-sm:sr-only">
          Página {page} de {pages}
        </span>
        <IconButton
          label="Página siguiente"
          outlined
          className="size-11"
          disabled={page >= pages}
          onClick={() => onPage(page + 1)}
        >
          <ChevronRight className="size-5" strokeWidth={1.75} aria-hidden="true" />
        </IconButton>
      </span>
    </nav>
  );
}

/* ── Bitácora ── */

const ACTION_ICONS: Record<string, LucideIcon> = {
  suspend: Ban,
  reactivate: UserCheck,
  revoke_sessions: LogOut,
  password_reset: KeyRound,
  role_change: UserCog,
};

export function ActionIcon({ action, className = 'size-8' }: { action: string; className?: string }) {
  const Icon = ACTION_ICONS[action] ?? Shield;
  return (
    <span className={`grid shrink-0 place-items-center rounded-full bg-sunken ${className}`} aria-hidden="true">
      <Icon className="size-4" strokeWidth={1.75} />
    </span>
  );
}

/** «28/11/2026 · 09:14» en la zona horaria de quien mira, con `<time datetime>`. `stacked`: en dos líneas. */
export function DateTime({
  instant,
  separator = ' · ',
  stacked = false,
}: {
  instant: string;
  separator?: string;
  stacked?: boolean;
}) {
  const { tz, timeFormat } = usePrefs();
  const date = formatDate(localDate(instant, tz));
  const time = formatTime(instant, tz, timeFormat);
  return stacked ? (
    <time dateTime={instant} className="flex flex-col tnum">
      <span className="font-medium text-ink">{date}</span>
      <span className="text-ink-3">{time}</span>
    </time>
  ) : (
    <time dateTime={instant} className="tnum">
      {date}
      {separator}
      {time}
    </time>
  );
}

/** Objetivo de una entrada: su correo actual o «Cuenta eliminada». */
export function Target({ email }: { email: string | null }) {
  return email ? (
    <span className="truncate">{email}</span>
  ) : (
    <span className="inline-flex items-center gap-1.5 text-ink-3">
      <UserX className="size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
      Cuenta eliminada
    </span>
  );
}

/**
 * Entrada de historial (resumen y ficha). `showTarget` añade «· a correo» cuando la lista mezcla
 * cuentas (acciones recientes); en la ficha todas son sobre la misma.
 */
export function HistoryEntry({ entry, showTarget = false }: { entry: AuditEntry; showTarget?: boolean }) {
  const detail = auditDetail(entry, true);
  return (
    <li className="flex items-start gap-3 border-b border-line py-3 last:border-b-0">
      <ActionIcon action={entry.action} />
      <div className="min-w-0 flex-1 text-[0.8125rem] leading-[1.38]">
        <p className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
          <span className="font-medium text-ink">{actionLabel(entry.action)}</span>
          <span className="inline-flex min-w-0 items-center gap-1.5 text-ink-2">
            por <Actor email={entry.actor_email} />
          </span>
          {showTarget && (
            <span className="inline-flex min-w-0 items-center gap-1.5 text-ink-2">
              · a <Target email={entry.target_email} />
            </span>
          )}
        </p>
        {detail && <p className="mt-0.5 break-words text-ink-2">{detail}</p>}
      </div>
      <span className="shrink-0 text-[0.8125rem] text-ink-3 max-sm:hidden">
        <DateTime instant={entry.created_at} />
      </span>
    </li>
  );
}

/* ── Estado vacío del panel: planeta sin descubrir, título en display y una acción ── */

export function AdminEmpty({
  title,
  children,
  action,
  as: Heading = 'h2',
  className = '',
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  as?: 'h1' | 'h2';
  className?: string;
}) {
  return (
    <div className={`flex flex-col items-center gap-3 px-6 py-12 text-center ${className}`}>
      <img src={planetUrl} alt="" width={132} height={96} className="mb-1" />
      <Heading className="max-w-[24ch] font-display text-[2rem] leading-[0.96] font-extrabold uppercase sm:text-[2.5rem]">
        {title}
      </Heading>
      {children && <div className="max-w-[26rem] text-[0.9375rem] text-ink-2">{children}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
