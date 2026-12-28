import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import { useImperativeHandle, useLayoutEffect, useRef, useState, type KeyboardEvent, type Ref, useId } from 'react';

import { formatDateLong, formatDateShort, formatMonthYear } from '../lib/format';
import {
  addDays,
  addMonths,
  dateStr,
  monthBounds,
  startOfWeek,
  todayIn,
  weekdayIndex,
  type DateStr,
} from '../lib/zoned';
import { usePrefs } from '../session';
import { Picker } from './Picker';

interface DateFieldProps {
  /** `AAAA-MM-DD` o ''. */
  value: string;
  onChange: (value: string) => void;
  min?: string;
  max?: string;
  clearable?: boolean;
  placeholder?: string;
  className?: string;
  ref?: Ref<HTMLButtonElement>;
  id?: string;
  'aria-label'?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}

const MONTHS = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
const DAY_LETTERS = ['L', 'M', 'X', 'J', 'V', 'S', 'D']; // lunes = 0

/** El mismo día del mes destino, recortado a su último día. */
function shiftMonth(date: DateStr, months: number): DateStr {
  const [first, last] = monthBounds(addMonths(date, months));
  const day = first.slice(0, 8) + date.slice(8);
  return day > last ? last : day;
}

/** Calendario de Horbit: semana según Configuración y «hoy» según la zona del usuario. */
export function DateField({
  value,
  onChange,
  min,
  max,
  clearable,
  placeholder = 'Elige una fecha',
  className = '',
  ref,
  'aria-label': ariaLabel,
  ...aria
}: DateFieldProps) {
  const { tz, weekStart } = usePrefs();
  const panelId = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  useImperativeHandle(ref, () => trigger.current!);
  const grid = useRef<HTMLTableElement>(null);
  const moved = useRef(false);
  const [open, setOpen] = useState(false);
  const [focus, setFocus] = useState<DateStr>(value);
  const [months, setMonths] = useState(false);
  const today = todayIn(tz);

  const day = focus || today;
  const year = Number(day.slice(0, 4));
  const [first, last] = monthBounds(day);
  const lead = (weekdayIndex(first) + (weekStart === 'sunday' ? 1 : 0)) % 7;
  const cells: (DateStr | null)[] = Array.from({ length: lead }, () => null);
  for (let d = first; d <= last; d = addDays(d, 1)) cells.push(d);
  const weeks = Array.from({ length: Math.ceil(cells.length / 7) }, (_, i) => cells.slice(i * 7, i * 7 + 7));
  const letters = weekStart === 'sunday' ? [DAY_LETTERS[6], ...DAY_LETTERS.slice(0, 6)] : DAY_LETTERS;
  const outside = (d: DateStr) => (!!min && d < min) || (!!max && d > max);

  // El foco sigue al teclado, también al cambiar de mes.
  useLayoutEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    grid.current?.querySelector<HTMLElement>(`[data-date="${focus}"]`)?.focus();
  }, [focus]);

  function show() {
    setFocus(value || today);
    setMonths(false);
    setOpen(true);
  }

  function choose(next: string) {
    setOpen(false);
    if (next !== value) onChange(next);
  }

  function onGridKey(event: KeyboardEvent) {
    const next = {
      ArrowLeft: () => addDays(day, -1),
      ArrowRight: () => addDays(day, 1),
      ArrowUp: () => addDays(day, -7),
      ArrowDown: () => addDays(day, 7),
      Home: () => startOfWeek(day, weekStart),
      End: () => addDays(startOfWeek(day, weekStart), 6),
      PageUp: () => shiftMonth(day, -1),
      PageDown: () => shiftMonth(day, 1),
    }[event.key];
    if (!next) return;
    event.preventDefault();
    moved.current = true;
    setFocus(next());
  }

  return (
    <>
      <button
        {...aria}
        ref={trigger}
        type="button"
        role="combobox"
        aria-label={ariaLabel}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        className={`picker-trigger field ${className}`}
        onClick={() => (open ? setOpen(false) : show())}
      >
        <span className={`min-w-0 truncate ${value ? '' : 'font-normal text-ink-3'}`}>
          {value ? formatDateShort(value) : placeholder}
        </span>
        <span className="picker-chevron" aria-hidden="true">
          <CalendarDays className="size-[18px]" strokeWidth={1.75} />
        </span>
      </button>
      <Picker
        open={open}
        onClose={() => setOpen(false)}
        anchor={trigger}
        sheet
        dialog
        width={328}
        id={panelId}
        label="Elegir fecha"
        header={
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              className="picker-nav"
              aria-label={months ? 'Año anterior' : 'Mes anterior'}
              onClick={() => setFocus(shiftMonth(day, months ? -12 : -1))}
            >
              <ChevronLeft className="size-5" strokeWidth={1.75} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="touch-target display flex h-11 items-center gap-2 rounded-full px-3 text-[1.5rem]"
              aria-expanded={months}
              onClick={() => setMonths(!months)}
            >
              {months ? year : formatMonthYear(day).replace(' de ', ' ')}
              <ChevronDown className="size-4" strokeWidth={2} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="picker-nav"
              aria-label={months ? 'Año siguiente' : 'Mes siguiente'}
              onClick={() => setFocus(shiftMonth(day, months ? 12 : 1))}
            >
              <ChevronRight className="size-5" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </div>
        }
      >
        {months ? (
          <div className="grid grid-cols-3 gap-2 p-1">
            {MONTHS.map((name, i) => {
              const current = Number(day.slice(5, 7)) === i + 1;
              return (
                <button
                  key={name}
                  type="button"
                  className="picker-cell"
                  aria-pressed={current}
                  onClick={() => {
                    setFocus(shiftMonth(dateStr(year, i + 1, 1).slice(0, 8) + day.slice(8), 0));
                    setMonths(false);
                  }}
                >
                  {name}
                </button>
              );
            })}
          </div>
        ) : (
          <>
            <table ref={grid} className="w-full table-fixed border-collapse text-center" onKeyDown={onGridKey}>
              <thead>
                <tr>
                  {letters.map((letter) => (
                    <th key={letter} scope="col" className="py-1.5 text-[0.75rem] font-semibold text-ink-2">
                      {letter}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {weeks.map((week, i) => (
                  <tr key={i}>
                    {Array.from({ length: 7 }, (_, j) => {
                      const d = week[j];
                      return (
                        <td key={j} className="p-0">
                          {d && (
                            <button
                              type="button"
                              className="picker-day"
                              data-date={d}
                              data-autofocus={d === day || undefined}
                              tabIndex={d === day ? 0 : -1}
                              aria-label={`${formatDateLong(d)} de ${d.slice(0, 4)}`}
                              aria-pressed={d === value}
                              aria-current={d === today ? 'date' : undefined}
                              aria-disabled={outside(d) || undefined}
                              onClick={() => !outside(d) && choose(d)}
                            >
                              {Number(d.slice(8))}
                            </button>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="flex justify-between gap-2 pt-1">
              <button
                type="button"
                className="picker-link"
                onClick={() => {
                  moved.current = true;
                  setFocus(today);
                }}
              >
                Ir a hoy
              </button>
              {clearable && value && (
                <button type="button" className="picker-link" onClick={() => choose('')}>
                  Quitar fecha
                </button>
              )}
            </div>
          </>
        )}
      </Picker>
    </>
  );
}
