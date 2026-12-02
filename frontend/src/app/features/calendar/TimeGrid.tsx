import { useEffect, useRef, useState, type MouseEvent } from 'react';

import type { PlannedEvent, TimeEntry } from '../../api/types';
import { formatDuration, formatTimeRange, formatWeekdayShort } from '../../lib/format';
import { layoutColumns, segmentsForDay } from '../../lib/timeline';
import { minutesIntoDay, type DateStr } from '../../lib/zoned';
import { usePrefs } from '../../session';

const HOUR_PX = 44;
const GRID_PX = HOUR_PX * 24;

export function withAlpha(hex: string, alpha: number): string {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgb(${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255} / ${alpha})`;
}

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
    <div className="overflow-hidden rounded-xl border border-line">
      <div ref={scroller} className="max-h-[70dvh] overflow-auto overscroll-contain">
        <div className={single ? '' : 'min-w-[680px]'}>
          <div className="sticky top-0 z-20 grid border-b border-line bg-rail" style={cols}>
            <div />
            {days.map((day) => (
              <div key={day} className="border-l border-line px-2 py-2 text-center">
                {onOpenDay ? (
                  <button
                    type="button"
                    onClick={() => onOpenDay(day)}
                    className="group inline-flex flex-col items-center rounded-md px-2 hover:bg-surface"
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
                    className="absolute right-2 -translate-y-1/2 text-[0.75rem] text-ink-3 tnum"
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
                    className={`relative cursor-cell border-l border-line ${day === today ? 'bg-surface/50' : ''}`}
                    style={{
                      backgroundImage: `repeating-linear-gradient(to bottom, transparent 0, transparent ${HOUR_PX - 1}px, rgb(34 43 69) ${HOUR_PX - 1}px, rgb(34 43 69) ${HOUR_PX}px)`,
                    }}
                    onClick={(e) => handleCreate(day, e)}
                  >
                    {plan.map(({ segment: s, column, columns }) => {
                      const color = s.item.company?.color ?? '#8C95B0';
                      const height = ((s.endMin - s.startMin) / 60) * HOUR_PX;
                      return (
                        <button
                          key={`p-${s.item.id}`}
                          type="button"
                          onClick={() => onOpenPlanned(s.item)}
                          className="absolute flex flex-col items-stretch justify-start overflow-hidden rounded-md border border-dashed px-1.5 py-1 text-left text-[0.75rem] leading-tight text-ink transition-[filter] duration-120 hover:brightness-125"
                          style={{
                            top: (s.startMin / 60) * HOUR_PX + 1,
                            height: Math.max(height - 2, 18),
                            left: `calc(${(column / columns) * 100}% + 2px)`,
                            width: `calc(${100 / columns}% - 4px)`,
                            borderColor: color,
                            background: withAlpha(color, s.item.converted_entry_id ? 0.05 : 0.12),
                            opacity: s.item.converted_entry_id ? 0.65 : 1,
                          }}
                        >
                          {/* El nombre accesible es el texto visible con contexto oculto alrededor (WCAG 2.5.3). */}
                          <span className="sr-only">Planificado: </span>
                          <span className="block truncate font-medium">{s.item.title}</span>{' '}
                          <span className={height > 34 ? 'block truncate text-ink-2 tnum' : 'sr-only'}>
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
                          className={`absolute flex flex-col items-stretch justify-start overflow-hidden rounded-[5px] px-1.5 py-1 text-left text-[0.75rem] leading-tight font-medium text-ground shadow-[0_1px_0_rgb(0_0_0/0.25)] transition-[filter] duration-120 hover:brightness-110 ${running ? 'outline-2 outline-offset-1 outline-brass' : ''}`}
                          style={{
                            top: (s.startMin / 60) * HOUR_PX + 1,
                            height: Math.max(height - 2, 6),
                            left: `calc(32% + ${(column / columns) * 68}% )`,
                            width: `calc(${68 / columns}% - 4px)`,
                            background: s.item.company.color,
                          }}
                        >
                          <span className="sr-only">Trabajado: </span>
                          <span className={height > 18 ? 'block truncate' : 'sr-only'}>{s.item.task.title}</span>{' '}
                          <span className={height > 34 ? 'block truncate opacity-75 tnum' : 'sr-only'}>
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
                        className="pointer-events-none absolute inset-x-0 z-10 h-0.5 bg-brass"
                        style={{ top: (nowMin / 60) * HOUR_PX }}
                        aria-hidden="true"
                      >
                        <span className="absolute -top-[3px] -left-1 size-2 rounded-full bg-brass" />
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
      <span className={`label-caps ${isToday ? 'text-brass' : 'text-ink-3'}`}>{formatWeekdayShort(day)}</span>
      <span className={`text-lg leading-tight font-semibold tnum ${isToday ? 'text-brass-light' : ''}`}>
        {Number(day.slice(8))}
      </span>
    </>
  );
}
