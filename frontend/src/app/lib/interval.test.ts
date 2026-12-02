import { wallInterval } from './interval';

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
