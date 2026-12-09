/**
 * Ficha de una cuenta (Figma «Admin · Ficha»): cuenta, uso, sesiones, historial y el panel de
 * acciones con sus guardas. Solo metadatos: nada que la API no devuelva.
 */
import {
  ArrowLeft,
  ArrowRight,
  Ban,
  Info,
  KeyRound,
  Lock,
  LogOut,
  Monitor,
  Smartphone,
  UserCheck,
  UserCog,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Link, useSearchParams } from 'react-router';

import { ApiError } from '../../api/client';
import { useAdminUser, useReactivateUser } from '../../api/admin';
import type { AdminSession, AdminUserDetail } from '../../api/types';
import { formatDate, formatTime } from '../../lib/format';
import { useDocumentTitle } from '../../lib/forms';
import { localDate, todayIn } from '../../lib/zoned';
import { usePrefs, useUser } from '../../session';
import { Button, ButtonLink } from '../../ui/Button';
import { Skeleton } from '../../ui/misc';
import { useToast } from '../../ui/Toast';
import { ActionDialog, type DialogAction } from './ActionDialogs';
import { AdminError } from './AdminError';
import {
  accountActions,
  describeUserAgent,
  formatCount,
  formatHours,
  latestSuspension,
  relativeTime,
  type AccountAction,
  type ActionKey,
} from './rules';
import { AdminEmpty, DateTime, HistoryEntry, RoleBadge, StatusBadge, YouBadge } from './ui';

const card = 'min-w-0 rounded-[var(--radius-card)] bg-surface p-5 md:rounded-[var(--radius-space)] md:p-6';
const cardTitle = 'text-[1.0625rem] font-semibold tracking-[-0.005em]';

function useBackHref(): string {
  const [params] = useSearchParams();
  const next = new URLSearchParams(params);
  next.delete('id');
  const query = next.toString();
  return `/app/admin/users${query ? `?${query}` : ''}`;
}

export function UserDetail({ id }: { id: string }) {
  const user = useAdminUser(id);
  const back = useBackHref();
  const headingRef = useRef<HTMLHeadingElement>(null);
  useDocumentTitle(user.data ? `${user.data.full_name} · Administración` : 'Cuenta · Administración');

  // La lista y la ficha comparten ruta: al abrirla, el foco y el scroll van a su encabezado.
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [id]);
  useEffect(() => {
    if (user.data) headingRef.current?.focus({ preventScroll: true });
  }, [!!user.data, id]);

  const backLink = (
    <Link
      to={back}
      className="-ml-2 inline-flex h-11 w-fit items-center gap-2 rounded-full px-2 text-[0.8125rem] font-semibold transition-colors duration-120 hover:bg-sunken"
    >
      <ArrowLeft className="size-4" strokeWidth={1.75} aria-hidden="true" />
      Usuarios
    </Link>
  );

  if (user.isError) {
    const missing = user.error instanceof ApiError && (user.error.status === 404 || user.error.status === 422);
    return (
      <div className="flex flex-col gap-6">
        {backLink}
        {missing ? (
          <div className="rounded-[var(--radius-space)] bg-surface">
            <AdminEmpty
              as="h1"
              title="Esta cuenta no existe"
              action={
                <ButtonLink to={back} variant="primary">
                  Volver a Usuarios
                </ButtonLink>
              }
            >
              Puede que la persona haya eliminado su cuenta o que el enlace esté incompleto.
            </AdminEmpty>
          </div>
        ) : (
          <AdminError error={user.error} onRetry={() => void user.refetch()} />
        )}
      </div>
    );
  }

  if (!user.data) return <DetailSkeleton backLink={backLink} />;
  return <DetailBody user={user.data} backLink={backLink} headingRef={headingRef} />;
}

function DetailBody({
  user,
  backLink,
  headingRef,
}: {
  user: AdminUserDetail;
  backLink: ReactNode;
  headingRef: RefObject<HTMLHeadingElement | null>;
}) {
  const me = useUser();
  const self = me.id === user.id;
  const suspended = user.suspended_at !== null;
  const suspension = suspended ? latestSuspension(user.audit) : undefined;

  return (
    <div className="flex flex-col gap-6 md:gap-7">
      <div className="flex flex-col gap-3">
        {backLink}
        <h1
          ref={headingRef}
          tabIndex={-1}
          className="display text-[2.75rem] break-words outline-none sm:text-[4rem]"
          data-testid="admin-user-name"
        >
          {user.full_name}
        </h1>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <span className="min-w-0 text-[0.9375rem] break-all text-ink-2 max-sm:w-full">{user.email}</span>
          <span className="flex flex-wrap items-center gap-2">
            <RoleBadge role={user.role} />
            <StatusBadge suspended={suspended} />
            {self && <YouBadge />}
          </span>
        </div>
      </div>

      {suspended && user.suspended_at && (
        <SuspendedBanner
          suspendedAt={user.suspended_at}
          actor={suspension?.actor_email}
          reason={suspension?.details.reason}
        />
      )}

      <div className="grid items-start gap-4 md:gap-6 xl:grid-cols-[minmax(0,1fr)_372px]">
        <div className="flex min-w-0 flex-col gap-4 max-xl:order-2 md:gap-6">
          <AccountCard user={user} />
          <UsageCard user={user} />
          <SessionsCard sessions={user.sessions} suspended={suspended} />
          <HistoryCard user={user} />
        </div>
        <ActionsPanel user={user} />
      </div>
    </div>
  );
}

function SuspendedBanner({ suspendedAt, actor, reason }: { suspendedAt: string; actor?: string; reason?: unknown }) {
  const { tz, timeFormat } = usePrefs();
  return (
    <div
      role="note"
      className="flex items-start gap-3 rounded-[var(--radius-card)] border-[1.5px] border-danger/60 bg-danger-soft px-4 py-4 md:px-5"
    >
      <Ban className="mt-0.5 size-5 shrink-0 text-danger" strokeWidth={1.75} aria-hidden="true" />
      <div className="min-w-0 text-[0.8125rem] leading-[1.45]">
        <p className="text-[0.9375rem] font-medium text-danger">
          Cuenta suspendida el {formatDate(localDate(suspendedAt, tz))} a las {formatTime(suspendedAt, tz, timeFormat)}
          {actor && (
            <> por {actor === 'cli' ? 'la línea de comandos (cli)' : <span className="break-all">{actor}</span>}</>
          )}
        </p>
        <p className="mt-1 text-ink">
          {typeof reason === 'string' && <>Motivo: «{reason}» </>}
          No puede entrar y sus sesiones se cerraron. Sus datos siguen intactos.
        </p>
      </div>
    </div>
  );
}

function Fact({ label, value, detail }: { label: string; value: string; detail?: string | null }) {
  return (
    <div className="flex min-w-0 flex-col gap-1 max-md:border-t max-md:border-line max-md:pt-3 max-md:first:border-t-0 max-md:first:pt-0">
      <dt className="text-[0.8125rem] text-ink-2">{label}</dt>
      <dd className="text-[0.9375rem] font-medium tnum">{value}</dd>
      {detail && <dd className="text-[0.8125rem] text-ink-2">{detail}</dd>}
    </div>
  );
}

function AccountCard({ user }: { user: AdminUserDetail }) {
  const { tz, timeFormat } = usePrefs();
  const time = (instant: string) => formatTime(instant, tz, timeFormat);
  const date = (instant: string) => formatDate(localDate(instant, tz));

  let lastValue = 'Sin registro';
  let lastDetail: string | null = null;
  if (user.last_seen_at) {
    const today = localDate(user.last_seen_at, tz) === todayIn(tz);
    lastValue = today ? `Hoy, ${time(user.last_seen_at)}` : date(user.last_seen_at);
    if (user.suspended_at && user.last_seen_at <= user.suspended_at) {
      lastDetail = `${time(user.last_seen_at)}, antes de la suspensión`;
    } else {
      const rel = relativeTime(user.last_seen_at, tz);
      lastDetail = today ? rel : `${time(user.last_seen_at)} · ${rel.charAt(0).toLowerCase()}${rel.slice(1)}`;
    }
  }

  return (
    <section className={card} aria-labelledby="account-title">
      <h2 id="account-title" className={cardTitle}>
        Cuenta
      </h2>
      <dl className="mt-4 grid gap-3 md:grid-cols-3 md:gap-6">
        <Fact label="Alta" value={date(user.created_at)} detail={time(user.created_at)} />
        <Fact label="Última actividad" value={lastValue} detail={lastDetail} />
        <Fact
          label="Términos"
          value={user.terms_version ? `Versión ${user.terms_version}` : 'Sin aceptar'}
          detail={user.terms_accepted_at ? `Aceptados el ${date(user.terms_accepted_at)}` : null}
        />
      </dl>
    </section>
  );
}

function UsageCard({ user }: { user: AdminUserDetail }) {
  const stats = [
    { label: 'Empresas', value: formatCount(user.companies_count) },
    { label: 'Tareas', value: formatCount(user.tasks_count) },
    { label: 'Registros', value: formatCount(user.time_entries_count) },
    { label: 'Horas registradas', value: formatHours(user.hours_tracked) },
  ];
  return (
    <section className={card} aria-labelledby="usage-title">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="usage-title" className={cardTitle}>
          Uso
        </h2>
        <p className="text-[0.8125rem] text-ink-2 max-md:hidden">Solo conteos. El contenido no es visible aquí.</p>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-4 md:grid-cols-4 md:gap-0">
        {stats.map((s, i) => (
          <div key={s.label} className={`flex flex-col gap-1.5 ${i > 0 ? 'md:border-l md:border-line md:pl-4' : ''}`}>
            <dd className="numeral order-1 text-[1.75rem] leading-none font-bold">{s.value}</dd>
            <dt className="order-2 text-[0.8125rem] text-ink-2">{s.label}</dt>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-[0.8125rem] text-ink-3 md:hidden">Solo conteos. El contenido no es visible aquí.</p>
    </section>
  );
}

function SessionsCard({ sessions, suspended }: { sessions: AdminSession[]; suspended: boolean }) {
  const { tz } = usePrefs();
  return (
    <section className={card} aria-labelledby="sessions-title">
      <h2 id="sessions-title" className={cardTitle}>
        Sesiones activas · <span className="tnum">{sessions.length}</span>
      </h2>
      {sessions.length === 0 ? (
        <p className="mt-4 flex items-start gap-2 text-[0.8125rem] text-ink-2">
          <Info className="mt-px size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          {suspended ? 'Sin sesiones abiertas. Se cerraron todas al suspender la cuenta.' : 'Sin sesiones abiertas.'}
        </p>
      ) : (
        <ul className="mt-2">
          {sessions.map((s) => {
            const device = describeUserAgent(s.user_agent);
            const Icon = device.mobile ? Smartphone : Monitor;
            const rel = relativeTime(s.last_seen_at, tz);
            return (
              <li key={s.id} className="flex items-start gap-3 border-b border-line py-4 last:border-b-0 last:pb-0">
                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-sunken" aria-hidden="true">
                  <Icon className="size-[18px]" strokeWidth={1.75} />
                </span>
                <div className="min-w-0 flex-1 text-[0.8125rem] leading-[1.4]">
                  <p className="font-medium">{device.label}</p>
                  {s.user_agent && (
                    <p className="truncate text-[0.6875rem] text-ink-2" title={s.user_agent}>
                      {s.user_agent}
                    </p>
                  )}
                  <p className="mt-0.5 text-ink-2">
                    Creada <DateTime instant={s.created_at} separator=" " /> · Última actividad{' '}
                    {rel.charAt(0).toLowerCase() + rel.slice(1)} · Expira{' '}
                    <time dateTime={s.expires_at} className="tnum">
                      {formatDate(localDate(s.expires_at, tz))}
                    </time>
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function HistoryCard({ user }: { user: AdminUserDetail }) {
  return (
    <section className={card} aria-labelledby="history-title">
      <div className="flex items-center gap-3">
        <h2 id="history-title" className={`${cardTitle} flex-1`}>
          Historial
        </h2>
        <ButtonLink to={`/app/admin/audit?target=${user.id}`} variant="ghost" size="sm" className="max-md:hidden">
          <ArrowRight className="size-4" strokeWidth={1.75} aria-hidden="true" />
          Ver en Auditoría
        </ButtonLink>
      </div>
      {user.audit.length === 0 ? (
        <p className="mt-3 text-[0.8125rem] text-ink-2">Aún no hay acciones sobre esta cuenta.</p>
      ) : (
        <ol className="mt-1">
          {user.audit.map((entry) => (
            <HistoryEntry key={entry.id} entry={entry} />
          ))}
        </ol>
      )}
      <ButtonLink to={`/app/admin/audit?target=${user.id}`} variant="ghost" size="sm" className="mt-2 -ml-3 md:hidden">
        <ArrowRight className="size-4" strokeWidth={1.75} aria-hidden="true" />
        Ver en Auditoría
      </ButtonLink>
    </section>
  );
}

const ACTION_ICONS: Record<ActionKey, LucideIcon> = {
  reactivate: UserCheck,
  password_reset: KeyRound,
  revoke_sessions: LogOut,
  role: UserCog,
  suspend: Ban,
};

function ActionsPanel({ user }: { user: AdminUserDetail }) {
  const me = useUser();
  const toast = useToast();
  const [open, setOpen] = useState<DialogAction | null>(null);
  const reactivate = useReactivateUser();
  const actions = accountActions(me.id, user);
  const panelRef = useRef<HTMLElement>(null);

  // Suspender o reactivar cambia las acciones: el botón que abrió el diálogo desaparece y el foco
  // caería en <body>. Tras la salida del diálogo se lleva a la primera acción disponible.
  useEffect(() => {
    if (open) return;
    const id = window.setTimeout(() => {
      if (document.activeElement && document.activeElement !== document.body) return;
      panelRef.current?.querySelector<HTMLElement>('button:not([aria-disabled]):not([disabled])')?.focus();
    }, 400);
    return () => window.clearTimeout(id);
  }, [open, user.suspended_at, user.role]);

  function run(action: AccountAction) {
    if (action.blocked) return;
    if (action.key === 'reactivate') {
      // No destructiva y reversible: sin confirmación.
      reactivate.mutate(user.id, {
        onSuccess: () => toast('Cuenta reactivada', 'success', `${user.full_name} ya puede entrar`),
        onError: (error) =>
          toast('No se pudo reactivar la cuenta', 'error', error instanceof ApiError ? error.message : undefined),
      });
      return;
    }
    setOpen(action.key);
  }

  return (
    <section ref={panelRef} className={`${card} max-xl:order-1 xl:sticky xl:top-6`} aria-labelledby="actions-title">
      <h2 id="actions-title" className={cardTitle}>
        Acciones
      </h2>
      <p className="mt-1 text-[0.8125rem] text-ink-2">Cada acción queda en Auditoría con tu correo.</p>
      <ul className="mt-1">
        {actions.map((action) => (
          <ActionItem
            key={action.key}
            action={action}
            loading={action.key === 'reactivate' && reactivate.isPending}
            onRun={() => run(action)}
          />
        ))}
      </ul>
      <ActionDialog action={open} user={user} onClose={() => setOpen(null)} />
    </section>
  );
}

/** Acción de cuenta: título con icono, consecuencia y botón; bloqueada = motivo visible debajo. */
function ActionItem({ action, loading, onRun }: { action: AccountAction; loading: boolean; onRun: () => void }) {
  const reasonId = useId();
  const Icon = ACTION_ICONS[action.key];
  const danger = action.tone === 'danger';
  return (
    <li className="flex flex-col gap-2 border-b border-line py-4 last:border-b-0 last:pb-0">
      <p className="flex items-center gap-2.5 text-[0.9375rem] font-medium">
        <Icon className={`size-[18px] shrink-0 ${danger ? 'text-danger' : ''}`} strokeWidth={1.75} aria-hidden="true" />
        {action.title}
      </p>
      <p className="text-[0.8125rem] text-ink-2">{action.description}</p>
      {action.blocked && (
        <p
          id={reasonId}
          className="flex items-start gap-2 rounded-[8px] bg-sunken px-3 py-2 text-[0.8125rem] text-ink-2"
        >
          <Lock className="mt-0.5 size-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          {action.blocked}
        </p>
      )}
      <Button
        size="sm"
        variant={action.tone === 'primary' ? 'primary' : danger ? 'danger' : 'secondary'}
        className="mt-1 w-fit max-md:w-full aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:active:scale-100"
        aria-disabled={action.blocked ? true : undefined}
        aria-describedby={action.blocked ? reasonId : undefined}
        loading={loading}
        onClick={onRun}
        data-testid={`admin-action-${action.key}`}
      >
        {action.button}
      </Button>
    </li>
  );
}

function DetailSkeleton({ backLink }: { backLink: ReactNode }) {
  return (
    <div className="flex flex-col gap-6" aria-busy="true">
      <span className="sr-only" role="status">
        Cargando
      </span>
      {backLink}
      <Skeleton className="h-14 w-2/3 max-w-md" />
      <Skeleton className="h-5 w-72" />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_372px]">
        <div className="flex flex-col gap-6 max-xl:order-2">
          {[120, 120, 160].map((h, i) => (
            <div key={i} className={card}>
              <Skeleton className="h-4 w-32" />
              <div
                aria-hidden="true"
                className="skeleton mt-5 rounded-[var(--radius-field)]"
                style={{ height: h - 60 }}
              />
            </div>
          ))}
        </div>
        <div className={`${card} flex flex-col gap-4 max-xl:order-1`}>
          <Skeleton className="h-4 w-24" />
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex flex-col gap-2">
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-3 w-full" />
              <Skeleton className="h-9 w-32 rounded-full" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
