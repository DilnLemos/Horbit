import { layoutColumns, segmentsForDay } from './timeline';

const tz = 'America/Bogota';
const iv = (x: { start: string; end: string | null }) => x;

describe('segmentsForDay', () => {
  it('ubica un registro en minutos locales', () => {
    const [s] = segmentsForDay('2026-03-05', [{ start: '2026-03-05T14:00:00Z', end: '2026-03-05T16:30:00Z' }], iv, tz);
    expect(s.startMin).toBe(9 * 60);
    expect(s.endMin).toBe(11 * 60 + 30);
  });

  it('divide un registro que cruza la medianoche entre los dos días', () => {
    const item = { start: '2026-03-06T03:00:00Z', end: '2026-03-06T07:00:00Z' }; // 22:00–02:00 local
    const [first] = segmentsForDay('2026-03-05', [item], iv, tz);
    const [second] = segmentsForDay('2026-03-06', [item], iv, tz);
    expect([first.startMin, first.endMin, first.continuesAfter]).toEqual([22 * 60, 1440, true]);
    expect([second.startMin, second.endMin, second.continuesBefore]).toEqual([0, 120, true]);
  });

  it('dibuja un registro en curso hasta ahora', () => {
    const now = Date.parse('2026-03-05T15:00:00Z');
    const [s] = segmentsForDay('2026-03-05', [{ start: '2026-03-05T14:00:00Z', end: null }], iv, tz, now);
    expect(s.endMin).toBe(10 * 60);
  });

  it('ignora lo que no toca el día', () => {
    expect(
      segmentsForDay('2026-03-07', [{ start: '2026-03-05T14:00:00Z', end: '2026-03-05T15:00:00Z' }], iv, tz),
    ).toEqual([]);
  });
});

describe('layoutColumns', () => {
  it('pone en columnas distintas los bloques solapados', () => {
    const segs = segmentsForDay(
      '2026-03-05',
      [
        { start: '2026-03-05T14:00:00Z', end: '2026-03-05T16:00:00Z' },
        { start: '2026-03-05T15:00:00Z', end: '2026-03-05T17:00:00Z' },
        { start: '2026-03-05T18:00:00Z', end: '2026-03-05T19:00:00Z' },
      ],
      iv,
      tz,
    );
    const laid = layoutColumns(segs).map((l) => [l.column, l.columns]);
    expect(laid).toEqual([
      [0, 2],
      [1, 2],
      [0, 1],
    ]);
  });
});
