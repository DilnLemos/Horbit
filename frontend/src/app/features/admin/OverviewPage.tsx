/** Resumen del panel (Figma «Admin · Resumen»): indicadores, altas por día, uso y acciones recientes. */
import { ArrowRight, RotateCcw } from 'lucide-react';
import { useEffect, useState } from 'react';

import { useAdminOverview, useAuditLog } from '../../api/admin';
import type { AdminOverview } from '../../api/types';
import { formatDate } from '../../lib/format';
import { useDocumentTitle } from '../../lib/forms';
import { Button, ButtonLink } from '../../ui/Button';
import { Skeleton } from '../../ui/misc';
import { AdminError } from './AdminError';
import { auditQuery, formatCount, formatHoursTotal, percentOf, signupChart } from './rules';
import { AdminHeader, AdminSubnav, HistoryEntry } from './ui';

const card = 'min-w-0 rounded-[var(--radius-card)] bg-surface p-5 md:rounded-[var(--radius-space)] md:p-6';
const RECENT = 5;

/** «Datos de hace 3 min»: se recalcula cada 30 s sin volver a pedir nada. */
function useFreshness(updatedAt: number): string {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const minutes = Math.max(0, Math.floor((Math.max(now, updatedAt) - updatedAt) / 60_000));
  return minutes < 1 ? 'Datos de hace un momento' : `Datos de hace ${minutes} min`;
}

export default function OverviewPage() {
  useDocumentTitle('Administración');
  const overview = useAdminOverview();
  const recent = useAuditLog(auditQuery({ page: 1 }));
  const freshness = useFreshness(overview.dataUpdatedAt);
  const refreshing = overview.isFetching || recent.isFetching;

  return (
    <div className="flex flex-col gap-6 md:gap-7">
      <AdminHeader
        actions={
          <>
            <span className="text-[0.8125rem] text-ink-3" aria-live="polite">
              {!overview.data || refreshing ? 'Cargando…' : freshness}
            </span>
            <Button
              size="sm"
              loading={refreshing && !!overview.data}
              onClick={() => {
                void overview.refetch();
                void recent.refetch();
              }}
              icon={<RotateCcw className="size-4" strokeWidth={1.75} aria-hidden="true" />}
            >
              Actualizar
            </Button>
          </>
        }
      />
      <AdminSubnav />

      {overview.isError ? (
        <AdminError error={overview.error} onRetry={() => void overview.refetch()} />
      ) : !overview.data ? (
        <OverviewSkeleton />
      ) : (
        <>
          <Indicators data={overview.data} />
          <div className="grid gap-4 md:gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
            <SignupsChart days={overview.data.signups_last_30d} />
            <Usage data={overview.data} />
          </div>
        </>
      )}

      {!overview.isError && (
        <section className={`${card} max-md:hidden`} aria-labelledby="recent-title">
          <div className="flex items-center gap-3 pb-2">
            <h2 id="recent-title" className="flex-1 text-[1.0625rem] font-semibold tracking-[-0.005em]">
              Acciones recientes
            </h2>
            <ButtonLink
              to="/app/admin/audit"
              variant="ghost"
              size="sm"
              className="[&_svg]:transition-transform [&_svg]:duration-160 hover:[&_svg]:translate-x-0.5"
            >
              <ArrowRight className="size-4" strokeWidth={1.75} aria-hidden="true" />
              Ver auditoría
            </ButtonLink>
          </div>
          {recent.isError ? (
            <AdminError error={recent.error} onRetry={() => void recent.refetch()} />
          ) : !recent.data ? (
            <div aria-busy="true" className="flex flex-col">
              <span className="sr-only" role="status">
                Cargando
              </span>
              {Array.from({ length: 3 }, (_, i) => (
                <div key={i} className="flex items-center gap-3 py-3">
                  <Skeleton className="size-8 rounded-full" />
                  <div className="flex flex-1 flex-col gap-1.5">
                    <Skeleton className="h-3.5 w-2/5" />
                    <Skeleton className="h-3 w-1/4" />
                  </div>
                  <Skeleton className="h-3 w-24" />
                </div>
              ))}
            </div>
          ) : recent.data.items.length === 0 ? (
            <p className="py-3 text-[0.875rem] text-ink-2">
              Aún no hay acciones. Cada suspensión, reactivación, cierre de sesiones, enlace o cambio de rol aparecerá
              aquí.
            </p>
          ) : (
            <ol>
              {recent.data.items.slice(0, RECENT).map((entry) => (
                <HistoryEntry key={entry.id} entry={entry} showTarget />
              ))}
            </ol>
          )}
        </section>
      )}
    </div>
  );
}

function Indicator({
  label,
  value,
  detail,
  className = '',
}: {
  label: string;
  value: number;
  detail: string;
  className?: string;
}) {
  return (
    <div className={`${card} flex flex-col gap-2.5 ${className}`}>
      <dt className="text-[0.8125rem] font-medium text-ink-2">{label}</dt>
      <dd className="numeral text-[3.5rem] leading-[0.88]">{formatCount(value)}</dd>
      <dd className="text-[0.8125rem] text-ink-3">{detail}</dd>
    </div>
  );
}

function Indicators({ data }: { data: AdminOverview }) {
  const signups = data.signups_last_30d.reduce((sum, d) => sum + d.count, 0);
  const pct = (n: number) => percentOf(n, data.users_total) ?? '0 %';
  return (
    <dl className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 xl:grid-cols-5">
      <Indicator label="Usuarios" value={data.users_total} detail={`+${formatCount(signups)} en los últimos 30 días`} />
      <Indicator
        label="Activos · 7 días"
        value={data.active_7d}
        detail={`${pct(data.active_7d)} de las cuentas`}
        className="max-md:order-2"
      />
      <Indicator
        label="Activos · 30 días"
        value={data.active_30d}
        detail={`${pct(data.active_30d)} de las cuentas`}
        className="max-md:order-3"
      />
      <Indicator
        label="Suspendidos"
        value={data.suspended_total}
        detail="Sin acceso a la app"
        className="max-md:order-1"
      />
      <Indicator
        label="Administradores"
        value={data.admins_total}
        detail={data.admins_total === 1 ? 'Solo tu cuenta' : 'Contándote a ti'}
        className="max-md:order-4 max-md:col-span-2"
      />
    </dl>
  );
}

function SignupsChart({ days }: { days: AdminOverview['signups_last_30d'] }) {
  const chart = signupChart(days);
  const peak = chart.bars.reduce((best, b) => (b.count > best.count ? b : best), chart.bars[0]);
  const today = chart.bars[chart.bars.length - 1];
  const summary =
    `Altas por día en los últimos 30 días: ${chart.total} en total` +
    (peak && peak.count > 0 ? `; el máximo, ${peak.count}, el ${formatDate(peak.date)}` : '') +
    (today ? `; hoy, ${today.count}.` : '.');
  return (
    <figure className={`${card} flex flex-col gap-5`} aria-labelledby="signups-title">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 id="signups-title" className="flex-1 text-[1.0625rem] font-semibold tracking-[-0.005em]">
          Altas por día
        </h2>
        <p className="text-[0.8125rem] text-ink-2 max-md:w-full">
          Últimos 30 días · {chart.total === 1 ? '1 alta' : `${formatCount(chart.total)} altas`}
        </p>
      </div>

      <div role="img" aria-label={summary} className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2 md:gap-x-3">
        {/* Eje Y (solo ≥ 768) y guías */}
        <div className="relative h-[156px] w-4 max-md:hidden" aria-hidden="true">
          {chart.ticks.map((t, i) => (
            <span
              key={t}
              className="absolute right-0 translate-y-1/2 text-[0.6875rem] font-medium text-ink-3 tnum"
              style={{ bottom: `${(i / (chart.ticks.length - 1)) * 100}%` }}
            >
              {t}
            </span>
          ))}
        </div>
        <div className="relative h-[156px] max-md:col-span-2">
          {chart.ticks.map((t, i) => (
            <span
              key={t}
              className="absolute inset-x-0 h-px bg-line"
              style={{ bottom: `${(i / (chart.ticks.length - 1)) * 100}%` }}
            />
          ))}
          <div className="absolute inset-0 flex items-end justify-between gap-[3px]">
            {chart.bars.map((b) => (
              <div key={b.date} className="relative flex h-full flex-1 items-end justify-center">
                {b.count > 0 ? (
                  <span
                    className="relative w-full max-w-3 rounded-t-[3px] bg-action"
                    style={{ height: `${Math.max(b.ratio * 100, 2)}%` }}
                  >
                    <span className="absolute bottom-full left-1/2 mb-1 -translate-x-1/2 text-[0.6875rem] font-medium text-ink-2 tnum max-md:hidden">
                      {b.count}
                    </span>
                  </span>
                ) : (
                  <span className="h-0.5 w-full max-w-3 bg-line" />
                )}
              </div>
            ))}
          </div>
        </div>
        {/* Eje X */}
        <div className="max-md:hidden" />
        <div className="relative mt-2 flex h-5 justify-between gap-[3px] max-md:col-span-2">
          {chart.bars.map((b) => (
            <span key={b.date} className="relative flex flex-1 justify-center">
              {b.label && (
                <span
                  className={`absolute top-0 whitespace-nowrap ${
                    b.isToday
                      ? 'right-0 text-[0.8125rem] font-medium text-solar-text'
                      : 'left-0 text-[0.6875rem] font-medium text-ink-3'
                  }`}
                >
                  {b.label}
                </span>
              )}
            </span>
          ))}
        </div>
      </div>

      <figcaption className="text-[0.8125rem] text-ink-3 max-md:hidden">
        Una barra por día, incluidos los días sin altas. La tabla equivalente queda disponible para lectores de
        pantalla.
      </figcaption>
      <table className="sr-only">
        <caption>Altas por día, últimos 30 días</caption>
        <thead>
          <tr>
            <th scope="col">Fecha</th>
            <th scope="col">Altas</th>
          </tr>
        </thead>
        <tbody>
          {chart.bars.map((b) => (
            <tr key={b.date}>
              <th scope="row">
                {formatDate(b.date)}
                {b.isToday ? ' (hoy)' : ''}
              </th>
              <td>{b.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}

function Usage({ data }: { data: AdminOverview }) {
  const rows = [
    { label: 'Horas registradas', value: formatHoursTotal(data.hours_tracked_total) },
    { label: 'Registros de tiempo', value: formatCount(data.time_entries_total) },
    { label: 'Empresas', value: formatCount(data.companies_total) },
    { label: 'Tareas', value: formatCount(data.tasks_total) },
  ];
  return (
    <section className={`${card} flex flex-col`} aria-labelledby="usage-title">
      <div className="flex flex-col gap-1 pb-3">
        <h2 id="usage-title" className="text-[1.0625rem] font-semibold tracking-[-0.005em]">
          Uso acumulado
        </h2>
        <p className="text-[0.8125rem] text-ink-2 max-md:hidden">Todas las cuentas, desde el inicio. Solo conteos.</p>
      </div>
      <dl>
        {rows.map((r) => (
          <div key={r.label} className="flex items-baseline gap-3 border-t border-line py-3.5">
            <dt className="flex-1 text-[0.9375rem] text-ink-2">{r.label}</dt>
            <dd className="numeral text-[1.5rem] leading-none font-bold">{r.value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function OverviewSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-4 md:gap-6">
      <span className="sr-only" role="status">
        Cargando
      </span>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 md:gap-4 xl:grid-cols-5">
        {Array.from({ length: 5 }, (_, i) => (
          <div key={i} className={`${card} flex flex-col gap-3 ${i === 4 ? 'max-md:col-span-2' : ''}`}>
            <Skeleton className="h-3.5 w-1/2" />
            <Skeleton className="h-12 w-1/3" />
            <Skeleton className="h-3 w-3/4" />
          </div>
        ))}
      </div>
      <div className="grid gap-4 md:gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className={`${card} flex flex-col gap-5`}>
          <Skeleton className="h-4 w-32" />
          <div className="flex h-[156px] items-end gap-[3px]">
            {[3, 6, 3, 9, 4, 2, 12, 5, 3, 7, 4, 6, 9, 3, 5, 2, 7, 4, 6, 3, 8, 3, 5, 6, 3, 2, 7, 4, 5, 3].map((h, i) => (
              <div
                key={i}
                aria-hidden="true"
                className="skeleton flex-1 rounded-[3px]"
                style={{ height: `${h * 8}%` }}
              />
            ))}
          </div>
          <Skeleton className="h-3 w-2/3" />
        </div>
        <div className={`${card} flex flex-col gap-4`}>
          <Skeleton className="h-4 w-28" />
          <Skeleton className="h-3 w-3/4" />
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="flex justify-between gap-3">
              <Skeleton className="h-3.5 w-2/5" />
              <Skeleton className="h-5 w-14" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
