import type { PlannedEvent, TimeEntry } from '../../api/types';
import { formatTime, formatWeekdayShort, plural } from '../../lib/format';
import { segmentsForDay } from '../../lib/timeline';
import { daysBetween, type DateStr } from '../../lib/zoned';
import { usePrefs } from '../../session';
import { stickerFill, stickerTint } from '../../lib/stickers';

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
    <div className="overflow-hidden rounded-[var(--radius-card)] bg-surface">
      <div className="grid grid-cols-7 border-b border-line" aria-hidden="true">
        {weekdays.map((d) => (
          <span key={d} className="px-2 py-3 text-center text-[0.75rem] font-medium text-ink-2 capitalize">
            {formatWeekdayShort(d).replace('.', '')}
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
              className={`min-h-[6.5rem] border-line p-1.5 sm:min-h-[7.5rem] ${i % 7 ? 'border-l' : ''} ${i >= 7 ? 'border-t' : ''} ${isToday ? 'bg-solar-soft' : outside ? 'bg-ground' : ''}`}
            >
              <button
                type="button"
                onClick={() => onOpenDay(day)}
                aria-label={`Ver el día ${Number(day.slice(8))}${items.length ? `, ${plural(items.length, 'elemento', 'elementos')}` : ''}`}
                className={`touch-target grid size-8 place-items-center rounded-full text-[0.875rem] font-semibold tnum transition-colors duration-120 ${
                  isToday
                    ? 'bg-solar text-[#0d0d12]'
                    : outside
                      ? 'text-ink-3 hover:bg-sunken'
                      : 'text-ink hover:bg-sunken'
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
                        className="block w-full truncate rounded-[8px] border-[1.5px] border-dashed border-ink px-1.5 py-0.5 text-left text-[0.75rem] text-[#0d0d12] transition-transform duration-120 active:scale-[0.98]"
                        style={{
                          background: item.event.company
                            ? stickerTint(item.event.company.color)
                            : 'var(--color-sunken)',
                        }}
                      >
                        <span className="sr-only">Planificado: </span>
                        <span className="text-[#3f4150] tnum max-sm:sr-only">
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
                        className="block w-full truncate rounded-[8px] border-[1.5px] border-ink px-1.5 py-0.5 text-left text-[0.75rem] font-semibold text-[#0d0d12] transition-transform duration-120 active:scale-[0.98]"
                        style={{
                          background: item.entry.ended_at
                            ? stickerFill(item.entry.company.color)
                            : 'var(--color-solar)',
                        }}
                      >
                        <span className="sr-only">Trabajado: </span>
                        <span className="font-normal tnum max-sm:sr-only">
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
                      className="px-1.5 text-[0.75rem] font-medium text-ink-2 hover:text-ink hover:underline"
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
