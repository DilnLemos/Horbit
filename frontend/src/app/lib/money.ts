/**
 * Entrada de tarifas: acepta lo que escribe una persona en Colombia ("50.000", "50000",
 * "50.000,50") y lo convierte al formato de la API ("50000", "50000.50").
 * No hace cálculos: solo normaliza el texto.
 */
export function parseMoneyInput(text: string): string | null {
  let s = text.trim().replace(/[\s$€]|US/g, '');
  if (s === '') return null;
  if (s.includes(',')) {
    s = s.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '');
  }
  if (!/^\d{1,12}(\.\d{1,2})?$/.test(s)) return null;
  return s;
}

/** Valor de la API → texto editable, como se escribe en Colombia ("50000.00" → "50.000", "50000.5" → "50.000,50"). */
export function moneyToInput(value: string | null | undefined): string {
  if (!value) return '';
  const [int, frac = ''] = value.split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  const cents = frac.padEnd(2, '0').slice(0, 2);
  return cents === '00' ? grouped : `${grouped},${cents}`;
}
