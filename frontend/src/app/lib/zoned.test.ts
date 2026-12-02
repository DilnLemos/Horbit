import {
  addDays,
  addMonths,
  daysBetween,
  localDate,
  localTime,
  minutesIntoDay,
  monthBounds,
  startOfWeek,
  toInstant,
  weekdayIndex,
} from './zoned';

describe('toInstant', () => {
  it('convierte hora de pared de Bogotá (UTC−5, sin horario de verano)', () => {
    expect(toInstant('2026-03-05', '14:30', 'America/Bogota').toISOString()).toBe(
      '2026-03-05T19:30:00.000Z',
    );
  });

  it('cruza la medianoche UTC correctamente', () => {
    expect(toInstant('2026-03-05', '21:15', 'America/Bogota').toISOString()).toBe(
      '2026-03-06T02:15:00.000Z',
    );
  });

  it('desplaza hacia adelante una hora inexistente (inicio de horario de verano)', () => {
    // Nueva York salta de 02:00 a 03:00 el 8 de marzo de 2026.
    expect(toInstant('2026-03-08', '02:30', 'America/New_York').toISOString()).toBe(
      '2026-03-08T07:30:00.000Z',
    );
  });

  it('elige la primera ocurrencia de una hora repetida (fin de horario de verano)', () => {
    expect(toInstant('2026-11-01', '01:30', 'America/New_York').toISOString()).toBe(
      '2026-11-01T05:30:00.000Z',
    );
  });

  it('es la inversa de localDate/localTime', () => {
    const tz = 'Europe/Madrid';
    const instant = toInstant('2026-07-14', '09:05', tz);
    expect(localDate(instant, tz)).toBe('2026-07-14');
    expect(localTime(instant, tz)).toBe('09:05');
  });
});

describe('aritmética de fechas', () => {
  it('suma días y meses sin depender de la zona del navegador', () => {
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-01');
  });

  it('calcula el inicio de semana según la preferencia', () => {
    expect(weekdayIndex('2026-11-26')).toBe(3); // jueves
    expect(startOfWeek('2026-11-26', 'monday')).toBe('2026-11-23');
    expect(startOfWeek('2026-11-26', 'sunday')).toBe('2026-11-22');
    expect(startOfWeek('2026-11-22', 'sunday')).toBe('2026-11-22');
  });

  it('devuelve los límites del mes y los días de un rango', () => {
    expect(monthBounds('2026-02-14')).toEqual(['2026-02-01', '2026-02-28']);
    expect(monthBounds('2028-02-14')).toEqual(['2028-02-01', '2028-02-29']);
    expect(daysBetween('2026-12-30', '2027-01-02')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
  });

  it('ubica un instante en minutos desde la medianoche local', () => {
    expect(minutesIntoDay('2026-03-05T19:30:30Z', 'America/Bogota')).toBe(14 * 60 + 30.5);
  });
});
