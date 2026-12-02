import { detectPreset, presetRange } from './periods';

describe('presetRange', () => {
  const today = '2026-11-26'; // jueves

  it('calcula la semana según el día de inicio', () => {
    expect(presetRange('this_week', today, 'monday')).toEqual(['2026-11-23', '2026-11-29']);
    expect(presetRange('this_week', today, 'sunday')).toEqual(['2026-11-22', '2026-11-28']);
  });

  it('calcula el mes actual, el anterior y los últimos 30 días', () => {
    expect(presetRange('this_month', today, 'monday')).toEqual(['2026-11-01', '2026-11-30']);
    expect(presetRange('last_month', '2026-01-15', 'monday')).toEqual(['2025-12-01', '2025-12-31']);
    expect(presetRange('last_30', today, 'monday')).toEqual(['2026-10-28', '2026-11-26']);
  });

  it('reconoce un periodo predefinido o lo marca como personalizado', () => {
    expect(detectPreset('2026-11-01', '2026-11-30', today, 'monday')).toBe('this_month');
    expect(detectPreset('2026-11-02', '2026-11-30', today, 'monday')).toBe('custom');
  });
});
