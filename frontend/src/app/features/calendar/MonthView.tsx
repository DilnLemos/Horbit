import type { PlannedEvent, TimeEntry } from '../../api/types';
import { formatTime, formatWeekdayShort } from '../../lib/format';
import { segmentsForDay } from '../../lib/timeline';
import { daysBetween, type DateStr } from '../../lib/zoned';
import { usePrefs } from '../../session';
import { withAlpha } from './TimeGrid';

const MAX_ITEMS = 3;

interface Props {
  from: DateStr;
  to: DateStr;
  month: string; // AAAA-MM
  today: DateStr;
  entries: TimeEntry[];
  planned: PlannedEvent[];
  onOpenDay: (date: DateStr) => void;
  onOpenPlanned: (event: PlannedEvent) => void;
  onOpenEntry: (entry: TimeEntry) => void;
}

type Item = { kind: 'plan'; event: PlannedEvent; start: string } | { kind: 'work'; entry: TimeEntry; start: string };

export function MonthView({ from, to, month, today, entries, planned, onOpenDay, onOpenPlanned, onOpenEntry }: Props) {
  const { tz, timeFormat } = usePrefs();
  const days = daysBetween(from, to);
  const weekdays = days.slice(0, 7);

  return (
    <div className="overflow-hidden rounded-xl border border-line">
      <div className="grid grid-cols-7 border-b border-line bg-rail" aria-hidden="true">
        {weekdays.map((d) => (
          <span key={d} className="label-caps px-2 py-2 text-center text-ink-3">
            {formatWeekdayShort(d)}
          </span>
        ))}
      </div>
      <ol className="grid grid-cols-7">
        {days.map((day, i) => {
          const items: Item[] = [
            ...segmentsForDay(day, planned, (p) => ({ start: p.starts_at, end: p.ends_at }), tz)
              .filter((s) => !s.continuesBefore)
              .map((s) => ({ kind: 'plan' as const, event: s.item, start: s.item.starts_at })),
            ...segmentsForDay(day, entries, (e) => ({ start: e.started_at, end: e.ended_at }), tz)
              .filter((s) => !s.continuesBefore)
              .map((s) => ({ kind: 'work' as const, entry: s.item, start: s.item.started_at })),
          ].sort((a, b) => a.start.localeCompare(b.start));
          const outside = !day.startsWith(month);
          const isToday = day === today;
          return (
            <li
              key={day}
              className={`min-h-[6.5rem] border-line p-1.5 sm:min-h-[7.5rem] ${i % 7 ? 'border-l' : ''} ${i >= 7 ? 'border-t' : ''} ${outside ? 'bg-ground' : 'bg-surface/30'}`}
            >
              <button
                type="button"
                onClick={() => onOpenDay(day)}
                aria-label={`Ver el día ${Number(day.slice(8))}${items.length ? `, ${items.length} elementos` : ''}`}
                className={`grid size-7 place-items-center rounded-full text-[0.8125rem] font-semibold tnum transition-colors duration-120 hover:bg-raised ${
                  isToday ? 'bg-brass text-on-brass hover:bg-brass-light' : outside ? 'text-ink-3' : 'text-ink'
                }`}
              >
                {Number(day.slice(8))}
              </button>
              <ul className="mt-1 flex flex-col gap-1">
                {items.slice(0, MAX_ITEMS).map((item) =>
                  item.kind === 'plan' ? (
                    <li key={`p-${item.event.id}`}>
                      <button
                        type="button"
                        onClick={() => onOpenPlanned(item.event)}
                        className="block w-full truncate rounded-[4px] border border-dashed px-1.5 py-0.5 text-left text-[0.75rem] text-ink hover:brightness-125"
                        style={{
                          borderColor: item.event.company?.color ?? '#8C95B0',
                          background: withAlpha(item.event.company?.color ?? '#8C95B0', 0.1),
                        }}
                        aria-label={`Planificado: ${item.event.title}, ${formatTime(item.event.starts_at, tz, timeFormat)}`}
                      >
                        <span className="hidden text-ink-2 tnum sm:inline">
                          {formatTime(item.event.starts_at, tz, timeFormat)}{' '}
                        </span>
                        {item.event.title}
                      </button>
                    </li>
                  ) : (
                    <li key={`w-${item.entry.id}`}>
                      <button
                        type="button"
                        onClick={() => onOpenEntry(item.entry)}
                        className="block w-full truncate rounded-[4px] px-1.5 py-0.5 text-left text-[0.75rem] font-medium text-ground hover:brightness-110"
                        style={{ background: item.entry.company.color }}
                        aria-label={`Trabajado: ${item.entry.task.title}, ${formatTime(item.entry.started_at, tz, timeFormat)}`}
                      >
                        <span className="hidden opacity-75 tnum sm:inline">
                          {formatTime(item.entry.started_at, tz, timeFormat)}{' '}
                        </span>
                        {item.entry.task.title}
                      </button>
                    </li>
                  ),
                )}
                {items.length > MAX_ITEMS && (
                  <li>
                    <button
                      type="button"
                      onClick={() => onOpenDay(day)}
                      className="px-1.5 text-[0.75rem] text-ink-2 hover:text-ink hover:underline"
                    >
                      {items.length - MAX_ITEMS} más
                    </button>
                  </li>
                )}
              </ul>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
