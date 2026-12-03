/**
 * Colores de empresa → pegatinas del rediseño 2026 (01-direccion-creativa.md §4.2).
 *
 * El backend valida y guarda los ocho valores de `COMPANY_COLORS`; el contrato no cambia. La
 * interfaz traduce cada valor guardado a su pegatina (relleno) y a su tinte (planificado).
 */
const STICKERS: Record<string, { name: string; fill: string; tint: string }> = {
  '#7C9CFF': { name: 'Voltio', fill: '#6F7CFF', tint: '#E3E6FF' },
  '#4FD1C5': { name: 'Menta', fill: '#2FD9B9', tint: '#D5F7F0' },
  '#F6AD55': { name: 'Sol', fill: '#FFC633', tint: '#FFF2CC' },
  '#F687B3': { name: 'Chicle', fill: '#FF8AD0', tint: '#FFE3F3' },
  '#9AE66E': { name: 'Lima', fill: '#B4EF3E', tint: '#EDFBD1' },
  '#B794F4': { name: 'Lavanda', fill: '#C5A6FF', tint: '#F0E8FF' },
  '#FC8181': { name: 'Rubí', fill: '#FF5C7A', tint: '#FFE0E6' },
  '#63B3ED': { name: 'Cielo', fill: '#4FC3FF', tint: '#DDF3FF' },
};

/** Relleno de pegatina para un color guardado (un valor desconocido se usa tal cual). */
export function stickerFill(stored: string): string {
  return STICKERS[stored.toUpperCase()]?.fill ?? stored;
}

/** Tinte claro para bloques planificados. */
export function stickerTint(stored: string): string {
  return STICKERS[stored.toUpperCase()]?.tint ?? `color-mix(in srgb, ${stored} 22%, white)`;
}

/** Nombre de la pegatina («Voltio», «Menta»…), para el selector de color. */
export function stickerName(stored: string): string | undefined {
  return STICKERS[stored.toUpperCase()]?.name;
}
