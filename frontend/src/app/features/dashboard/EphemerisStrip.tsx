import type { PlannedEvent, TimeEntry } from '../../api/types';
import { formatDayMonth, formatDuration, formatTimeRange, formatWeekdayShort } from '../../lib/format';
import { segmentsForDay } from '../../lib/timeline';
import { daysBetween, type DateStr } from '../../lib/zoned';
import { usePrefs } from '../../session';

const HOURS = [0, 6, 12, 18, 24];

/**
 * Franja de efemérides: cada fila es un día y cada columna una hora. El tiempo trabajado es
 * una pista sólida en el color de la empresa; lo planificado, una trayectoria discontinua.
 */
export function EphemerisStrip({
  from,
  to,
  entries,
  planned,
  today,
}: {
  from: DateStr;
  to: DateStr;
  entries: TimeEntry[];
  planned: PlannedEvent[];
  today: DateStr;
}) {
  const { tz, timeFormat } = usePrefs();
  const days = daysBetween(from, to).reverse(); // hoy arriba
  const pct = (min: number) => `${(min / 1440) * 100}%`;

  return (
    <figure className="m-0">
      <figcaption className="sr-only">
        Horas trabajadas y planificadas de los últimos 7 días, por hora del día.
      </figcaption>
      <div className="grid grid-cols-[3.75rem_1fr] gap-x-3 sm:grid-cols-[5rem_1fr]">
        <div />
        <div className="relative mb-2 h-4 text-[0.75rem] text-ink-3 tnum" aria-hidden="true">
          {HOURS.map((h) => (
            <span
              key={h}
              className="absolute top-0 -translate-x-1/2 first:translate-x-0 last:-translate-x-full"
              style={{ left: pct(h * 60) }}
            >
              {String(h).padStart(2, '0')}
            </span>
          ))}
        </div>
      </div>
      <ol className="flex flex-col gap-1.5">
        {days.map((day) => {
          const worked = segmentsForDay(day, entries, (e) => ({ start: e.started_at, end: e.ended_at }), tz);
          const plan = segmentsForDay(day, planned, (p) => ({ start: p.starts_at, end: p.ends_at }), tz);
          const isToday = day === today;
          return (
            <li key={day} className="grid grid-cols-[3.75rem_1fr] items-center gap-x-3 sm:grid-cols-[5rem_1fr]">
              <span className={`text-[0.8125rem] tnum ${isToday ? 'font-semibold text-ink' : 'text-ink-3'}`}>
                <span className="capitalize">{formatWeekdayShort(day)}</span> {formatDayMonth(day).split(' ')[0]}
              </span>
              <div
                className={`relative h-7 overflow-hidden rounded-[5px] ${isToday ? 'bg-raised' : 'bg-surface'}`}
                style={{
                  backgroundImage:
                    'repeating-linear-gradient(to right, transparent 0, transparent calc(100% / 24 - 1px), rgb(51 64 99 / 0.55) calc(100% / 24 - 1px), rgb(51 64 99 / 0.55) calc(100% / 24))',
                }}
              >
                {plan.map((s) => (
                  <span
                    key={`p-${s.item.id}`}
                    className="absolute inset-y-[3px] rounded-[3px] border border-dashed"
                    style={{
                      left: pct(s.startMin),
                      width: pct(Math.max(s.endMin - s.startMin, 6)),
                      borderColor: s.item.company?.color ?? '#8C95B0',
                    }}
                  />
                ))}
                {worked.map((s) => (
                  <span
                    key={`w-${s.item.id}`}
                    className={`absolute inset-y-[7px] rounded-[3px] ${s.item.ended_at ? '' : 'outline-2 outline-brass motion-safe:motion-safe:animate-[pulse-dot_2s_ease-in-out_infinite]'}`}
                    style={{
                      left: pct(s.startMin),
                      width: pct(Math.max(s.endMin - s.startMin, 4)),
                      background: s.item.company.color,
                    }}
                  />
                ))}
              </div>
              <ul className="sr-only">
                {worked.length === 0 && plan.length === 0 && <li>Sin registros</li>}
                {worked.map((s) => (
                  <li key={s.item.id}>
                    Trabajado: {s.item.task.title}, {s.item.company.name},{' '}
                    {formatTimeRange(s.item.started_at, s.item.ended_at, tz, timeFormat)}
                    {s.item.duration_seconds ? `, ${formatDuration(s.item.duration_seconds)}` : ''}
                  </li>
                ))}
                {plan.map((s) => (
                  <li key={s.item.id}>
                    Planificado: {s.item.title}, {formatTimeRange(s.item.starts_at, s.item.ends_at, tz, timeFormat)}
                  </li>
                ))}
              </ul>
            </li>
          );
        })}
      </ol>
      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[0.8125rem] text-ink-3" aria-hidden="true">
        <span className="inline-flex items-center gap-2">
          <span className="h-2 w-5 rounded-[2px] bg-ink-2" /> Trabajado
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-3 w-5 rounded-[2px] border border-dashed border-ink-2" /> Planificado
        </span>
      </div>
    </figure>
  );
}
