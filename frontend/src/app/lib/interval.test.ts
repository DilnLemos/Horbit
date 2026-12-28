import { endAfter, wallInterval } from './interval';

describe('wallInterval', () => {
  it('convierte un intervalo del mismo día', () => {
    expect(wallInterval('2026-03-05', '09:00', '11:30', 'America/Bogota')).toEqual({
      started_at: '2026-03-05T14:00:00.000Z',
      ended_at: '2026-03-05T16:30:00.000Z',
      crossesMidnight: false,
    });
  });

  it('pasa al día siguiente cuando el fin es anterior al inicio (22:00 → 02:00)', () => {
    expect(wallInterval('2026-03-05', '22:00', '02:00', 'America/Bogota')).toEqual({
      started_at: '2026-03-06T03:00:00.000Z',
      ended_at: '2026-03-06T07:00:00.000Z',
      crossesMidnight: true,
    });
  });

  it('no forma un intervalo de 24 h cuando inicio y fin son iguales', () => {
    expect(wallInterval('2026-03-05', '09:00', '09:00', 'America/Bogota')).toBeNull();
  });

  it('devuelve null si faltan datos', () => {
    expect(wallInterval('2026-03-05', '', '02:00', 'America/Bogota')).toBeNull();
  });
});

// AC-CTRL-03
describe('wallInterval con horas imposibles', () => {
  it.each(['25:99', '24:00', '12:60'])('devuelve null con «%s»', (time) => {
    expect(wallInterval('2026-03-05', '09:00', time, 'America/Bogota')).toBeNull();
    expect(wallInterval('2026-03-05', time, '23:00', 'America/Bogota')).toBeNull();
  });
});

// AC-CTRL-03: las duraciones de «Registrar horas».
describe('endAfter', () => {
  it('suma la duración al inicio', () => {
    expect(endAfter('2026-03-05', '09:05', 30, 'America/Bogota')).toBe('09:35');
  });

  it('pasa al día siguiente (22:00 + 4 h → 02:00)', () => {
    expect(endAfter('2026-03-05', '22:00', 240, 'America/Bogota')).toBe('02:00');
  });

  it('suma tiempo real aunque cambie el horario de verano', () => {
    // En Nueva York, el 8 de marzo de 2026 las 02:00 saltan a las 03:00.
    expect(endAfter('2026-03-08', '01:00', 120, 'America/New_York')).toBe('04:00');
  });
});
