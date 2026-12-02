import { CalendarPlus, Clock3, Plus } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';

import { useCalendar, useCompanies, useDashboard } from '../../api/hooks';
import { TASK_STATUSES, type Dashboard } from '../../api/types';
import { errorMessage } from '../../api/client';
import {
  formatDateLong,
  formatDayMonth,
  formatDuration,
  formatMoney,
  formatTimeRange,
  formatWeekdayShort,
} from '../../lib/format';
import { useDocumentTitle } from '../../lib/forms';
import { periodFromParams, presetRange } from '../../lib/periods';
import { addDays, localDate, todayIn } from '../../lib/zoned';
import { usePrefs } from '../../session';
import { Button, ButtonLink } from '../../ui/Button';
import { CompanyDot, ErrorState, PageHeader, Skeleton, StatusPill } from '../../ui/misc';
import { PeriodPicker } from '../shared/PeriodPicker';
import { useTimerControls } from '../timer/TimerProvider';
import { EphemerisStrip } from './EphemerisStrip';

export default function DashboardPage() {
  useDocumentTitle('Dashboard');
  const { tz, weekStart } = usePrefs();
  const today = todayIn(tz);
  const [params, setParams] = useSearchParams();
  const [from, to] = periodFromParams(
    params.get('from'),
    params.get('to'),
    presetRange('this_month', today, weekStart),
  );

  const dashboard = useDashboard(from, to);
  const companies = useCompanies('active');
  const stripFrom = addDays(today, -6);
  const strip = useCalendar(stripFrom, today);
  const { openStart } = useTimerControls();

  const noCompanies = companies.data?.length === 0;

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Dashboard"
        subtitle={formatDateLong(today)}
        actions={
          <>
            <PeriodPicker from={from} to={to} onChange={(a, b) => setParams({ from: a, to: b }, { replace: true })} />
            <ButtonLink to="/app/activities?log=1" variant="secondary">
              <Plus className="size-4" aria-hidden="true" /> Registrar horas
            </ButtonLink>
          </>
        }
      />

      {noCompanies && <Onboarding />}

      {dashboard.isError ? (
        <ErrorState message={errorMessage(dashboard.error)} onRetry={() => void dashboard.refetch()} />
      ) : !dashboard.data ? (
        <Skeleton className="h-[108px]" />
      ) : (
        <Kpis data={dashboard.data} />
      )}

      <section aria-labelledby="eph-title" className="rounded-xl border border-line bg-surface/40 p-5">
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="eph-title" className="label-caps text-ink-2">
            Efemérides · últimos 7 días
          </h2>
          <Link
            to="/app/calendar?view=week"
            className="text-[0.8125rem] text-ink-2 underline-offset-4 hover:text-ink hover:underline"
          >
            Abrir calendario
          </Link>
        </div>
        {strip.data ? (
          <EphemerisStrip
            from={stripFrom}
            to={today}
            entries={strip.data.entries}
            planned={strip.data.planned}
            today={today}
          />
        ) : strip.isError ? (
          <ErrorState message={errorMessage(strip.error)} onRetry={() => void strip.refetch()} />
        ) : (
          <Skeleton className="h-64" />
        )}
      </section>

      {dashboard.data && (
        <>
          <div className="grid gap-6 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
            <Panel title="Horas por día" id="daily-title">
              <DailyBars data={dashboard.data} />
            </Panel>
            <Panel title="Por empresa" id="company-title">
              <ByCompany data={dashboard.data} />
            </Panel>
          </div>
          <div className="grid gap-6 xl:grid-cols-2">
            <Panel
              title="Próximos bloques planificados"
              id="upcoming-title"
              action={
                <Link
                  to="/app/calendar?view=week"
                  className="text-[0.8125rem] text-ink-2 hover:text-ink hover:underline"
                >
                  Planificar
                </Link>
              }
            >
              {dashboard.data.upcoming.length === 0 ? (
                <div className="flex flex-col items-start gap-3 py-2 text-ink-2">
                  <p>No tienes bloques planificados próximamente.</p>
                  <ButtonLink to="/app/calendar?view=week&new=1" size="sm">
                    <CalendarPlus className="size-4" aria-hidden="true" /> Planificar un bloque
                  </ButtonLink>
                </div>
              ) : (
                <Upcoming data={dashboard.data} />
              )}
            </Panel>
            <Panel title="Actividades por estado" id="status-title">
              <StatusCounts data={dashboard.data} />
              {!noCompanies && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="mt-3 -ml-3"
                  onClick={() => openStart()}
                  icon={<Clock3 className="size-4" aria-hidden="true" />}
                >
                  Iniciar cronómetro
                </Button>
              )}
            </Panel>
          </div>
        </>
      )}
    </div>
  );
}

function Panel({
  title,
  id,
  action,
  children,
}: {
  title: string;
  id: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={id} className="min-w-0 rounded-xl border border-line p-5">
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 id={id} className="label-caps text-ink-2">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Kpis({ data }: { data: Dashboard }) {
  const { currency } = usePrefs();
  const items = [
    { label: 'Hoy', value: formatDuration(data.kpis.today_seconds) },
    { label: 'Esta semana', value: formatDuration(data.kpis.week_seconds) },
    { label: 'Este mes', value: formatDuration(data.kpis.month_seconds) },
  ];
  return (
    <dl className="grid grid-cols-2 border-y border-line lg:grid-cols-4">
      {items.map((item, i) => (
        <div
          key={item.label}
          className={`border-line px-1 py-4 sm:px-5 ${i % 2 === 1 ? 'border-l' : ''} ${i === 2 ? 'max-lg:border-t lg:border-l' : ''}`}
        >
          <dt className="label-caps text-ink-3">{item.label}</dt>
          <dd className="mt-2 text-[1.75rem] font-semibold leading-none tracking-[-0.02em] tnum">{item.value}</dd>
        </div>
      ))}
      <div className="border-l border-line px-1 py-4 max-lg:border-t sm:px-5">
        <dt className="label-caps text-brass">Ingresos del período</dt>
        <dd className="mt-2 flex flex-col gap-1">
          {data.totals.amounts.length === 0 ? (
            <span className="text-[1.75rem] font-semibold leading-none tracking-[-0.02em] text-brass-light tnum">
              {formatMoney('0', currency)}
            </span>
          ) : (
            data.totals.amounts.map((a) => (
              <span
                key={a.currency}
                className="text-[1.75rem] font-semibold leading-none tracking-[-0.02em] text-brass-light tnum"
              >
                {formatMoney(a.amount, a.currency)}
              </span>
            ))
          )}
          <span className="text-[0.8125rem] text-ink-3 tnum">
            {formatDuration(data.totals.duration_seconds)} facturables
          </span>
        </dd>
      </div>
    </dl>
  );
}

function niceStep(maxHours: number): number {
  if (maxHours <= 4) return 1;
  if (maxHours <= 8) return 2;
  if (maxHours <= 16) return 4;
  return Math.ceil(maxHours / 4 / 4) * 4;
}

function DailyBars({ data }: { data: Dashboard }) {
  const max = Math.max(...data.daily.map((d) => d.duration_seconds), 0);
  if (max === 0) {
    return <p className="py-8 text-center text-ink-3">Sin horas registradas en este período.</p>;
  }
  const step = niceStep(max / 3600);
  const top = Math.max(step, Math.ceil(max / 3600 / step) * step);
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step);
  const labelEvery = Math.ceil(data.daily.length / 10);

  return (
    <div className="grid grid-cols-[2rem_1fr] gap-x-2">
      <div className="relative h-48 text-right text-[0.75rem] text-ink-3 tnum" aria-hidden="true">
        {ticks.map((t) => (
          <span key={t} className="absolute right-0 translate-y-1/2" style={{ bottom: `${(t / top) * 100}%` }}>
            {t} h
          </span>
        ))}
      </div>
      <div className="relative h-48">
        {ticks.map((t) => (
          <span
            key={t}
            className="absolute inset-x-0 border-t border-line"
            style={{ bottom: `${(t / top) * 100}%` }}
            aria-hidden="true"
          />
        ))}
        <ol className="absolute inset-0 flex items-end gap-[2px]" aria-label="Horas por día">
          {data.daily.map((d) => (
            <li
              key={d.date}
              tabIndex={0}
              aria-label={`${formatDayMonth(d.date)}: ${formatDuration(d.duration_seconds)}`}
              className="group relative flex h-full flex-1 items-end rounded-sm outline-offset-1"
            >
              <span
                className="w-full rounded-t-[3px] bg-ink-2/70 transition-colors duration-120 group-hover:bg-ink group-focus-visible:bg-ink"
                style={{
                  height: `${(d.duration_seconds / 3600 / top) * 100}%`,
                  minHeight: d.duration_seconds > 0 ? 2 : 0,
                }}
              />
              <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded-md border border-line-strong bg-raised px-2 py-1 text-[0.75rem] whitespace-nowrap shadow-float group-hover:block group-focus-visible:block tnum">
                {formatDayMonth(d.date)} · {formatDuration(d.duration_seconds)}
              </span>
            </li>
          ))}
        </ol>
      </div>
      <div />
      <div className="mt-2 flex gap-[2px] text-[0.75rem] text-ink-3 tnum" aria-hidden="true">
        {data.daily.map((d, i) => (
          <span key={d.date} className="flex-1 overflow-visible text-center whitespace-nowrap">
            {i % labelEvery === 0 ? (data.daily.length <= 7 ? formatWeekdayShort(d.date) : d.date.slice(8)) : ''}
          </span>
        ))}
      </div>
    </div>
  );
}

function ByCompany({ data }: { data: Dashboard }) {
  const rows = [...data.by_company].sort((a, b) => b.duration_seconds - a.duration_seconds);
  if (rows.length === 0) return <p className="py-8 text-center text-ink-3">Sin horas registradas en este período.</p>;
  const max = rows[0].duration_seconds || 1;
  return (
    <ul className="flex flex-col gap-4">
      {rows.map((row) => (
        <li key={row.company.id}>
          <div className="flex items-baseline gap-3 text-[0.9375rem]">
            <Link
              to={`/app/companies?id=${row.company.id}`}
              className="flex min-w-0 flex-1 items-center gap-2 hover:underline"
            >
              <CompanyDot color={row.company.color} />
              <span className="truncate">{row.company.name}</span>
            </Link>
            <span className="text-ink-2 tnum">{formatDuration(row.duration_seconds)}</span>
            <span className="w-28 text-right font-medium tnum">{formatMoney(row.amount, row.company.currency)}</span>
          </div>
          <div className="mt-1.5 h-1.5 rounded-full bg-surface" aria-hidden="true">
            <div
              className="h-full rounded-full"
              style={{ width: `${(row.duration_seconds / max) * 100}%`, background: row.company.color }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

function Upcoming({ data }: { data: Dashboard }) {
  const { tz, timeFormat } = usePrefs();
  return (
    <ul className="divide-y divide-line">
      {data.upcoming.map((event) => {
        const day = localDate(event.starts_at, tz);
        return (
          <li key={event.id}>
            <Link
              to={`/app/calendar?view=day&date=${day}`}
              className="flex items-center gap-4 py-3 hover:bg-surface/60"
            >
              <span className="w-16 shrink-0 text-[0.8125rem] text-ink-3 tnum">
                <span className="capitalize">{formatWeekdayShort(day)}</span> {formatDayMonth(day)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium">{event.title}</span>
                <span className="flex items-center gap-1.5 text-[0.8125rem] text-ink-2">
                  {event.company && <CompanyDot color={event.company.color} />}
                  {event.company?.name ?? 'Sin empresa'}
                </span>
              </span>
              <span className="text-[0.8125rem] text-ink-2 tnum">
                {formatTimeRange(event.starts_at, event.ends_at, tz, timeFormat)}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function StatusCounts({ data }: { data: Dashboard }) {
  return (
    <ul className="divide-y divide-line">
      {TASK_STATUSES.map((status) => (
        <li key={status}>
          <Link
            to={`/app/activities?status=${status}`}
            className="flex items-center justify-between py-2.5 hover:bg-surface/60"
          >
            <StatusPill status={status} />
            <span className="font-semibold tnum">
              {data.tasks_by_status[status]}
              <span className="sr-only"> {data.tasks_by_status[status] === 1 ? 'actividad' : 'actividades'}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Onboarding() {
  const steps = [
    { n: '1', title: 'Crea una empresa', text: 'A quién le facturas, con su tarifa por hora y moneda.' },
    { n: '2', title: 'Registra tus horas', text: 'Con el cronómetro o a mano, aunque cruces la medianoche.' },
    { n: '3', title: 'Exporta la cuenta de cobro', text: 'Un PDF por empresa y período, listo para enviar.' },
  ];
  return (
    <section aria-labelledby="onboarding-title" className="rounded-xl border border-brass/35 bg-brass-deep/35 p-6">
      <h2 id="onboarding-title" className="text-lg font-semibold">
        Empieza en tres pasos
      </h2>
      <ol className="mt-4 grid gap-5 sm:grid-cols-3">
        {steps.map((s) => (
          <li key={s.n} className="flex gap-3">
            <span className="grid size-7 shrink-0 place-items-center rounded-full border border-brass/60 text-[0.8125rem] font-semibold text-brass-light tnum">
              {s.n}
            </span>
            <div>
              <p className="font-semibold">{s.title}</p>
              <p className="mt-0.5 text-[0.875rem] text-ink-2">{s.text}</p>
            </div>
          </li>
        ))}
      </ol>
      <ButtonLink to="/app/companies?new=1" variant="primary" className="mt-5">
        <Plus className="size-4" aria-hidden="true" /> Crear mi primera empresa
      </ButtonLink>
    </section>
  );
}
