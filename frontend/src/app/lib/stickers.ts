/**
 * Colores de empresa → pegatinas del rediseño 2026 (01-direccion-creativa.md §4.2).
 *
 * El backend valida y guarda los ocho valores de `COMPANY_COLORS`; el contrato no cambia. La
 * interfaz traduce cada valor guardado a su pegatina (relleno) y a su tinte (planificado) para
 * barras y calendario, y a un pastel y un tono profundo para su planeta (F1-19).
 */
const STICKERS: Record<string, { name: string; fill: string; tint: string; planet: string; deep: string }> = {
  '#7C9CFF': { name: 'Voltio', fill: '#6F7CFF', tint: '#E3E6FF', planet: '#B6C9FF', deep: '#2B3585' },
  '#4FD1C5': { name: 'Menta', fill: '#2FD9B9', tint: '#D5F7F0', planet: '#95EEDC', deep: '#0B4A40' },
  '#F6AD55': { name: 'Sol', fill: '#FFC633', tint: '#FFF2CC', planet: '#F3D595', deep: '#6B3500' },
  '#F687B3': { name: 'Chicle', fill: '#FF8AD0', tint: '#FFE3F3', planet: '#FAB2D5', deep: '#7A1650' },
  '#9AE66E': { name: 'Lima', fill: '#B4EF3E', tint: '#EDFBD1', planet: '#D0EDAA', deep: '#2F4A0C' },
  '#B794F4': { name: 'Lavanda', fill: '#C5A6FF', tint: '#F0E8FF', planet: '#E8D1FF', deep: '#4B2A86' },
  '#FC8181': { name: 'Rubí', fill: '#FF5C7A', tint: '#FFE0E6', planet: '#FEB7B2', deep: '#7C1A24' },
  '#63B3ED': { name: 'Cielo', fill: '#4FC3FF', tint: '#DDF3FF', planet: '#8ADCFA', deep: '#0B4560' },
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

/** Colores del planeta de un color guardado (un valor desconocido usa el propio valor y tinta). */
export function planetStyle(stored: string): { '--planet-c': string; '--planet-d': string } {
  const sticker = STICKERS[stored.toUpperCase()];
  return { '--planet-c': sticker?.planet ?? stored, '--planet-d': sticker?.deep ?? '#0D0D12' };
}
