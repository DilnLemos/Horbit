import { CalendarDays } from 'lucide-react';
import { useState, type SubmitEvent } from 'react';

import { PERIOD_LABELS, detectPreset, presetRange, type PeriodPreset } from '../../lib/periods';
import { formatDayMonth } from '../../lib/format';
import { todayIn, type DateStr } from '../../lib/zoned';
import { usePrefs } from '../../session';
import { Button } from '../../ui/Button';
import { DateField } from '../../ui/DateField';
import { Select } from '../../ui/Select';

interface Props {
  from: DateStr;
  to: DateStr;
  onChange: (from: DateStr, to: DateStr) => void;
  className?: string;
}

/** «1 – 31 dic» o «30 nov – 6 dic». */
function rangeHint([from, to]: [DateStr, DateStr]): string {
  const start = from.slice(0, 7) === to.slice(0, 7) ? String(Number(from.slice(8))) : formatDayMonth(from);
  return `${start} – ${formatDayMonth(to)}`;
}

/** Selector de periodo: predefinidos + rango personalizado con el calendario de Horbit. */
export function PeriodPicker({ from, to, onChange, className = '' }: Props) {
  const { tz, weekStart } = usePrefs();
  const today = todayIn(tz);
  const preset = detectPreset(from, to, today, weekStart);
  const [custom, setCustom] = useState(preset === 'custom');
  const [draft, setDraft] = useState({ from, to });

  function choose(value: PeriodPreset) {
    if (value === 'custom') {
      setDraft({ from, to });
      setCustom(true);
      return;
    }
    setCustom(false);
    const [a, b] = presetRange(value, today, weekStart);
    onChange(a, b);
  }

  function apply(event: SubmitEvent) {
    event.preventDefault();
    if (draft.from && draft.to) onChange(draft.from, draft.to);
  }

  return (
    <div
      // En móvil cabe junto a «Registrar horas»; con fechas propias usa el ancho que necesite.
      className={`flex flex-wrap items-end gap-2 ${custom ? '' : 'max-sm:w-46 max-sm:grow'} ${className}`}
    >
      <span className="flex min-w-0 flex-1 sm:flex-none">
        <Select
          aria-label="Período"
          value={custom ? 'custom' : preset}
          onChange={(value) => choose(value as PeriodPreset)}
          options={(Object.keys(PERIOD_LABELS) as PeriodPreset[]).map((p) => ({
            value: p,
            label: PERIOD_LABELS[p],
            hint: p === 'custom' ? 'Elegir fechas' : rangeHint(presetRange(p, today, weekStart)),
          }))}
          icon={<CalendarDays className="size-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />}
          width={256}
          className="min-h-11 w-full rounded-full py-2 text-[0.875rem] sm:w-52"
        />
      </span>
      {custom && (
        <form onSubmit={apply} className="flex flex-wrap items-end gap-2">
          {(['from', 'to'] as const).map((key) => (
            <div key={key} className="flex flex-col gap-1">
              <span className="text-[0.8125rem] font-medium" aria-hidden="true">
                {key === 'from' ? 'Desde' : 'Hasta'}
              </span>
              <DateField
                aria-label={key === 'from' ? 'Desde' : 'Hasta'}
                value={draft[key]}
                min={key === 'to' ? draft.from : undefined}
                max={key === 'from' ? draft.to : undefined}
                onChange={(value) => setDraft((d) => ({ ...d, [key]: value }))}
                className="min-h-11 w-44 rounded-full py-2 text-[0.875rem]"
              />
            </div>
          ))}
          <Button type="submit">Aplicar</Button>
        </form>
      )}
    </div>
  );
}
