import { useEffect, useRef, useState, type MouseEvent } from 'react';

import type { PlannedEvent, TimeEntry } from '../../api/types';
import { formatDuration, formatTime, formatTimeRange, formatWeekdayShort } from '../../lib/format';
import { stickerFill, stickerTint } from '../../lib/stickers';
import { layoutColumns, segmentsForDay } from '../../lib/timeline';
import { minutesIntoDay, type DateStr } from '../../lib/zoned';
import { usePrefs } from '../../session';

const HOUR_PX = 44;
const GRID_PX = HOUR_PX * 24;

function pad(n: number) {
  return String(n).padStart(2, '0');
}

interface Props {
  days: DateStr[];
  today: DateStr;
  entries: TimeEntry[];
  planned: PlannedEvent[];
  onOpenPlanned: (event: PlannedEvent) => void;
  onOpenEntry: (entry: TimeEntry) => void;
  onCreateAt: (date: DateStr, start: string, end: string) => void;
  onOpenDay?: (date: DateStr) => void;
}

/**
 * Rejilla horaria (semana o día). Lo planificado es el terreno: bloques discontinuos a todo
 * el ancho. Lo trabajado es la pista real: bloques sólidos que van por encima.
 */
export function TimeGrid({ days, today, entries, planned, onOpenPlanned, onOpenEntry, onCreateAt, onOpenDay }: Props) {
  const { tz, timeFormat } = usePrefs();
  const scroller = useRef<HTMLDivElement>(null);
  const [nowMin, setNowMin] = useState(() => minutesIntoDay(new Date(), tz));

  useEffect(() => {
    const id = window.setInterval(() => setNowMin(minutesIntoDay(new Date(), tz)), 60_000);
    return () => window.clearInterval(id);
  }, [tz]);

  // Al abrir, muestra la mañana laboral o la hora actual si hoy está a la vista.
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    // Hoy, a partir de media mañana, se centra en la hora actual; si no, en las 7:00.
    const focusMin = days.includes(today) && nowMin > 10 * 60 ? nowMin - 180 : 7 * 60;
    el.scrollTop = (focusMin / 60) * HOUR_PX;
    // Solo al cambiar el rango visible.
  }, [days.join()]);

  function handleCreate(day: DateStr, event: MouseEvent<HTMLDivElement>) {
    if (event.target !== event.currentTarget) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const minute = Math.max(0, Math.min(23 * 60 + 30, Math.floor(((event.clientY - rect.top) / HOUR_PX) * 2) * 30));
    const end = Math.min(minute + 60, 23 * 60 + 59);
    onCreateAt(
      day,
      `${pad(Math.floor(minute / 60))}:${pad(minute % 60)}`,
      `${pad(Math.floor(end / 60))}:${pad(end % 60)}`,
    );
  }

  const single = days.length === 1;
  const cols = { gridTemplateColumns: `3.25rem repeat(${days.length}, minmax(${single ? '0' : '5.5rem'}, 1fr))` };

  return (
    <div className="overflow-hidden rounded-[var(--radius-card)] bg-surface">
      <div ref={scroller} className="max-h-[70dvh] overflow-auto overscroll-contain">
        <div className={single ? '' : 'min-w-[680px]'}>
          <div className="sticky top-0 z-20 grid border-b border-line bg-surface" style={cols}>
            <div />
            {days.map((day) => (
              <div key={day} className={`px-2 py-3 text-center ${day === today ? 'bg-solar-soft' : ''}`}>
                {onOpenDay ? (
                  <button
                    type="button"
                    onClick={() => onOpenDay(day)}
                    className="group inline-flex flex-col items-center gap-1 rounded-[14px] px-2 py-1 transition-colors duration-120 hover:bg-sunken"
                  >
                    <DayHead day={day} today={today} />
                  </button>
                ) : (
                  <DayHead day={day} today={today} />
                )}
              </div>
            ))}
          </div>
          <div>
            <div className="relative grid" style={{ ...cols, height: GRID_PX }}>
              <div className="relative" aria-hidden="true">
                {Array.from({ length: 23 }, (_, i) => i + 1).map((h) => (
                  <span
                    key={h}
                    className="absolute right-2 -translate-y-1/2 text-[0.6875rem] text-ink-3 tnum"
                    style={{ top: h * HOUR_PX }}
                  >
                    {pad(h)}:00
                  </span>
                ))}
              </div>
              {days.map((day) => {
                const plan = layoutColumns(
                  segmentsForDay(day, planned, (p) => ({ start: p.starts_at, end: p.ends_at }), tz),
                );
                const work = layoutColumns(
                  segmentsForDay(day, entries, (e) => ({ start: e.started_at, end: e.ended_at }), tz),
                );
                return (
                  <div
                    key={day}
                    className={`relative cursor-cell border-l border-line ${day === today ? 'bg-solar-soft' : ''}`}
                    style={{
                      backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${HOUR_PX - 1}px, var(--color-line) ${HOUR_PX - 1}px, var(--color-line) ${HOUR_PX}px)`,
                    }}
                    onClick={(e) => handleCreate(day, e)}
                  >
                    {plan.map(({ segment: s, column, columns }) => {
                      const height = ((s.endMin - s.startMin) / 60) * HOUR_PX;
                      return (
                        <button
                          key={`p-${s.item.id}`}
                          type="button"
                          onClick={() => onOpenPlanned(s.item)}
                          className="absolute flex flex-col items-stretch justify-start overflow-hidden rounded-[10px] border-[1.5px] border-dashed border-ink px-2 py-1 text-left text-[0.75rem] leading-tight text-[#0d0d12] transition-transform duration-160 ease-[var(--ease-out-expo)] active:scale-[0.98] motion-reduce:active:scale-100"
                          style={{
                            top: (s.startMin / 60) * HOUR_PX + 1,
                            height: Math.max(height - 2, 18),
                            left: `calc(${(column / columns) * 100}% + 3px)`,
                            width: `calc(${100 / columns}% - 6px)`,
                            background: s.item.company ? stickerTint(s.item.company.color) : 'var(--color-sunken)',
                            opacity: s.item.converted_entry_id ? 0.55 : 1,
                          }}
                        >
                          {/* El nombre accesible es el texto visible con contexto oculto alrededor (WCAG 2.5.3). */}
                          <span className="sr-only">Planificado: </span>
                          <span className="block truncate font-medium">{s.item.title}</span>{' '}
                          <span className={height > 34 ? 'block truncate text-[#3f4150] tnum' : 'sr-only'}>
                            {formatTimeRange(s.item.starts_at, s.item.ends_at, tz, timeFormat)}
                          </span>
                          {s.item.converted_entry_id && <span className="sr-only">, ya registrado</span>}
                        </button>
                      );
                    })}
                    {work.map(({ segment: s, column, columns }) => {
                      const height = ((s.endMin - s.startMin) / 60) * HOUR_PX;
                      const running = !s.item.ended_at;
                      return (
                        <button
                          key={`w-${s.item.id}`}
                          type="button"
                          onClick={() => onOpenEntry(s.item)}
                          className="absolute flex flex-col items-stretch justify-start overflow-hidden rounded-[10px] border-[1.5px] border-ink px-2 py-1 text-left text-[0.75rem] leading-tight font-semibold text-[#0d0d12] transition-transform duration-160 ease-[var(--ease-out-expo)] active:scale-[0.98] motion-reduce:active:scale-100"
                          style={{
                            top: (s.startMin / 60) * HOUR_PX + 1,
                            height: Math.max(height - 2, 6),
                            left: `calc(30% + ${(column / columns) * 70}% )`,
                            width: `calc(${70 / columns}% - 4px)`,
                            background: running ? 'var(--color-solar)' : stickerFill(s.item.company.color),
                          }}
                        >
                          <span className="sr-only">Trabajado: </span>
                          <span className={height > 18 ? 'block truncate' : 'sr-only'}>{s.item.task.title}</span>{' '}
                          <span className={height > 34 ? 'block truncate font-normal tnum' : 'sr-only'}>
                            {formatTimeRange(s.item.started_at, s.item.ended_at, tz, timeFormat)}
                          </span>
                          <span className="sr-only">
                            , {s.item.company.name}
                            {s.item.duration_seconds ? `, ${formatDuration(s.item.duration_seconds)}` : ''}
                          </span>
                        </button>
                      );
                    })}
                    {day === today && (
                      <span
                        className="pointer-events-none absolute inset-x-0 z-10 h-0.5 bg-solar"
                        style={{ top: (nowMin / 60) * HOUR_PX }}
                        aria-hidden="true"
                      >
                        <span className="absolute top-1/2 -left-1 size-2.5 -translate-y-1/2 rounded-full bg-solar" />
                        <span className="absolute top-1/2 right-1 -translate-y-1/2 rounded-full bg-solar px-1.5 py-px text-[0.625rem] font-semibold text-[#0d0d12] tnum">
                          {formatTime(new Date(), tz, timeFormat)}
                        </span>
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function DayHead({ day, today }: { day: DateStr; today: DateStr }) {
  const isToday = day === today;
  return (
    <>
      <span className={`text-[0.75rem] font-medium capitalize ${isToday ? 'text-solar-text' : 'text-ink-2'}`}>
        {formatWeekdayShort(day).replace('.', '')}
      </span>
      <span
        className={`grid size-9 place-items-center rounded-full text-[1.125rem] leading-none font-semibold tnum ${
          isToday ? 'bg-solar text-[#0d0d12]' : ''
        }`}
      >
        {Number(day.slice(8))}
      </span>
    </>
  );
}
