// controls.spec.md — AC-CTRL-03: hora escrita a mano.
import { INVALID_TIME, isTime, parseTime } from './clock';

describe('parseTime', () => {
  it.each([
    ['09:07', '24h', '09:07'],
    ['907', '24h', '09:07'],
    ['0907', '24h', '09:07'],
    ['23:59', '24h', '23:59'],
    ['00:00', '24h', '00:00'],
    ['9:07 p. m.', '12h', '21:07'],
    ['9:07 pm', '12h', '21:07'],
    ['9:07 a. m.', '12h', '09:07'],
    ['12:00 a. m.', '12h', '00:00'],
    ['12:30 p. m.', '12h', '12:30'],
  ] as const)('«%s» en %s es %s', (text, format, expected) => {
    expect(parseTime(text, format)).toBe(expected);
  });

  it.each([
    ['25:99', '24h'],
    ['24:00', '24h'],
    ['09:60', '24h'],
    ['9:', '24h'],
    ['9:0', '24h'],
    ['', '24h'],
    ['nueve', '24h'],
    // En 12 h, sin «a. m.» o «p. m.» no se adivina.
    ['9:07', '12h'],
    ['13:00 p. m.', '12h'],
    ['0:30 a. m.', '12h'],
  ] as const)('«%s» en %s no es una hora', (text, format) => {
    expect(parseTime(text, format)).toBeNull();
  });
});

describe('isTime', () => {
  it('admite de 00:00 a 23:59 en formato HH:mm', () => {
    expect(['00:00', '09:07', '23:59'].map(isTime)).toEqual([true, true, true]);
  });

  it('rechaza horas imposibles, incompletas y el valor de hora inválida', () => {
    expect(['24:00', '25:99', '12:60', '9:07', '', INVALID_TIME].map(isTime)).toEqual(Array(6).fill(false));
    // Vacío significa «sin hora»: no puede confundirse con una hora mal escrita.
    expect(INVALID_TIME).not.toBe('');
  });
});
