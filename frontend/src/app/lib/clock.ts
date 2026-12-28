/** Hora de pared escrita a mano (AC-CTRL-03). Devuelve y compara siempre en `HH:mm` de 24 h. */
import { z } from 'zod';

/** Lo que emite el campo cuando lo escrito no es una hora: no se puede confundir con «sin hora» (''). */
export const INVALID_TIME = 'invalid';

export const isTime = (value: string): boolean => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);

export function parseTime(text: string, format: '24h' | '12h'): string | null {
  const match =
    format === '24h'
      ? /^(\d{1,2}):?(\d{2})$/.exec(text.trim())
      : /^(\d{1,2}):?(\d{2})\s*([ap])\.?\s*m\.?$/i.exec(text.trim());
  if (!match) return null;
  let hour = Number(match[1]);
  if (format === '12h') {
    // Sin «a. m.» o «p. m.» no se adivina: serían 12 horas de error.
    if (hour < 1 || hour > 12) return null;
    hour = (hour % 12) + (match[3]!.toLowerCase() === 'p' ? 12 : 0);
  }
  const value = `${String(hour).padStart(2, '0')}:${match[2]}`;
  return isTime(value) ? value : null;
}

export const badTimeMessage = (format: '24h' | '12h') =>
  `Esa hora no existe. Usa el formato ${format === '12h' ? '9:05 a. m.' : '09:05'}.`;

/** Campo de hora obligatorio de un formulario. */
export const timeSchema = (missing: string, format: '24h' | '12h') =>
  z
    .string()
    .min(1, missing)
    .refine((v) => !v || isTime(v), badTimeMessage(format));
