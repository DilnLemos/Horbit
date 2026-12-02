import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { TimeEntry } from '../../api/types';
import { EntryDialog } from './EntryDialog';

const h = vi.hoisted(() => {
  const task = {
    id: 'task-1',
    title: 'Rediseño de la tienda',
    status: 'in_progress',
    hourly_rate: null,
    effective_hourly_rate: '90000.00',
    company: { id: 'co-1', name: 'Café Andino', status: 'active', currency: 'COP', color: '#7C9CFF' },
  };
  return { task, mutate: vi.fn(), quoteBodies: [] as unknown[] };
});

vi.mock('../../api/hooks', () => ({
  useTasks: () => ({ data: { items: [h.task], total: 1 } }),
  useSaveEntry: () => ({ mutate: h.mutate, isPending: false }),
  useQuote: (body: unknown) => {
    h.quoteBodies.push(body);
    return { data: undefined, isFetching: false, error: null };
  },
}));
vi.mock('../../session', () => ({
  usePrefs: () => ({ tz: 'America/Bogota', timeFormat: '24h', weekStart: 'monday', currency: 'COP' }),
}));

// jsdom no implementa el diálogo modal nativo.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false;
  };
});

beforeEach(() => {
  h.mutate.mockReset();
  h.quoteBodies.length = 0;
});

/** Registro de cronómetro con segundos: 09:00:07 → 11:30:41 en Bogotá. */
const entry = {
  id: 'entry-1',
  task: { id: 'task-1', title: 'Rediseño de la tienda' },
  started_at: '2026-11-18T14:00:07Z',
  ended_at: '2026-11-18T16:30:41Z',
  notes: null,
  billable: true,
  hourly_rate: '90000.00',
} as unknown as TimeEntry;

const save = () => userEvent.click(screen.getByRole('button', { name: /Guardar cambios|Registrar$/ }));

describe('EntryDialog', () => {
  it('al editar solo la nota no reenvía las horas (con segundos) ni la tarifa', async () => {
    render(<EntryDialog entry={entry} onClose={() => {}} />);
    await userEvent.type(screen.getByLabelText('Nota (opcional)'), 'Ajustes del cliente');
    await save();

    await waitFor(() => expect(h.mutate).toHaveBeenCalledTimes(1));
    expect(h.mutate.mock.calls[0][0]).toEqual({ id: 'entry-1', body: { notes: 'Ajustes del cliente' } });
  });

  it('al cambiar la hora de fin envía el intervalo nuevo y nada más', async () => {
    render(<EntryDialog entry={entry} onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText('Fin'), { target: { value: '12:00' } });
    await save();

    await waitFor(() => expect(h.mutate).toHaveBeenCalledTimes(1));
    expect(h.mutate.mock.calls[0][0].body).toEqual({
      started_at: '2026-11-18T14:00:00.000Z',
      ended_at: '2026-11-18T17:00:00.000Z',
    });
  });

  it('la vista previa usa los instantes exactos del registro si las horas no cambian', () => {
    render(<EntryDialog entry={entry} onClose={() => {}} />);
    expect(h.quoteBodies.at(-1)).toMatchObject({ started_at: entry.started_at, ended_at: entry.ended_at });
  });

  it('no re-renderiza en bucle mientras el diálogo está quieto', async () => {
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    render(<EntryDialog entry={entry} onClose={() => {}} />);
    await wait(500); // deja que el debounce (350 ms) se asiente una vez
    const renders = h.quoteBodies.length;
    await wait(1000);
    expect(h.quoteBodies.length).toBe(renders);
  });

  it('rechaza inicio y fin iguales en lugar de crear un registro de 24 h', async () => {
    render(<EntryDialog defaults={{ taskId: 'task-1', date: '2026-11-18' }} onClose={() => {}} />);
    fireEvent.change(screen.getByLabelText('Inicio'), { target: { value: '09:00' } });
    fireEvent.change(screen.getByLabelText('Fin'), { target: { value: '09:00' } });
    await save();

    expect(await screen.findByText('La hora de fin no puede ser igual a la de inicio.')).toBeInTheDocument();
    expect(h.mutate).not.toHaveBeenCalled();
  });
});
