import { CalendarDays } from 'lucide-react';
import { useState, type SubmitEvent } from 'react';

import { PERIOD_LABELS, detectPreset, presetRange, type PeriodPreset } from '../../lib/periods';
import { todayIn, type DateStr } from '../../lib/zoned';
import { usePrefs } from '../../session';
import { Button } from '../../ui/Button';
import { Input, Select } from '../../ui/Field';

interface Props {
  from: DateStr;
  to: DateStr;
  onChange: (from: DateStr, to: DateStr) => void;
  className?: string;
}

/** Selector de periodo: predefinidos + rango personalizado con fechas nativas. */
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
      <label className="relative flex min-w-0 flex-1 sm:flex-none">
        <span className="sr-only">Período</span>
        <CalendarDays
          className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-ink"
          strokeWidth={1.75}
          aria-hidden="true"
        />
        <Select
          value={custom ? 'custom' : preset}
          onChange={(e) => choose(e.target.value as PeriodPreset)}
          className="min-h-11 w-full rounded-full py-2 pl-11 text-[0.875rem] sm:w-48"
          aria-label="Período"
        >
          {(Object.keys(PERIOD_LABELS) as PeriodPreset[]).map((p) => (
            <option key={p} value={p}>
              {PERIOD_LABELS[p]}
            </option>
          ))}
        </Select>
      </label>
      {custom && (
        <form onSubmit={apply} className="flex flex-wrap items-end gap-2">
          <Input
            type="date"
            aria-label="Desde"
            value={draft.from}
            max={draft.to}
            onChange={(e) => setDraft((d) => ({ ...d, from: e.target.value }))}
            className="min-h-11 w-40 rounded-full py-2"
            required
          />
          <Input
            type="date"
            aria-label="Hasta"
            value={draft.to}
            min={draft.from}
            onChange={(e) => setDraft((d) => ({ ...d, to: e.target.value }))}
            className="min-h-11 w-40 rounded-full py-2"
            required
          />
          <Button type="submit">Aplicar</Button>
        </form>
      )}
    </div>
  );
}
