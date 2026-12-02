/**
 * Ubica intervalos (registros y bloques planificados) en la rejilla de un día local.
 * Solo geometría de presentación: un intervalo que cruza la medianoche se dibuja en
 * dos días, aunque el backend lo atribuya entero al día de inicio.
 */
import { addDays, toInstant, type DateStr } from './zoned';

export interface Interval {
  start: string;
  end: string | null; // null = en curso
}

export interface Segment<T> {
  item: T;
  /** Minutos desde la medianoche local, recortados a [0, 1440]. */
  startMin: number;
  endMin: number;
  continuesBefore: boolean;
  continuesAfter: boolean;
}

export function segmentsForDay<T>(
  day: DateStr,
  items: T[],
  interval: (item: T) => Interval,
  timeZone: string,
  nowMs: number = Date.now(),
): Segment<T>[] {
  const dayStart = toInstant(day, '00:00', timeZone).getTime();
  const dayEnd = toInstant(addDays(day, 1), '00:00', timeZone).getTime();
  const dayLength = dayEnd - dayStart; // 23, 24 o 25 h según el horario de verano
  const out: Segment<T>[] = [];
  for (const item of items) {
    const { start, end } = interval(item);
    const a = Date.parse(start);
    const b = end ? Date.parse(end) : nowMs;
    if (b <= dayStart || a >= dayEnd) continue;
    const from = Math.max(a, dayStart);
    const to = Math.min(b, dayEnd);
    out.push({
      item,
      startMin: ((from - dayStart) / dayLength) * 1440,
      endMin: ((to - dayStart) / dayLength) * 1440,
      continuesBefore: a < dayStart,
      continuesAfter: b > dayEnd,
    });
  }
  return out.sort((x, y) => x.startMin - y.startMin);
}

/**
 * Reparte en columnas los segmentos que se solapan (vista semana/día), para que ninguno
 * tape a otro. Devuelve la columna de cada segmento y el total de columnas de su grupo.
 */
export function layoutColumns<T>(segments: Segment<T>[]): { segment: Segment<T>; column: number; columns: number }[] {
  const result: { segment: Segment<T>; column: number; columns: number }[] = [];
  let group: { segment: Segment<T>; column: number }[] = [];
  let groupEnd = -1;
  const flush = () => {
    const columns = Math.max(1, ...group.map((g) => g.column + 1));
    for (const g of group) result.push({ ...g, columns });
    group = [];
  };
  for (const segment of segments) {
    if (segment.startMin >= groupEnd && group.length > 0) flush();
    const used = new Set(group.filter((g) => g.segment.endMin > segment.startMin).map((g) => g.column));
    let column = 0;
    while (used.has(column)) column++;
    group.push({ segment, column });
    groupEnd = Math.max(groupEnd, segment.endMin);
  }
  if (group.length > 0) flush();
  return result;
}
