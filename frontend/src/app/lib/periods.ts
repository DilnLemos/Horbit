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
