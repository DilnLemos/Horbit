import { addDays, toInstant, type DateStr } from './zoned';

/**
 * Convierte la fecha y las horas de pared que escribe el usuario en instantes UTC.
 * Si la hora de fin no es posterior a la de inicio, el registro termina al día siguiente
 * (p. ej. 22:00 → 02:00). Las reglas de validez las aplica el backend.
 */
export function wallInterval(
  date: DateStr,
  start: string,
  end: string,
  timeZone: string,
): { started_at: string; ended_at: string; crossesMidnight: boolean } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end)) return null;
  const crossesMidnight = end <= start;
  return {
    started_at: toInstant(date, start, timeZone).toISOString(),
    ended_at: toInstant(crossesMidnight ? addDays(date, 1) : date, end, timeZone).toISOString(),
    crossesMidnight,
  };
}
