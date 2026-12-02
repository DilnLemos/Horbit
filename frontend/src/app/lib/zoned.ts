/**
 * Fechas "de pared" en la zona del usuario ↔ instantes UTC, sin dependencias.
 *
 * Las fechas de calendario viajan como texto `AAAA-MM-DD` y su aritmética se hace en UTC,
 * así nunca dependen de la zona del navegador. Los instantes se convierten con Intl.
 */

export type DateStr = string; // AAAA-MM-DD
export type WeekStart = 'monday' | 'sunday';

export interface ZonedParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(timeZone: string): Intl.DateTimeFormat {
  let f = formatters.get(timeZone);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    formatters.set(timeZone, f);
  }
  return f;
}

export function zonedParts(instant: Date | string | number, timeZone: string): ZonedParts {
  const date = instant instanceof Date ? instant : new Date(instant);
  const parts: Record<string, number> = {};
  for (const p of formatterFor(timeZone).formatToParts(date)) {
    if (p.type !== 'literal') parts[p.type] = Number(p.value);
  }
  return {
    year: parts.year,
    month: parts.month,
    day: parts.day,
    hour: parts.hour === 24 ? 0 : parts.hour,
    minute: parts.minute,
    second: parts.second,
  };
}

/** Diferencia (minutos) entre la hora de pared de la zona y UTC en ese instante. */
export function offsetMinutes(instant: Date, timeZone: string): number {
  const p = zonedParts(instant, timeZone);
  const wallAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  const truncated = Math.floor(instant.getTime() / 1000) * 1000;
  return Math.round((wallAsUtc - truncated) / 60000);
}

function pad(n: number, size = 2): string {
  return String(n).padStart(size, '0');
}

export function dateStr(year: number, month: number, day: number): DateStr {
  return `${pad(year, 4)}-${pad(month)}-${pad(day)}`;
}

function parseDate(d: DateStr): [number, number, number] {
  const [y, m, day] = d.split('-').map(Number);
  return [y, m, day];
}

/**
 * Instante que corresponde a `fecha hora:minuto` en la zona dada.
 * En un hueco de horario de verano (hora inexistente) se desplaza hacia adelante,
 * igual que hace el navegador; en una hora repetida se elige la primera.
 */
export function toInstant(date: DateStr, time: string, timeZone: string): Date {
  const [y, m, d] = parseDate(date);
  const [hh, mm] = time.split(':').map(Number);
  const wall = Date.UTC(y, m - 1, d, hh, mm);
  // Las zonas reales cambian de desfase como mucho una vez en ±1 día.
  const before = offsetMinutes(new Date(wall - 86_400_000), timeZone);
  const after = offsetMinutes(new Date(wall + 86_400_000), timeZone);
  const valid = [...new Set([before, after])]
    .map((offset) => wall - offset * 60_000)
    .filter((t) => {
      const p = zonedParts(new Date(t), timeZone);
      return p.year === y && p.month === m && p.day === d && p.hour === hh && p.minute === mm;
    });
  if (valid.length > 0) return new Date(Math.min(...valid)); // hora repetida → la primera
  return new Date(wall - before * 60_000); // hueco → se desplaza hacia adelante
}

export function localDate(instant: Date | string, timeZone: string): DateStr {
  const p = zonedParts(instant, timeZone);
  return dateStr(p.year, p.month, p.day);
}

export function localTime(instant: Date | string, timeZone: string): string {
  const p = zonedParts(instant, timeZone);
  return `${pad(p.hour)}:${pad(p.minute)}`;
}

/** Minutos transcurridos desde la medianoche local (para ubicar bloques en la rejilla). */
export function minutesIntoDay(instant: Date | string, timeZone: string): number {
  const p = zonedParts(instant, timeZone);
  return p.hour * 60 + p.minute + p.second / 60;
}

export function todayIn(timeZone: string, now: Date = new Date()): DateStr {
  return localDate(now, timeZone);
}

export function addDays(date: DateStr, days: number): DateStr {
  const [y, m, d] = parseDate(date);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return dateStr(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate());
}

export function addMonths(date: DateStr, months: number): DateStr {
  const [y, m] = parseDate(date);
  const t = new Date(Date.UTC(y, m - 1 + months, 1));
  return dateStr(t.getUTCFullYear(), t.getUTCMonth() + 1, 1);
}

/** Día de la semana con lunes = 0 … domingo = 6. */
export function weekdayIndex(date: DateStr): number {
  const [y, m, d] = parseDate(date);
  return (new Date(Date.UTC(y, m - 1, d)).getUTCDay() + 6) % 7;
}

export function startOfWeek(date: DateStr, startsOn: WeekStart): DateStr {
  const wd = weekdayIndex(date);
  const offset = startsOn === 'monday' ? wd : (wd + 1) % 7;
  return addDays(date, -offset);
}

export function monthBounds(date: DateStr): [DateStr, DateStr] {
  const first = addMonths(date, 0);
  return [first, addDays(addMonths(date, 1), -1)];
}

export function daysBetween(from: DateStr, to: DateStr): DateStr[] {
  const out: DateStr[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

export function compareDates(a: DateStr, b: DateStr): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
