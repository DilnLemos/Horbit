import { elapsedSeconds } from './useElapsed';

describe('elapsedSeconds', () => {
  const start = '2026-03-05T14:00:00Z';
  const at = (iso: string) => Date.parse(iso);

  it('cuenta los segundos desde el inicio', () => {
    expect(elapsedSeconds(start, 0, at('2026-03-05T15:12:47Z'))).toBe(4367);
  });

  it('corrige el desfase del reloj local con el del servidor', () => {
    // El reloj local va 30 s atrasado: el servidor está 30 000 ms por delante.
    expect(elapsedSeconds(start, 30_000, at('2026-03-05T14:00:00Z'))).toBe(30);
  });

  it('nunca devuelve negativos', () => {
    expect(elapsedSeconds(start, -5_000, at('2026-03-05T14:00:01Z'))).toBe(0);
  });

  it('sigue contando al cruzar la medianoche', () => {
    expect(elapsedSeconds('2026-03-05T04:30:00Z', 0, at('2026-03-05T05:30:00Z'))).toBe(3600);
  });
});
