import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { Task } from '../../api/types';
import { TaskDialog } from './TaskDialog';

// AC-TASK-11 y R1 (despliegue): el backend anterior rechaza los campos que no conoce, así que la
// prioridad solo viaja si la persona la cambia.
const h = vi.hoisted(() => ({
  mutate: vi.fn(),
  company: { id: 'co-1', name: 'Café Andino', status: 'active', currency: 'COP', default_hourly_rate: '90000.00' },
}));

vi.mock('../../api/hooks', () => ({
  useCompanies: () => ({ data: [h.company] }),
  useSaveTask: () => ({ mutate: h.mutate, isPending: false }),
}));
vi.mock('../../session', () => ({
  usePrefs: () => ({ tz: 'America/Bogota', timeFormat: '24h', weekStart: 'monday' }),
}));
vi.mock('../../ui/Toast', () => ({ useToast: () => vi.fn() }));

// jsdom no implementa el diálogo modal nativo.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
    this.open = false;
  };
});

beforeEach(() => h.mutate.mockReset());

const existing = (priority?: string) =>
  ({
    id: 'task-1',
    title: 'Rediseño de la tienda',
    status: 'pending',
    company: h.company,
    description: null,
    hourly_rate: null,
    due_date: null,
    priority,
  }) as unknown as Task;

async function sentBody(button: 'Crear actividad' | 'Guardar cambios') {
  await userEvent.click(screen.getByRole('button', { name: button }));
  await waitFor(() => expect(h.mutate).toHaveBeenCalledTimes(1));
  return h.mutate.mock.calls[0][0].body as Record<string, unknown>;
}

async function fillNew() {
  render(<TaskDialog defaultCompanyId="co-1" onClose={() => {}} />);
  await userEvent.type(screen.getByLabelText('Actividad'), 'Logo');
  return priority();
}

const priority = () => screen.getByRole('combobox', { name: 'Prioridad' });
async function choosePriority(name: string) {
  await userEvent.click(priority());
  await userEvent.click(screen.getByRole('option', { name }));
}

describe('TaskDialog: prioridad', () => {
  it('al crear muestra Media y, sin tocarla, no la envía', async () => {
    expect(await fillNew()).toHaveTextContent(/^Media$/);
    expect(await sentBody('Crear actividad')).not.toHaveProperty('priority');
  });

  it('al crear envía la prioridad elegida', async () => {
    await fillNew();
    await choosePriority('Alta');
    expect(await sentBody('Crear actividad')).toMatchObject({ priority: 'high' });
  });

  it('al editar sin tocar la prioridad no la reenvía', async () => {
    render(<TaskDialog task={existing('high')} onClose={() => {}} />);
    expect(priority()).toHaveTextContent(/^Alta$/);
    expect(await sentBody('Guardar cambios')).not.toHaveProperty('priority');
  });

  it('al editar envía la prioridad si cambia, también para volver a Media', async () => {
    render(<TaskDialog task={existing('low')} onClose={() => {}} />);
    await choosePriority('Media');
    expect(await sentBody('Guardar cambios')).toMatchObject({ priority: 'medium' });
  });
});
