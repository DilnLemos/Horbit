import { endAfter } from '../../lib/interval';
import { isTime } from '../../lib/clock';
import { localTime } from '../../lib/zoned';
import { usePrefs } from '../../session';

const DURATIONS = [
  { label: '30 min', minutes: 30 },
  { label: '1 h', minutes: 60 },
  { label: '2 h', minutes: 120 },
  { label: '4 h', minutes: 240 },
];

/** «Ahora» junto a la etiqueta de una hora: la actual en la zona del usuario. */
export function NowButton({ field, onPick }: { field: 'inicio' | 'fin'; onPick: (time: string) => void }) {
  const { tz } = usePrefs();
  return (
    // El objetivo táctil mide 44 px sin agrandar la fila de la etiqueta.
    <button
      type="button"
      aria-label={`Ahora en ${field}`}
      onClick={() => onPick(localTime(new Date(), tz))}
      className="touch-target -my-1.5 ml-auto flex cursor-pointer items-center justify-center pointer-coarse:-my-3"
    >
      <span className="rounded-full bg-sunken px-2.5 py-1 text-[0.75rem] font-medium">Ahora</span>
    </button>
  );
}

/** Duraciones que completan la hora de fin a partir del inicio (AC-CTRL-03). */
export function Durations({
  date,
  start,
  end,
  onPick,
  onMissingStart,
}: {
  date: string;
  start: string;
  end: string;
  onPick: (end: string) => void;
  onMissingStart: () => void;
}) {
  const { tz } = usePrefs();
  const ready = !!date && isTime(start);
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
      <div role="group" aria-label="Duración" className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
        <span className="w-full text-[0.8125rem] font-medium sm:mr-1 sm:w-auto" aria-hidden="true">
          Duración
        </span>
        {DURATIONS.map(({ label, minutes }) => {
          const value = ready ? endAfter(date, start, minutes, tz) : null;
          return (
            <button
              key={minutes}
              type="button"
              aria-pressed={value !== null && value === end}
              onClick={() => (value ? onPick(value) : onMissingStart())}
              className="touch-target h-9 flex-1 cursor-pointer rounded-full border-[1.5px] border-edge px-3.5 text-[0.8125rem] font-medium whitespace-nowrap transition-colors duration-120 aria-pressed:bg-action aria-pressed:text-on-action sm:flex-none"
            >
              {label}
            </button>
          );
        })}
      </div>
      <span className="text-[0.8125rem] text-ink-3 max-sm:hidden">completa la hora de fin</span>
    </div>
  );
}
