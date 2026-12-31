/**
 * Formato colombiano (es-CO) para la interfaz. Solo presenta valores calculados por el
 * backend: nunca suma, multiplica ni redondea dinero (ADR-006).
 */
import type { Currency } from '../api/types';
import { localDate, type DateStr } from './zoned';

const SYMBOLS: Record<Currency, string> = { COP: '$', USD: 'US$', EUR: '€' };
const DECIMALS: Record<Currency, number> = { COP: 0, USD: 2, EUR: 2 };

function group(integer: string): string {
  return integer.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * "1234567.00" → "$ 1.234.567". Las tarifas con centavos los conservan ("$ 50.000,50");
 * USD y EUR siempre muestran dos decimales.
 */
export function formatMoney(amount: string, currency: Currency): string {
  const negative = amount.startsWith('-');
  const [intPart, fracPart = ''] = amount.replace('-', '').split('.');
  const cents = fracPart.padEnd(2, '0').slice(0, 2);
  const showCents = DECIMALS[currency] > 0 || cents !== '00';
  const body = group(intPart.replace(/^0+(?=\d)/, '')) + (showCents ? `,${cents}` : '');
  return `${negative ? '-' : ''}${SYMBOLS[currency]} ${body}`;
}

/** 2012 → «2.012». */
export function formatCount(count: number): string {
  return group(String(count));
}

/** «1 actividad», «3 actividades». */
export function plural(count: number, one: string, many: string): string {
  return `${count} ${count === 1 ? one : many}`;
}

/** Resumen legible: "2 h 30 min", "45 min", "menos de 1 min". */
export function formatDuration(seconds: number): string {
  if (seconds <= 0) return '0 min';
  if (seconds < 60) return 'menos de 1 min';
  const totalMinutes = Math.floor(seconds / 60);
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** Duración exacta para tablas: "2:30:05" (sin redondear segundos). */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

/** Cronómetro: "01:12:47". */
export function formatTimer(seconds: number): string {
  const [h, m, s] = formatClock(seconds).split(':');
  return `${h.padStart(2, '0')}:${m}:${s}`;
}

export function formatDate(date: DateStr): string {
  const [y, m, d] = date.split('-');
  return `${d}/${m}/${y}`;
}

const longDate = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'UTC',
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});
const shortDay = new Intl.DateTimeFormat('es-CO', { timeZone: 'UTC', weekday: 'short' });
const monthYear = new Intl.DateTimeFormat('es-CO', { timeZone: 'UTC', month: 'long', year: 'numeric' });
const shortMonth = new Intl.DateTimeFormat('es-CO', { timeZone: 'UTC', month: 'short' });

function utcDate(date: DateStr): Date {
  const [y, m, d] = date.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "Jueves 26 de noviembre". */
export function formatDateLong(date: DateStr): string {
  return capitalize(longDate.format(utcDate(date)));
}

/** "jue" (sin punto). */
export function formatWeekdayShort(date: DateStr): string {
  return shortDay.format(utcDate(date)).replace('.', '');
}

/** "Noviembre de 2026". */
export function formatMonthYear(date: DateStr): string {
  return capitalize(monthYear.format(utcDate(date)));
}

/** "26 nov" (sin el «de» que añade es-CO, para que quepa en columnas estrechas). */
export function formatDayMonth(date: DateStr): string {
  return `${Number(date.slice(8))} ${shortMonth.format(utcDate(date)).replace('.', '')}`;
}

const timeFormatters = new Map<string, Intl.DateTimeFormat>();

/** Hora local del usuario: "14:05" o "2:05 p. m.". */
export function formatTime(instant: string | Date, timeZone: string, timeFormat: '24h' | '12h'): string {
  const key = `${timeZone}|${timeFormat}`;
  let f = timeFormatters.get(key);
  if (!f) {
    f = new Intl.DateTimeFormat('es-CO', {
      timeZone,
      hour: timeFormat === '12h' ? 'numeric' : '2-digit',
      minute: '2-digit',
      hourCycle: timeFormat === '12h' ? 'h12' : 'h23',
    });
    timeFormatters.set(key, f);
  }
  return f.format(instant instanceof Date ? instant : new Date(instant)).replace(/ /g, ' ');
}

export function formatTimeRange(
  start: string,
  end: string | null,
  timeZone: string,
  timeFormat: '24h' | '12h',
): string {
  const a = formatTime(start, timeZone, timeFormat);
  return end ? `${a} – ${formatTime(end, timeZone, timeFormat)}` : `${a} – en curso`;
}

export const STATUS_LABELS = {
  pending: 'Pendiente',
  in_progress: 'En curso',
  completed: 'En aprobación',
  delivered: 'Entregada',
  cancelled: 'Cancelada',
} as const;

export const PRIORITY_LABELS = { high: 'Alta', medium: 'Media', low: 'Baja' } as const;

export const CURRENCY_LABELS: Record<Currency, string> = {
  COP: 'Peso colombiano (COP)',
  USD: 'Dólar estadounidense (USD)',
  EUR: 'Euro (EUR)',
};

/** "01/12/2026, 10:15": día y hora de un instante en la zona dada. */
export function formatDateTime(instant: string, timeZone: string, timeFormat: '24h' | '12h'): string {
  return `${formatDate(localDate(instant, timeZone))}, ${formatTime(instant, timeZone, timeFormat)}`;
}

/** "hora estándar de Colombia": nombre genérico, que no cambia con la época del año. */
export function formatTimeZone(timeZone: string): string {
  const parts = new Intl.DateTimeFormat('es-CO', { timeZone, timeZoneName: 'longGeneric' }).formatToParts();
  return parts.find((p) => p.type === 'timeZoneName')?.value ?? timeZone;
}

/** Hora de pared `HH:mm` como la escribe la persona: "14:05" o "2:05 p. m.". */
export function formatWallTime(value: string, timeFormat: '24h' | '12h'): string {
  if (timeFormat === '24h' || !value) return value;
  const [h, m] = value.split(':');
  return `${Number(h) % 12 || 12}:${m} ${Number(h) < 12 ? 'a. m.' : 'p. m.'}`;
}

/** "mié 2 dic 2026". */
export function formatDateShort(date: DateStr): string {
  return `${formatWeekdayShort(date)} ${formatDayMonth(date)} ${date.slice(0, 4)}`;
}
