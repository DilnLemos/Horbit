import { addDays, addMonths, monthBounds, startOfWeek, type DateStr, type WeekStart } from './zoned';

export type PeriodPreset = 'this_week' | 'this_month' | 'last_month' | 'last_30' | 'custom';

export const PERIOD_LABELS: Record<PeriodPreset, string> = {
  this_week: 'Esta semana',
  this_month: 'Este mes',
  last_month: 'Mes anterior',
  last_30: 'Últimos 30 días',
  custom: 'Personalizado',
};

/** Rango de fechas (inclusive) de un periodo predefinido, relativo a «hoy» en la zona del usuario. */
export function presetRange(
  preset: Exclude<PeriodPreset, 'custom'>,
  today: DateStr,
  weekStart: WeekStart,
): [DateStr, DateStr] {
  switch (preset) {
    case 'this_week': {
      const from = startOfWeek(today, weekStart);
      return [from, addDays(from, 6)];
    }
    case 'this_month':
      return monthBounds(today);
    case 'last_month':
      return monthBounds(addMonths(today, -1));
    case 'last_30':
      return [addDays(today, -29), today];
  }
}

/** Identifica qué periodo predefinido corresponde a un rango, o «custom». */
export function detectPreset(from: DateStr, to: DateStr, today: DateStr, weekStart: WeekStart): PeriodPreset {
  for (const preset of ['this_month', 'this_week', 'last_month', 'last_30'] as const) {
    const [a, b] = presetRange(preset, today, weekStart);
    if (a === from && b === to) return preset;
  }
  return 'custom';
}

function isDateStr(value: string | null): value is DateStr {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value;
}

/**
 * Período tomado de la URL (`from`, `to`). Si falta o no es válido (fecha inexistente, desde
 * posterior a hasta) se usa el predeterminado, en lugar de mandar al backend un rango que
 * rechazaría con un error genérico.
 */
export function periodFromParams(
  from: string | null,
  to: string | null,
  fallback: [DateStr, DateStr],
): [DateStr, DateStr] {
  return isDateStr(from) && isDateStr(to) && from <= to ? [from, to] : fallback;
}
