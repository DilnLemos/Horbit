/** Al soltar en el puesto `to`: junto a cuál queda y de qué lado (al subir, antes; al bajar, después). */
export function dropTarget(ids: string[], from: number, to: number): { target_id: string; side: 'before' | 'after' } {
  return { target_id: ids[to]!, side: to < from ? 'before' : 'after' };
}
