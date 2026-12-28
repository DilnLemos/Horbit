import { Clock } from 'lucide-react';
import { useImperativeHandle, useRef, useState, type KeyboardEvent, type Ref } from 'react';

import { INVALID_TIME, isTime, parseTime } from '../lib/clock';
import { formatWallTime } from '../lib/format';
import { usePrefs } from '../session';
import { Picker } from './Picker';

interface TimeFieldProps {
  /** `HH:mm`, '' o `INVALID_TIME`. */
  value: string;
  onChange: (value: string) => void;
  /** Nombre del panel: «Hora de inicio». */
  title?: string;
  ref?: Ref<HTMLInputElement>;
  id?: string;
  'aria-label'?: string;
  'aria-invalid'?: boolean;
  'aria-describedby'?: string;
}

const pad = (n: number) => String(n).padStart(2, '0');
const MINUTES = Array.from({ length: 12 }, (_, i) => pad(i * 5));
const HOURS_24 = Array.from({ length: 24 }, (_, i) => i);
const HOURS_12 = [12, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];

/** Las flechas recorren la rejilla: arriba y abajo saltan una fila. */
function walk(event: KeyboardEvent<HTMLDivElement>) {
  const cells = [...event.currentTarget.querySelectorAll('button')];
  const at = cells.indexOf(event.target as HTMLButtonElement);
  const row = cells.filter((c) => c.offsetTop === cells[0]!.offsetTop).length;
  const to = {
    ArrowLeft: at - 1,
    ArrowRight: at + 1,
    ArrowUp: at - row,
    ArrowDown: at + row,
    Home: 0,
    End: cells.length - 1,
  }[event.key];
  if (to === undefined) return;
  event.preventDefault();
  cells[to]?.focus();
}

/** Hora escrita a mano o elegida en una rejilla (de cinco en cinco minutos). */
export function TimeField({ value, onChange, title = 'Hora', ref, ...aria }: TimeFieldProps) {
  const { timeFormat } = usePrefs();
  const input = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => input.current!);
  const box = useRef<HTMLDivElement>(null);
  const clock = useRef<HTMLButtonElement>(null);
  const back = useRef<HTMLElement | null>(null);
  const dirty = useRef(false);
  const [open, setOpen] = useState(false);
  const [text, setText] = useState(() => (value === INVALID_TIME ? '' : formatWallTime(value, timeFormat)));
  const [seen, setSeen] = useState({ value, timeFormat });
  // Los cambios de fuera se muestran; lo inválido se conserva tal como se escribió.
  if (seen.value !== value || seen.timeFormat !== timeFormat) {
    setSeen({ value, timeFormat });
    if (value !== INVALID_TIME) setText(formatWallTime(value, timeFormat));
  }

  function commit() {
    if (!dirty.current) return;
    dirty.current = false;
    const parsed = text.trim() ? parseTime(text, timeFormat) : '';
    if (parsed === null) return onChange(INVALID_TIME);
    setText(formatWallTime(parsed, timeFormat));
    onChange(parsed);
  }

  function emit(next: string) {
    dirty.current = false;
    setText(formatWallTime(next, timeFormat));
    onChange(next);
  }

  function show(from: HTMLElement | null) {
    back.current = from;
    setOpen(true);
  }

  const chosen = isTime(value) ? value : null;
  const [hour, minute] = (chosen ?? '09:00').split(':') as [string, string];
  const h = Number(hour);
  const pm = h >= 12;
  const twelve = timeFormat === '12h';
  const shownHour = twelve ? String(h % 12 || 12) : hour;
  /** Al elegir en 12 h se conserva la mitad del día. */
  const toHour = (n: number) => pad(twelve ? (n % 12) + (pm ? 12 : 0) : n);

  return (
    <div ref={box} className="field picker-time">
      <input
        {...aria}
        ref={input}
        type="text"
        inputMode={twelve ? 'text' : 'numeric'}
        autoComplete="off"
        placeholder="hh:mm"
        value={text}
        onChange={(e) => {
          const raw = e.target.value;
          dirty.current = true;
          setText(raw);
          // La hora completa se entrega al escribirla: hacerlo solo al salir mueve el formulario bajo el clic.
          const parsed = parseTime(raw, timeFormat);
          if (parsed) {
            setSeen({ value: parsed, timeFormat });
            onChange(parsed);
          }
        }}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') commit();
          if (e.altKey && e.key === 'ArrowDown') {
            e.preventDefault();
            commit();
            show(input.current);
          }
        }}
      />
      <button
        ref={clock}
        type="button"
        className="picker-clock touch-target"
        aria-label={`Elegir ${title.toLowerCase()}`}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => (open ? setOpen(false) : show(clock.current))}
      >
        <Clock className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
      </button>
      <Picker
        open={open}
        onClose={() => setOpen(false)}
        anchor={box}
        returnFocus={back}
        sheet
        dialog
        width={twelve ? 408 : 496}
        label={title}
        header={
          <div className="flex items-center justify-between gap-3 px-2">
            <div>
              <p className="text-[0.8125rem] text-ink-2">{title}</p>
              <p className="numeral text-[3.25rem]">
                {chosen ? `${shownHour}:${minute}` : '--:--'}
                {twelve && chosen && (
                  <span className="ml-2 font-sans text-[1rem] font-semibold text-ink-2">{pm ? 'p. m.' : 'a. m.'}</span>
                )}
              </p>
            </div>
            <svg viewBox="0 0 64 64" className="size-16 shrink-0" fill="none" aria-hidden="true">
              <circle cx="32" cy="32" r="30" stroke="currentColor" strokeOpacity=".3" />
              <circle cx="32" cy="32" r="18" stroke="currentColor" strokeOpacity=".3" />
              <circle cx="32" cy="32" r="3" fill="currentColor" opacity=".5" />
              <circle cx="32" cy="50" r="4" fill="currentColor" />
              <circle cx="32" cy="62" r="3" fill="currentColor" opacity=".7" />
            </svg>
          </div>
        }
      >
        <div className={`picker-clockface ${twelve ? 'is-12h' : ''}`}>
          <div>
            <p className="picker-caption" aria-hidden="true">
              Hora
            </p>
            <div role="group" aria-label="Hora" className="picker-hours" onKeyDown={walk}>
              {(twelve ? HOURS_12 : HOURS_24).map((n) => {
                const label = twelve ? String(n) : pad(n);
                const on = !!chosen && label === shownHour;
                return (
                  <button
                    key={n}
                    type="button"
                    className="picker-cell"
                    aria-pressed={on}
                    data-autofocus={label === shownHour || undefined}
                    onClick={() => emit(`${toHour(n)}:${minute}`)}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
          <div className="picker-minutes-column">
            <p className="picker-caption" aria-hidden="true">
              Minutos
            </p>
            <div role="group" aria-label="Minutos" className="picker-minutes" onKeyDown={walk}>
              {MINUTES.map((m) => (
                <button
                  key={m}
                  type="button"
                  className="picker-cell"
                  aria-pressed={!!chosen && m === minute}
                  onClick={() => emit(`${hour}:${m}`)}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
          {twelve && (
            <div className="picker-meridiem">
              {(['a. m.', 'p. m.'] as const).map((label, i) => (
                <button
                  key={label}
                  type="button"
                  className="picker-cell"
                  aria-pressed={!!chosen && pm === (i === 1)}
                  onClick={() => emit(`${pad((h % 12) + i * 12)}:${minute}`)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex items-center justify-between gap-3 px-1 pt-3 pb-1">
          <p className="text-[0.8125rem] text-ink-2">O escríbela en el campo: {formatWallTime('09:07', timeFormat)}</p>
          <button
            type="button"
            className="touch-target h-11 rounded-full bg-action px-6 text-[0.875rem] font-semibold text-on-action"
            onClick={() => setOpen(false)}
          >
            Listo
          </button>
        </div>
      </Picker>
    </div>
  );
}
