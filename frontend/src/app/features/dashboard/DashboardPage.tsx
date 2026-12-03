import { ArrowRight, CalendarPlus, Plus } from 'lucide-react';
import type { CSSProperties, ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';

import { useCalendar, useCompanies, useDashboard } from '../../api/hooks';
import { TASK_STATUSES, type Dashboard } from '../../api/types';
import { errorMessage } from '../../api/client';
import {
  STATUS_LABELS,
  formatDateLong,
  formatDayMonth,
  formatDuration,
  formatMoney,
  formatTimeRange,
  formatWeekdayShort,
  plural,
} from '../../lib/format';
import { useDocumentTitle } from '../../lib/forms';
import { PERIOD_LABELS, detectPreset, periodFromParams, presetRange } from '../../lib/periods';
import { stickerFill, stickerTint } from '../../lib/stickers';
import { addDays, localDate, monthBounds, startOfWeek, todayIn, type DateStr } from '../../lib/zoned';
import { usePrefs } from '../../session';
import { Button, ButtonLink } from '../../ui/Button';
import { Card, CompanyDot, ErrorState, Figure, PageHeader, PhaseGlyph, Skeleton } from '../../ui/misc';
import { PeriodPicker } from '../shared/PeriodPicker';
import { useTimerControls, useTimerElapsed } from '../timer/TimerProvider';
import { EphemerisStrip } from './EphemerisStrip';
import { TuOrbita } from './TuOrbita';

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
  const { openStart, running } = useTimerControls();
  const runningSeconds = useTimerElapsed();

  const noCompanies = companies.data?.length === 0;
  const preset = detectPreset(from, to, today, weekStart);
  const periodLabel = preset === 'custom' ? 'Período elegido' : PERIOD_LABELS[preset];

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Dashboard"
        subtitle={<span className="first-letter:uppercase">{formatDateLong(today)}</span>}
        actions={
          <>
            <PeriodPicker from={from} to={to} onChange={(a, b) => setParams({ from: a, to: b }, { replace: true })} />
            <ButtonLink to="/app/calendar?view=week&new=1" variant="secondary" className="max-sm:hidden">
              <CalendarPlus className="size-[18px]" strokeWidth={1.75} aria-hidden="true" /> Planificar
            </ButtonLink>
            <ButtonLink to="/app/activities?log=1" variant="primary">
              <Plus className="size-[18px]" strokeWidth={1.75} aria-hidden="true" /> Registrar horas
            </ButtonLink>
          </>
        }
      />

      {noCompanies && <Onboarding />}

      {dashboard.isError ? (
        <ErrorState message={errorMessage(dashboard.error)} onRetry={() => void dashboard.refetch()} />
      ) : !dashboard.data ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-[132px] rounded-[var(--radius-card)]" />
          ))}
        </div>
      ) : (
        <Kpis
          data={dashboard.data}
          today={today}
          todayEntries={strip.data?.entries.filter((e) => localDate(e.started_at, tz) === today).length}
          periodLabel={periodLabel}
        />
      )}

      {dashboard.data && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.08fr)_minmax(0,1fr)]">
          <TuOrbita
            rows={dashboard.data.by_company}
            recentEntries={strip.data?.entries ?? []}
            running={running}
            runningSeconds={runningSeconds}
            subtitle={`${periodLabel} · ${formatDuration(dashboard.data.totals.duration_seconds)} en ${plural(
              dashboard.data.by_company.filter((c) => c.duration_seconds > 0).length,
              'empresa',
              'empresas',
            )}`}
          />
          <Panel
            title="Por empresa"
            id="company-title"
            action={
              <Link
                to={`/app/reports?from=${from}&to=${to}`}
                className="touch-target inline-flex items-center text-[0.8125rem] font-medium underline"
              >
                Ver reportes
              </Link>
            }
          >
            <ByCompany data={dashboard.data} />
          </Panel>
        </div>
      )}

      <Panel
        title="Efemérides · últimos 7 días"
        id="eph-title"
        action={
          <Link
            to="/app/calendar?view=week"
            className="touch-target inline-flex items-center text-[0.8125rem] font-medium underline"
          >
            Abrir calendario
          </Link>
        }
      >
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
      </Panel>

      {dashboard.data && (
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)]">
          <Panel title="Horas por día" id="daily-title">
            <DailyBars data={dashboard.data} today={today} />
          </Panel>
          <Panel
            title="Próximos bloques"
            id="upcoming-title"
            action={
              <Link
                to="/app/calendar?view=week"
                className="touch-target inline-flex items-center text-[0.8125rem] font-medium underline"
              >
                Planificar
              </Link>
            }
          >
            {dashboard.data.upcoming.length === 0 ? (
              <div className="flex flex-col items-start gap-3 py-2 text-ink-2">
                <p>No tienes bloques planificados próximamente.</p>
                <ButtonLink to="/app/calendar?view=week&new=1" size="sm">
                  <CalendarPlus className="size-4" strokeWidth={1.75} aria-hidden="true" /> Planificar un bloque
                </ButtonLink>
              </div>
            ) : (
              <Upcoming data={dashboard.data} today={today} />
            )}
          </Panel>
          <Panel title="Actividades por estado" id="status-title">
            <StatusCounts data={dashboard.data} />
            {!noCompanies && !running && (
              <Button variant="secondary" size="sm" className="mt-5" onClick={() => openStart()}>
                Iniciar cronómetro
              </Button>
            )}
          </Panel>
        </div>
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
    <Card aria-labelledby={id}>
      <div className="mb-5 flex items-baseline justify-between gap-3">
        <h2 id={id} className="text-[1.0625rem] font-semibold tracking-[-0.01em]">
          {title}
        </h2>
        {action}
      </div>
      {children}
    </Card>
  );
}

function shortDate(date: DateStr): string {
  return `${formatWeekdayShort(date).replace('.', '')} ${formatDayMonth(date)}`;
}

function Kpis({
  data,
  today,
  todayEntries,
  periodLabel,
}: {
  data: Dashboard;
  today: DateStr;
  todayEntries?: number;
  periodLabel: string;
}) {
  const { currency, weekStart } = usePrefs();
  const weekFrom = startOfWeek(today, weekStart);
  const items = [
    {
      label: 'Hoy',
      value: formatDuration(data.kpis.today_seconds),
      note: todayEntries === undefined ? ' ' : `En ${plural(todayEntries, 'registro', 'registros')}`,
    },
    {
      label: 'Esta semana',
      value: formatDuration(data.kpis.week_seconds),
      note: `${shortDate(weekFrom)} – hoy`,
    },
    {
      label: 'Este mes',
      value: formatDuration(data.kpis.month_seconds),
      note: `Desde el ${formatDayMonth(monthBounds(today)[0])}`,
    },
  ];
  const amounts = data.totals.amounts.length === 0 ? [{ currency, amount: '0' }] : data.totals.amounts;
  return (
    <dl className="grid grid-cols-2 gap-4 lg:grid-cols-[1fr_1fr_1fr_1.25fr]">
      {items.map((item) => (
        <div key={item.label} className="rounded-[var(--radius-card)] bg-surface px-5 pt-5 pb-4">
          <dt className="text-[0.8125rem] font-medium text-ink-2">{item.label}</dt>
          <dd className="@container mt-2 [--fig:2.75rem] sm:[--fig:3.25rem]">
            <Figure value={item.value} className="" style={fitFigure(item.value)} />
            <span className="mt-2 block text-[0.75rem] text-ink-3 tnum">{item.note}</span>
          </dd>
        </div>
      ))}
      <div className="space rounded-[var(--radius-card)] bg-[#0d0d12] px-5 pt-5 pb-4">
        <dt className="text-[0.8125rem] font-medium text-ink-2">Ingresos del período</dt>
        <dd className="@container mt-2 [--fig:2.75rem] sm:[--fig:3.25rem]">
          {amounts.map((a) => {
            const value = formatMoney(a.amount, a.currency);
            return (
              <Figure
                key={a.currency}
                value={value}
                className="block"
                style={fitFigure(value, 0.45)}
                unitClassName="text-[0.45em] mr-1"
              />
            );
          })}
          <span className="mt-2 block text-[0.75rem] text-ink-3">
            {amounts.map((a) => a.currency).join(' · ')} · {periodLabel.toLowerCase()}
          </span>
        </dd>
      </div>
    </dl>
  );
}

/**
 * Cifra grande que cabe en su tarjeta: el tamaño de diseño (--fig) o, si la cifra es larga
 * (importes de siete u ocho dígitos en móvil), el que la deja dentro del ancho del contenedor.
 * El ancho se estima en em con las proporciones de la tipografía condensada de las cifras:
 * dígito ≈ 0.45em, separador ≈ 0.2em, y las unidades (h, min, $) a su escala reducida.
 */
function fitFigure(value: string, unitScale = 0.42): CSSProperties {
  let ems = 0;
  for (const ch of value) {
    if (/\d/.test(ch)) ems += 0.45;
    else if (/[.,:]/.test(ch)) ems += 0.2;
    else if (/\s/.test(ch)) ems += 0.25 * unitScale;
    else ems += 0.55 * unitScale;
  }
  return { fontSize: `min(var(--fig), calc(100cqi / ${(Math.max(ems, 1) * 1.05).toFixed(2)}))` };
}

function ByCompany({ data }: { data: Dashboard }) {
  const rows = [...data.by_company].sort((a, b) => b.duration_seconds - a.duration_seconds);
  if (rows.length === 0) return <p className="py-8 text-center text-ink-3">Sin horas registradas en este período.</p>;
  const max = rows[0].duration_seconds || 1;
  const amounts = data.totals.amounts;
  return (
    <div>
      <ul className="flex flex-col gap-5">
        {rows.map((row) => (
          <li key={row.company.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-x-6 gap-y-2">
            <Link
              to={`/app/companies?id=${row.company.id}`}
              className="touch-target flex min-w-0 items-center gap-2.5 text-[0.9375rem] font-medium hover:underline"
            >
              <CompanyDot color={row.company.color} className="size-[18px]" />
              <span className="truncate">{row.company.name}</span>
            </Link>
            <Figure
              value={formatDuration(row.duration_seconds)}
              className="row-span-2 self-center text-right text-[1.75rem] justify-end"
              unitClassName="text-[0.75em] font-bold"
            />
            <div className="h-2.5 rounded-full bg-sunken" aria-hidden="true">
              <div
                className="h-full rounded-full border-[1.5px] border-ink"
                style={{
                  width: `${Math.max(4, (row.duration_seconds / max) * 100)}%`,
                  background: stickerFill(row.company.color),
                }}
              />
            </div>
            <span className="col-start-2 -mt-1 text-right text-[0.8125rem] text-ink-2 tnum">
              {formatMoney(row.amount, row.company.currency)}
            </span>
          </li>
        ))}
      </ul>
      <div className="mt-6 flex items-baseline gap-6 border-t border-line pt-4">
        <span className="flex-1 text-[0.9375rem] font-medium">Total</span>
        <Figure
          value={formatDuration(data.totals.duration_seconds)}
          className="text-[1.75rem]"
          unitClassName="text-[0.75em] font-bold"
        />
        <span className="flex flex-col items-end text-[0.9375rem] font-semibold tnum">
          {amounts.map((a) => (
            <span key={a.currency}>{formatMoney(a.amount, a.currency)}</span>
          ))}
        </span>
      </div>
    </div>
  );
}

/** «7 h 30» encima de la barra; «45 min» si no llega a la hora. */
function barLabel(seconds: number): string {
  const text = formatDuration(seconds);
  return text.includes(' h ') ? text.replace(' min', '') : text;
}

function DailyBars({ data, today }: { data: Dashboard; today: DateStr }) {
  const max = Math.max(...data.daily.map((d) => d.duration_seconds), 0);
  if (max === 0) {
    return <p className="py-8 text-center text-ink-3">Sin horas registradas en este período.</p>;
  }
  const compact = data.daily.length > 10;
  const labelEvery = Math.ceil(data.daily.length / 10);
  return (
    <ol className="flex h-56 items-end gap-1.5 sm:gap-3" aria-label="Horas por día">
      {data.daily.map((d, i) => {
        const isToday = d.date === today;
        const future = d.date > today;
        const pct = (d.duration_seconds / max) * 100;
        return (
          <li
            key={d.date}
            tabIndex={0}
            aria-label={`${formatDayMonth(d.date)}: ${formatDuration(d.duration_seconds)}`}
            className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2 rounded-md outline-offset-2"
          >
            {!compact && d.duration_seconds > 0 && (
              <span
                className={`text-[0.6875rem] font-medium whitespace-nowrap tnum ${isToday ? 'text-solar-text' : 'text-ink-2'}`}
                aria-hidden="true"
              >
                {barLabel(d.duration_seconds)}
              </span>
            )}
            <span
              className={`w-full max-w-7 rounded-full transition-opacity duration-120 group-hover:opacity-80 ${
                isToday ? 'border-[1.5px] border-ink bg-solar' : 'bg-ink'
              } ${d.duration_seconds === 0 ? 'bg-line' : ''}`}
              style={{ height: d.duration_seconds > 0 ? `max(6px, ${pct * 0.78}%)` : 3 }}
              aria-hidden="true"
            />
            <span
              className={`text-[0.75rem] font-medium uppercase tnum ${isToday ? 'text-solar-text' : future ? 'text-ink-3' : 'text-ink-2'}`}
              aria-hidden="true"
            >
              {compact
                ? i % labelEvery === 0
                  ? d.date.slice(8)
                  : ''
                : formatWeekdayShort(d.date).replace('.', '').charAt(0)}
            </span>
            <span className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 rounded-full bg-[#0d0d12] px-2.5 py-1 text-[0.75rem] whitespace-nowrap text-white group-hover:block group-focus-visible:block tnum">
              {formatDayMonth(d.date)} · {formatDuration(d.duration_seconds)}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Upcoming({ data, today }: { data: Dashboard; today: DateStr }) {
  const { tz, timeFormat } = usePrefs();
  return (
    <ul className="flex flex-col gap-3">
      {data.upcoming.slice(0, 4).map((event) => {
        const day = localDate(event.starts_at, tz);
        const color = event.company?.color;
        return (
          <li key={event.id}>
            <Link
              to={`/app/calendar?view=day&date=${day}`}
              className="block rounded-[14px] border-[1.5px] border-dashed border-ink px-4 py-3"
              style={{ background: color ? stickerTint(color) : 'var(--color-sunken)' } as CSSProperties}
            >
              <span className="flex items-baseline justify-between gap-2 text-[0.75rem] tnum">
                <span className={`font-semibold capitalize ${day === today ? 'text-solar-text' : ''}`}>
                  {day === today ? 'Hoy' : shortDate(day)}
                </span>
                <span className="text-ink-2">{formatTimeRange(event.starts_at, event.ends_at, tz, timeFormat)}</span>
              </span>
              <span className="mt-1 block text-[0.875rem] leading-snug font-medium">{event.title}</span>
              <span className="mt-1.5 flex items-center gap-1.5 text-[0.75rem] text-ink-2">
                {event.company && <CompanyDot color={event.company.color} />}
                {event.company?.name ?? 'Sin empresa'}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

const statusBar: Record<string, string> = {
  pending: 'bg-surface',
  in_progress: 'bg-paper-200',
  completed: 'bg-ink',
  delivered: 'bg-success',
  cancelled: 'bg-surface',
};

function StatusCounts({ data }: { data: Dashboard }) {
  const total = TASK_STATUSES.reduce((sum, s) => sum + data.tasks_by_status[s], 0);
  return (
    <>
      {total > 0 && (
        <div className="mb-5 flex h-3.5 gap-1" aria-hidden="true">
          {TASK_STATUSES.filter((s) => data.tasks_by_status[s] > 0).map((s) => (
            <span
              key={s}
              className={`rounded-full border-[1.5px] border-ink ${statusBar[s]}`}
              style={{ flexGrow: data.tasks_by_status[s], flexBasis: 8 }}
            />
          ))}
        </div>
      )}
      <ul className="flex flex-col">
        {TASK_STATUSES.map((status) => (
          <li key={status}>
            <Link
              to={`/app/activities?status=${status}`}
              className="touch-target -mx-2 flex items-center gap-3 rounded-[10px] px-2 py-2 text-[0.875rem] transition-colors duration-120 hover:bg-sunken"
            >
              <PhaseGlyph status={status} />
              <span className="flex-1">{STATUS_LABELS[status]}</span>
              <span className="numeral text-[1.5rem]">
                {data.tasks_by_status[status]}
                <span className="sr-only"> {data.tasks_by_status[status] === 1 ? 'actividad' : 'actividades'}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

function Onboarding() {
  const steps = [
    { n: '01', title: 'Crea una empresa', text: 'A quién le facturas, con su tarifa por hora y moneda.' },
    { n: '02', title: 'Registra tus horas', text: 'Con el cronómetro o a mano, aunque cruces la medianoche.' },
    { n: '03', title: 'Exporta la cuenta de cobro', text: 'Un PDF por empresa y período, listo para enviar.' },
  ];
  return (
    <section
      aria-labelledby="onboarding-title"
      className="rounded-[var(--radius-card)] border-[1.5px] border-ink bg-surface p-6 sm:p-8"
    >
      <h2 id="onboarding-title" className="display text-[2.25rem]">
        Empieza en tres pasos
      </h2>
      <ol className="mt-6 grid gap-5 sm:grid-cols-3">
        {steps.map((s) => (
          <li key={s.n} className="rounded-[16px] bg-ground p-4">
            <span className="numeral text-[2rem]">{s.n}</span>
            <p className="mt-2 font-semibold">{s.title}</p>
            <p className="mt-1 text-[0.875rem] text-ink-2">{s.text}</p>
          </li>
        ))}
      </ol>
      <ButtonLink to="/app/companies?new=1" variant="primary" className="mt-6">
        Crear mi primera empresa <ArrowRight className="size-4" strokeWidth={1.75} aria-hidden="true" />
      </ButtonLink>
    </section>
  );
}
