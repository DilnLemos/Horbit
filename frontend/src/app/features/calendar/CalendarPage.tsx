import { CalendarPlus, ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';

import { errorMessage } from '../../api/client';
import { useCalendar } from '../../api/hooks';
import type { CalendarView, PlannedEvent, TimeEntry } from '../../api/types';
import { formatDateLong, formatDayMonth, formatMonthYear } from '../../lib/format';
import { useDocumentTitle } from '../../lib/forms';
import { addDays, addMonths, monthBounds, startOfWeek, todayIn, type DateStr } from '../../lib/zoned';
import { usePrefs } from '../../session';
import { Button, IconButton } from '../../ui/Button';
import { ErrorState, PageHeader, Segmented, Skeleton } from '../../ui/misc';
import { useToast } from '../../ui/Toast';
import { EntryDialog } from '../entries/EntryDialog';
import { MonthView } from './MonthView';
import { PlannedDetail } from './PlannedDetail';
import { PlannedDialog, type PlannedDefaults } from './PlannedDialog';
import { TimeGrid } from './TimeGrid';

const VIEWS: CalendarView[] = ['month', 'week', 'day'];

function rangeFor(view: CalendarView, date: DateStr, weekStart: 'monday' | 'sunday'): [DateStr, DateStr] {
  if (view === 'day') return [date, date];
  if (view === 'week') {
    const from = startOfWeek(date, weekStart);
    return [from, addDays(from, 6)];
  }
  const [first, last] = monthBounds(date);
  const from = startOfWeek(first, weekStart);
  return [from, addDays(startOfWeek(last, weekStart), 6)];
}

export default function CalendarPage() {
  useDocumentTitle('Calendario');
  const { tz, weekStart, calendarView } = usePrefs();
  const today = todayIn(tz);
  const [params, setParams] = useSearchParams();
  const rawView = params.get('view') as CalendarView | null;
  const view: CalendarView = rawView && VIEWS.includes(rawView) ? rawView : calendarView;
  const rawDate = params.get('date');
  const date = rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) ? rawDate : today;
  const [from, to] = rangeFor(view, date, weekStart);
  const calendar = useCalendar(from, to);

  const [creating, setCreating] = useState<PlannedDefaults | null>(params.get('new') === '1' ? { date } : null);
  const [openPlanned, setOpenPlanned] = useState<PlannedEvent | null>(null);
  const [openEntry, setOpenEntry] = useState<TimeEntry | null>(null);
  const toast = useToast();
  // El registro en curso se gestiona desde el cronómetro.
  const showEntry = (entry: TimeEntry) =>
    entry.ended_at ? setOpenEntry(entry) : toast('Este registro está en curso: detén el cronómetro para editarlo.');

  const go = (nextView: CalendarView, nextDate: DateStr) =>
    setParams({ view: nextView, date: nextDate }, { replace: true });
  const step = (dir: 1 | -1) =>
    go(view, view === 'month' ? addMonths(date, dir) : addDays(date, dir * (view === 'week' ? 7 : 1)));

  const title =
    view === 'month'
      ? formatMonthYear(date)
      : view === 'week'
        ? `${formatDayMonth(from)} – ${formatDayMonth(to)} ${to.slice(0, 4)}`
        : formatDateLong(date);

  // El bloque abierto se refresca con los datos nuevos tras editarlo o convertirlo.
  const currentPlanned = openPlanned && (calendar.data?.planned.find((p) => p.id === openPlanned.id) ?? openPlanned);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="Calendario"
        subtitle="Lo planificado, en trazo discontinuo; lo trabajado, en sólido."
        actions={
          <Button
            variant="primary"
            onClick={() => setCreating({ date: view === 'month' ? today : date })}
            icon={<CalendarPlus className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />}
          >
            Planificar bloque
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-2">
          <IconButton
            label={view === 'month' ? 'Mes anterior' : view === 'week' ? 'Semana anterior' : 'Día anterior'}
            outlined
            className="size-11"
            onClick={() => step(-1)}
          >
            <ChevronLeft className="size-5" strokeWidth={1.75} aria-hidden="true" />
          </IconButton>
          <IconButton
            label={view === 'month' ? 'Mes siguiente' : view === 'week' ? 'Semana siguiente' : 'Día siguiente'}
            outlined
            className="size-11"
            onClick={() => step(1)}
          >
            <ChevronRight className="size-5" strokeWidth={1.75} aria-hidden="true" />
          </IconButton>
          <Button variant="secondary" onClick={() => go(view, today)} disabled={date === today && view !== 'month'}>
            Hoy
          </Button>
        </div>
        <h2
          className="min-w-0 flex-1 text-[1.375rem] font-semibold tracking-[-0.01em] first-letter:uppercase tnum"
          aria-live="polite"
        >
          {title}
        </h2>
        <Segmented
          label="Vista"
          value={view}
          onChange={(v) => go(v, date)}
          options={[
            { value: 'month', label: 'Mes' },
            { value: 'week', label: 'Semana' },
            { value: 'day', label: 'Día' },
          ]}
        />
      </div>

      {calendar.isError ? (
        <ErrorState message={errorMessage(calendar.error)} onRetry={() => void calendar.refetch()} />
      ) : !calendar.data ? (
        <Skeleton className="h-[60dvh] rounded-[var(--radius-card)]" />
      ) : view === 'month' ? (
        <MonthView
          from={from}
          to={to}
          month={date.slice(0, 7)}
          today={today}
          entries={calendar.data.entries}
          planned={calendar.data.planned}
          onOpenDay={(d) => go('day', d)}
          onOpenPlanned={setOpenPlanned}
          onOpenEntry={showEntry}
        />
      ) : (
        <TimeGrid
          days={view === 'week' ? Array.from({ length: 7 }, (_, i) => addDays(from, i)) : [date]}
          today={today}
          entries={calendar.data.entries}
          planned={calendar.data.planned}
          onOpenPlanned={setOpenPlanned}
          onOpenEntry={showEntry}
          onCreateAt={(d, start, end) => setCreating({ date: d, start, end })}
          onOpenDay={view === 'week' ? (d) => go('day', d) : undefined}
        />
      )}

      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[0.8125rem] text-ink-2">
        <span className="inline-flex items-center gap-2" aria-hidden="true">
          <span className="h-3 w-5 rounded-[4px] border-[1.5px] border-ink bg-[#6f7cff]" /> Trabajado
        </span>
        <span className="inline-flex items-center gap-2" aria-hidden="true">
          <span className="h-3 w-5 rounded-[4px] border-[1.5px] border-dashed border-ink bg-[#e3e6ff]" /> Planificado
        </span>
        <span className="inline-flex items-center gap-2" aria-hidden="true">
          <span className="h-3 w-5 rounded-[4px] border-[1.5px] border-ink bg-solar" /> En marcha
        </span>
        <span className="sm:ml-auto">Haz clic en un hueco de la rejilla para planificar a esa hora.</span>
      </div>

      {creating && <PlannedDialog defaults={creating} onClose={() => setCreating(null)} />}
      {currentPlanned && <PlannedDetail event={currentPlanned} onClose={() => setOpenPlanned(null)} />}
      {openEntry && <EntryDialog entry={openEntry} onClose={() => setOpenEntry(null)} />}
    </div>
  );
}
