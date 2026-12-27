import {
  formatClock,
  formatDate,
  formatDateLong,
  formatDayMonth,
  formatDuration,
  formatMoney,
  formatTime,
  formatTimer,
  formatTimeZone,
  plural,
  STATUS_LABELS,
} from './format';

describe('formatMoney', () => {
  it('usa el formato colombiano sin decimales en COP', () => {
    expect(formatMoney('4821250', 'COP')).toBe('$ 4.821.250');
    expect(formatMoney('50000.00', 'COP')).toBe('$ 50.000');
    expect(formatMoney('0', 'COP')).toBe('$ 0');
  });

  it('conserva los centavos de una tarifa en COP', () => {
    expect(formatMoney('50000.50', 'COP')).toBe('$ 50.000,50');
  });

  it('muestra dos decimales en USD y EUR', () => {
    expect(formatMoney('1234.5', 'USD')).toBe('US$ 1.234,50');
    expect(formatMoney('40', 'EUR')).toBe('€ 40,00');
  });

  it('no pierde precisión con importes grandes (sin pasar por float)', () => {
    expect(formatMoney('99999999999999.99', 'USD')).toBe('US$ 99.999.999.999.999,99');
  });
});

describe('duraciones', () => {
  it('resume en horas y minutos', () => {
    expect(formatDuration(0)).toBe('0 min');
    expect(formatDuration(30)).toBe('menos de 1 min');
    expect(formatDuration(45 * 60)).toBe('45 min');
    expect(formatDuration(2 * 3600)).toBe('2 h');
    expect(formatDuration(2 * 3600 + 30 * 60 + 59)).toBe('2 h 30 min');
  });

  it('muestra la duración exacta con segundos', () => {
    expect(formatClock(9005)).toBe('2:30:05');
    expect(formatClock(36 * 3600)).toBe('36:00:00');
    expect(formatTimer(4367)).toBe('01:12:47');
  });
});

describe('fechas y horas', () => {
  it('formatea fechas como dd/mm/aaaa', () => {
    expect(formatDate('2026-11-26')).toBe('26/11/2026');
  });

  it('abrevia día y mes sin preposición', () => {
    expect(formatDayMonth('2026-12-03')).toBe('3 dic');
    expect(formatDayMonth('2026-09-30')).toBe('30 sept');
  });

  it('escribe la fecha larga en español', () => {
    expect(formatDateLong('2026-11-26')).toBe('Jueves, 26 de noviembre');
  });

  it('respeta la preferencia de 24 h o 12 h en la zona del usuario', () => {
    const instant = '2026-03-05T19:05:00Z';
    expect(formatTime(instant, 'America/Bogota', '24h')).toBe('14:05');
    expect(formatTime(instant, 'America/Bogota', '12h')).toMatch(/^2:05 p\.\s?m\.$/);
  });
});

describe('formatTimeZone', () => {
  // AC-REP-13 (F1-21): quien abre el enlace ve las horas en la zona de la persona, con su nombre.
  it('nombra la zona en español, sin depender de la época del año', () => {
    expect(formatTimeZone('America/Bogota')).toBe('hora estándar de Colombia');
    expect(formatTimeZone('America/New_York')).toBe('hora oriental');
  });
});

describe('plural', () => {
  it('usa el singular solo para 1', () => {
    expect(plural(1, 'actividad', 'actividades')).toBe('1 actividad');
    expect(plural(0, 'actividad', 'actividades')).toBe('0 actividades');
    expect(plural(3, 'actividad', 'actividades')).toBe('3 actividades');
  });
});

describe('STATUS_LABELS', () => {
  // AC-TASK-15: solo cambia el texto de `completed`; el valor de la API sigue igual.
  it('llama «En aprobación» a completed', () => {
    expect(STATUS_LABELS.completed).toBe('En aprobación');
  });
});
