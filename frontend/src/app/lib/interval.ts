import { isTime } from './clock';
import { addDays, localTime, toInstant, type DateStr } from './zoned';

export const SAME_TIME_MESSAGE = 'La hora de fin no puede ser igual a la de inicio.';

/**
 * Convierte la fecha y las horas de pared que escribe el usuario en instantes UTC.
 * Si la hora de fin es anterior a la de inicio, el registro termina al día siguiente
 * (p. ej. 22:00 → 02:00). Inicio y fin iguales no forman un intervalo (serían 24 h exactas,
 * casi siempre un error de tecleo): devuelve null. Las reglas de validez las aplica el backend.
 */
export function wallInterval(
  date: DateStr,
  start: string,
  end: string,
  timeZone: string,
): { started_at: string; ended_at: string; crossesMidnight: boolean } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !isTime(start) || !isTime(end)) return null;
  if (start === end) return null;
  const crossesMidnight = end < start;
  return {
    started_at: toInstant(date, start, timeZone).toISOString(),
    ended_at: toInstant(crossesMidnight ? addDays(date, 1) : date, end, timeZone).toISOString(),
    crossesMidnight,
  };
}

/** Hora de fin tras una duración: se suma tiempo real, también al cambiar el horario de verano. */
// shortcut: solo devuelve `HH:mm`; en la hora repetida de ese cambio el fin puede leerse como del día
// siguiente. Si se admite una zona con verano como caso común, devolver el instante.
export function endAfter(date: DateStr, start: string, minutes: number, timeZone: string): string {
  return localTime(new Date(toInstant(date, start, timeZone).getTime() + minutes * 60_000), timeZone);
}
