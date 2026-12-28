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
vi.mock('../../session', () => ({ usePrefs: () => ({ tz: 'America/Bogota' }) }));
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
  return screen.getByLabelText('Prioridad');
}

describe('TaskDialog: prioridad', () => {
  it('al crear muestra Media y, sin tocarla, no la envía', async () => {
    expect(await fillNew()).toHaveValue('medium');
    expect(await sentBody('Crear actividad')).not.toHaveProperty('priority');
  });

  it('al crear envía la prioridad elegida', async () => {
    await userEvent.selectOptions(await fillNew(), 'high');
    expect(await sentBody('Crear actividad')).toMatchObject({ priority: 'high' });
  });

  it('al editar sin tocar la prioridad no la reenvía', async () => {
    render(<TaskDialog task={existing('high')} onClose={() => {}} />);
    expect(screen.getByLabelText('Prioridad')).toHaveValue('high');
    expect(await sentBody('Guardar cambios')).not.toHaveProperty('priority');
  });

  it('al editar envía la prioridad si cambia, también para volver a Media', async () => {
    render(<TaskDialog task={existing('low')} onClose={() => {}} />);
    await userEvent.selectOptions(screen.getByLabelText('Prioridad'), 'medium');
    expect(await sentBody('Guardar cambios')).toMatchObject({ priority: 'medium' });
  });
});
