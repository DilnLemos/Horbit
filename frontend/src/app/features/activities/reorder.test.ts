import { dropTarget } from './reorder';

// AC-TASK-14: `from` y `to` son puestos (índices) dentro de la lista que se ve.
const ids = ['a', 'b', 'c', 'd'];

describe('dropTarget', () => {
  it('al subir, queda antes de la que ocupa el destino', () => {
    expect(dropTarget(ids, 2, 1)).toEqual({ target_id: 'b', side: 'before' });
    expect(dropTarget(ids, 3, 0)).toEqual({ target_id: 'a', side: 'before' });
  });

  it('al bajar, queda después de la que ocupa el destino', () => {
    expect(dropTarget(ids, 1, 2)).toEqual({ target_id: 'c', side: 'after' });
    expect(dropTarget(ids, 0, 3)).toEqual({ target_id: 'd', side: 'after' });
  });
});
