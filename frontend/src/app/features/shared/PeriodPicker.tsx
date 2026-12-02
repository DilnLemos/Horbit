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
}

/** Selector de periodo: predefinidos + rango personalizado con fechas nativas. */
export function PeriodPicker({ from, to, onChange }: Props) {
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
    <div className="flex flex-wrap items-end gap-2">
      <label className="flex flex-col gap-1 text-[0.8125rem] font-medium text-ink-2">
        <span className="sr-only">Periodo</span>
        <Select
          value={custom ? 'custom' : preset}
          onChange={(e) => choose(e.target.value as PeriodPreset)}
          className="w-44"
          aria-label="Periodo"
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
            className="w-40"
            required
          />
          <Input
            type="date"
            aria-label="Hasta"
            value={draft.to}
            min={draft.from}
            onChange={(e) => setDraft((d) => ({ ...d, to: e.target.value }))}
            className="w-40"
            required
          />
          <Button type="submit">Aplicar</Button>
        </form>
      )}
    </div>
  );
}
