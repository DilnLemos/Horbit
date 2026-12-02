import { moneyToInput, parseMoneyInput } from './money';

describe('parseMoneyInput', () => {
  it.each([
    ['50000', '50000'],
    ['50.000', '50000'],
    ['$ 1.250.000', '1250000'],
    ['50.000,50', '50000.50'],
    ['40,5', '40.5'],
    ['40.50', '40.50'],
    ['0', '0'],
  ])('%s → %s', (input, expected) => {
    expect(parseMoneyInput(input)).toBe(expected);
  });

  it.each(['', 'abc', '-5', '1,234,567', '5.5.5', '1234567890123'])('rechaza %s', (input) => {
    expect(parseMoneyInput(input)).toBeNull();
  });
});

describe('moneyToInput', () => {
  it('agrupa los miles con punto, quita los ceros decimales y usa coma para los centavos', () => {
    expect(moneyToInput('50000.00')).toBe('50.000');
    expect(moneyToInput('50000.5')).toBe('50.000,50');
    expect(moneyToInput('1250000')).toBe('1.250.000');
    expect(moneyToInput('40.00')).toBe('40');
    expect(moneyToInput(null)).toBe('');
  });
});

describe('ida y vuelta', () => {
  it.each(['0', '40.00', '85000.00', '1250000.50', '999999999999.99'])('%s se conserva', (api) => {
    expect(Number(parseMoneyInput(moneyToInput(api)))).toBe(Number(api));
  });
});
