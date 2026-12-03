import type { CSSProperties } from 'react';

import type { PlannedEvent, TimeEntry } from '../../api/types';
import { formatDayMonth, formatDuration, formatTimeRange, formatWeekdayShort } from '../../lib/format';
import { stickerFill, stickerTint } from '../../lib/stickers';
import { segmentsForDay } from '../../lib/timeline';
import { daysBetween, minutesIntoDay, type DateStr } from '../../lib/zoned';
import { usePrefs } from '../../session';

/**
 * Franja de efemérides: cada fila es un día y cada columna una hora. Lo trabajado es una
 * pegatina sólida del color de la empresa; lo planificado, un contorno discontinuo; lo que está
 * en marcha, Solar. La línea «ahora» marca la hora actual en la fila de hoy.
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
  const days = daysBetween(from, to);
  const rows = days.map((day) => ({
    day,
    worked: segmentsForDay(day, entries, (e) => ({ start: e.started_at, end: e.ended_at }), tz),
    plan: segmentsForDay(day, planned, (p) => ({ start: p.starts_at, end: p.ends_at }), tz),
  }));

  // Rango visible: 06–22 h, ampliado si hay algo antes o después.
  const all = rows.flatMap((r) => [...r.worked, ...r.plan]);
  const startHour = Math.min(6, ...all.map((s) => Math.floor(s.startMin / 60)));
  const endHour = Math.max(22, ...all.map((s) => Math.ceil(s.endMin / 60)));
  const span = (endHour - startHour) * 60;
  const pct = (min: number) => `${((min - startHour * 60) / span) * 100}%`;
  const ticks: number[] = [];
  for (let h = startHour; h <= endHour; h += 2) ticks.push(h);
  const nowMin = minutesIntoDay(new Date(), tz);

  return (
    <figure className="m-0 overflow-x-auto">
      <figcaption className="sr-only">
        Horas trabajadas y planificadas de los últimos 7 días, por hora del día.
      </figcaption>
      <div className="min-w-[560px]">
        <div className="grid grid-cols-[5.5rem_1fr] gap-x-3">
          <div />
          <div className="relative mb-2 h-4 text-[0.6875rem] text-ink-3 tnum" aria-hidden="true">
            {ticks.map((h) => (
              <span key={h} className="absolute top-0 -translate-x-1/2" style={{ left: pct(h * 60) }}>
                {String(h % 24).padStart(2, '0')}
              </span>
            ))}
          </div>
        </div>
        <ol className="flex flex-col gap-1.5">
          {rows.map(({ day, worked, plan }) => {
            const isToday = day === today;
            return (
              <li key={day} className="grid grid-cols-[5.5rem_1fr] items-center gap-x-3">
                <span className={`text-[0.8125rem] tnum ${isToday ? 'font-semibold text-solar-text' : 'text-ink-2'}`}>
                  {isToday ? 'Hoy · ' : ''}
                  <span className="capitalize">{formatWeekdayShort(day).replace('.', '')}</span>{' '}
                  {isToday ? formatDayMonth(day).split(' ')[0] : formatDayMonth(day)}
                </span>
                <div
                  className={`relative h-7 rounded-[8px] ${isToday ? 'bg-solar-soft' : 'bg-ground'}`}
                  style={{
                    backgroundImage: `repeating-linear-gradient(to right, transparent 0, transparent calc(${(120 / span) * 100}% - 1px), var(--color-line) calc(${(120 / span) * 100}% - 1px), var(--color-line) ${(120 / span) * 100}%)`,
                  }}
                >
                  {plan.map((s) => (
                    <span
                      key={`p-${s.item.id}`}
                      className="absolute inset-y-[4px] rounded-[5px] border-[1.5px] border-dashed border-ink"
                      style={{
                        left: pct(s.startMin),
                        width: `${(Math.max(s.endMin - s.startMin, 8) / span) * 100}%`,
                        background: s.item.company ? stickerTint(s.item.company.color) : 'var(--color-sunken)',
                      }}
                    />
                  ))}
                  {worked.map((s) => (
                    <span
                      key={`w-${s.item.id}`}
                      className="absolute inset-y-[4px] rounded-[5px] border-[1.5px] border-ink"
                      style={
                        {
                          left: pct(s.startMin),
                          width: `${(Math.max(s.endMin - s.startMin, 6) / span) * 100}%`,
                          background: s.item.ended_at ? stickerFill(s.item.company.color) : 'var(--color-solar)',
                        } as CSSProperties
                      }
                    />
                  ))}
                  {isToday && nowMin >= startHour * 60 && nowMin <= endHour * 60 && (
                    <span
                      className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-solar"
                      style={{ left: pct(nowMin) }}
                      aria-hidden="true"
                    >
                      <span className="absolute -top-1 left-1/2 size-2 -translate-x-1/2 rounded-full bg-solar" />
                    </span>
                  )}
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
      </div>
      <div className="mt-4 flex flex-wrap gap-x-5 gap-y-1 text-[0.75rem] text-ink-2" aria-hidden="true">
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-5 rounded-full border-[1.5px] border-ink bg-ink" /> Trabajado
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-5 rounded-full border-[1.5px] border-dashed border-ink" /> Planificado
        </span>
        <span className="inline-flex items-center gap-2">
          <span className="h-2.5 w-5 rounded-full border-[1.5px] border-ink bg-solar" /> En marcha
        </span>
      </div>
    </figure>
  );
}
