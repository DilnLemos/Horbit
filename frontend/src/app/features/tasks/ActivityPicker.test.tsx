// time-tracking.spec.md — AC-TIME-16: primero la empresa y después sus actividades.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState, type ComponentProps } from 'react';

import { ActivityPicker } from './ActivityPicker';

vi.mock('../../session', () => ({
  usePrefs: () => ({ tz: 'America/Bogota', timeFormat: '24h', weekStart: 'monday', currency: 'COP' }),
}));

const OPEN = ['pending', 'in_progress'] as const;
const ALL_BUT_CANCELLED = ['pending', 'in_progress', 'completed', 'delivered'] as const;

const company = (id: string, name: string, status = 'active') => ({
  id,
  name,
  status,
  color: '#7C9CFF',
  currency: 'COP' as const,
  default_hourly_rate: '90000.00',
  stats: { tasks_count: 2, open_tasks_count: 2, month_seconds: 0, month_amount: '0' },
});
const norte = company('co-norte', 'Estudio Norte');
const lumbre = company('co-lumbre', 'Café Lumbre');
const vacia = company('co-vacia', 'Casa Verde');
const vieja = company('co-vieja', 'Bruma Films', 'archived');

const task = (id: string, title: string, owner = norte, status = 'in_progress') => ({
  id,
  title,
  status,
  priority: 'medium',
  due_date: null,
  company: owner,
});
// En el orden en que las entrega la API: no es alfabético y la entregada va al final.
const TASKS = [
  task('t-web', 'Web de reservas'),
  task('t-pago', 'Formulario de pago', norte, 'pending'),
  task('t-audit', 'Auditoría', norte, 'delivered'),
  task('t-sede', 'Identidad de la sede', lumbre),
];

const entry = (t: ReturnType<typeof task>, ended: string | null = '2026-12-01T16:00:00Z') => ({
  id: crypto.randomUUID(),
  task: { id: t.id, title: t.title, status: t.status },
  company: t.company,
  started_at: '2026-12-01T14:00:00Z',
  ended_at: ended,
});

let entries: (limit: number) => ReturnType<typeof entry>[] = () => [];
let tasksOf: (companyId: string) => { items: unknown[]; total: number } | Promise<never>;
let requests: URL[] = [];
/** Rutas que responden 500. */
let failing: string[] = [];

beforeEach(() => {
  requests = [];
  failing = [];
  entries = () => [];
  tasksOf = (companyId) => {
    const statuses = requests.at(-1)!.searchParams.getAll('status');
    const items = TASKS.filter((t) => t.company.id === companyId && statuses.includes(t.status));
    return { items, total: items.length };
  };
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: string) => {
      const url = new URL(input, 'http://localhost');
      requests.push(url);
      const path = url.pathname.replace('/api/v1', '');
      if (failing.includes(path)) {
        const error = { code: 'internal_error', message: 'Algo falló.', details: [] };
        return new Response(JSON.stringify({ error }), { status: 500 });
      }
      let body: unknown = { items: [] };
      if (path === '/companies') body = { items: [norte, lumbre, vacia] };
      if (path === '/tasks') body = await tasksOf(url.searchParams.get('company_id')!);
      if (path === '/time-entries') body = { items: entries(Number(url.searchParams.get('limit'))) };
      return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

const onChange = vi.fn();
beforeEach(() => onChange.mockReset());

type Props = Partial<ComponentProps<typeof ActivityPicker>>;

function Harness({ companyId: c = '', taskId: t = '', ...props }: Props) {
  const [value, setValue] = useState({ companyId: c, taskId: t });
  return (
    <>
      <ActivityPicker
        statuses={[...ALL_BUT_CANCELLED]}
        errors={{}}
        {...props}
        {...value}
        onChange={(companyId: string, taskId: string) => {
          onChange(companyId, taskId);
          setValue({ companyId, taskId });
        }}
      />
      <button type="button">siguiente campo</button>
    </>
  );
}

function mount(props: Props = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const ui = (p: Props) => (
    <QueryClientProvider client={client}>
      <Harness {...p} />
    </QueryClientProvider>
  );
  const view = render(ui(props));
  return { client, rerender: (p: Props) => view.rerender(ui(p)) };
}

const companyBox = () => screen.getByRole('combobox', { name: /^Empresa/ });
const taskBox = () => screen.getByRole('combobox', { name: /^Actividad/ });
const options = () => screen.queryAllByRole('option').map((o) => o.textContent ?? '');
const expectOptions = (titles: string[]) =>
  waitFor(() => {
    expect(options()).toHaveLength(titles.length);
    titles.forEach((title, i) => expect(options()[i]).toContain(title));
  });
const option = (name: string) => screen.findByRole('option', { name: new RegExp(name) });

async function pickCompany(name: string) {
  await userEvent.click(companyBox());
  await userEvent.click(await option(name));
}

describe('ActivityPicker', () => {
  it('sin empresa no pide ni ofrece actividades', async () => {
    mount();
    expect(taskBox()).toHaveTextContent('Elige primero la empresa');
    await userEvent.click(taskBox());
    expect(screen.queryAllByRole('option')).toHaveLength(0);
    expect(requests.filter((u) => u.pathname.endsWith('/tasks'))).toHaveLength(0);
  });

  it('al elegir la empresa abre solo sus actividades, en el orden de la API', async () => {
    mount();
    await pickCompany('Estudio Norte');
    await waitFor(() => expect(taskBox()).toHaveAttribute('aria-expanded', 'true'));
    await expectOptions(['Web de reservas', 'Formulario de pago', 'Auditoría']);
    const query = requests.find((u) => u.pathname.endsWith('/tasks'))!.searchParams;
    expect(query.get('company_id')).toBe('co-norte');
    expect(query.get('limit')).toBe('500');
    expect(query.getAll('status')).toEqual([...ALL_BUT_CANCELLED]);
    await userEvent.click(await option('Formulario de pago'));
    expect(onChange.mock.calls.at(-1)).toEqual(['co-norte', 't-pago']);
    expect(taskBox()).toHaveTextContent('Formulario de pago');
  });

  it('cambiar de empresa quita la actividad elegida', async () => {
    mount({ companyId: 'co-norte', taskId: 't-web' });
    await waitFor(() => expect(taskBox()).toHaveTextContent('Web de reservas'));
    await pickCompany('Café Lumbre');
    expect(onChange.mock.calls).toEqual([['co-lumbre', '']]);
    expect(taskBox()).not.toHaveTextContent('Web de reservas');
    await expectOptions(['Identidad de la sede']);
  });

  it('mientras llegan las de la nueva empresa no muestra las de la anterior', async () => {
    const real = tasksOf;
    tasksOf = (id) => (id === 'co-lumbre' ? new Promise<never>(() => {}) : real(id));
    mount({ companyId: 'co-norte', taskId: 't-web' });
    await waitFor(() => expect(taskBox()).toHaveTextContent('Web de reservas'));
    await pickCompany('Café Lumbre');
    if (taskBox().getAttribute('aria-expanded') !== 'true') await userEvent.click(taskBox());
    expect(await screen.findByText(/cargando/i)).toBeVisible();
    expect(screen.queryAllByRole('option')).toHaveLength(0);
  });

  it('una empresa sin actividades disponibles lo dice', async () => {
    mount();
    await pickCompany('Casa Verde');
    expect(await screen.findByText(/(no tiene|sin) actividades/i)).toBeVisible();
    expect(screen.queryAllByRole('option')).toHaveLength(0);
  });

  it('avisa cuando la lista está recortada al tope de 500', async () => {
    tasksOf = () => ({ items: [TASKS[0]], total: 501 });
    mount();
    await pickCompany('Estudio Norte');
    await expectOptions(['Web de reservas']);
    expect(screen.getByText(/500/)).toBeVisible();
  });

  it('con la actividad opcional se puede dejar solo la empresa o nada, y no se abre sola', async () => {
    mount({ optional: true, statuses: [...OPEN] });
    await pickCompany('Estudio Norte');
    expect(onChange.mock.calls.at(-1)).toEqual(['co-norte', '']);
    expect(taskBox()).toHaveAttribute('aria-expanded', 'false');
    await userEvent.click(taskBox());
    await userEvent.click(await option('Web de reservas'));
    await userEvent.click(taskBox());
    await userEvent.click(await option('Sin actividad'));
    expect(onChange.mock.calls.at(-1)).toEqual(['co-norte', '']);
    await pickCompany('Sin empresa');
    expect(onChange.mock.calls.at(-1)).toEqual(['', '']);
  });

  it('el valor guardado sale elegido aunque ya no se ofrezca', async () => {
    const current = task('t-old', 'Proyecto cancelado', vieja, 'cancelled');
    mount({ companyId: vieja.id, taskId: current.id, current: { company: vieja, task: current } as never });
    expect(companyBox()).toHaveTextContent('Bruma Films (archivada)');
    expect(taskBox()).toHaveTextContent('Proyecto cancelado');
    await userEvent.click(taskBox());
    expect(await option('Proyecto cancelado')).toHaveAttribute('aria-selected', 'true');
  });

  // AC-CTRL-04: patrón combobox de APG con una lista corta (sin búsqueda).
  it('con 3 actividades, las flechas se anuncian en el control y Tab cierra y sigue', async () => {
    mount({ companyId: 'co-norte' });
    await userEvent.click(taskBox());
    await expectOptions(['Web de reservas', 'Formulario de pago', 'Auditoría']);
    expect(taskBox()).toHaveFocus();
    const active = () =>
      document.getElementById(taskBox().getAttribute('aria-activedescendant') ?? '')?.textContent ?? '';
    expect(active()).toContain('Web de reservas');
    await userEvent.keyboard('{ArrowDown}');
    expect(active()).toContain('Formulario de pago');
    await userEvent.tab();
    expect(taskBox()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.getByRole('button', { name: 'siguiente campo' })).toHaveFocus();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('si fallan las actividades lo dice, no se queda cargando y deja reintentar', async () => {
    failing = ['/tasks'];
    mount();
    await pickCompany('Estudio Norte');
    expect(await screen.findByText(/no pudimos cargar las actividades/i)).toBeVisible();
    expect(screen.queryByText(/cargando|buscando/i)).not.toBeInTheDocument();
    failing = [];
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(screen.queryByText(/no pudimos cargar/i)).not.toBeInTheDocument());
    if (taskBox().getAttribute('aria-expanded') !== 'true') await userEvent.click(taskBox());
    await expectOptions(['Web de reservas', 'Formulario de pago', 'Auditoría']);
  });

  it('si fallan las empresas lo dice, no se queda cargando y deja reintentar', async () => {
    failing = ['/companies'];
    mount();
    expect(await screen.findByText(/no pudimos cargar las empresas/i)).toBeVisible();
    expect(screen.queryByText(/cargando/i)).not.toBeInTheDocument();
    failing = [];
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(screen.queryByText(/no pudimos cargar/i)).not.toBeInTheDocument());
    await userEvent.click(companyBox());
    await expectOptions(['Estudio Norte', 'Café Lumbre', 'Casa Verde']);
  });

  // AC-CTRL-04: la lista se abre sola mientras carga y el buscador llega después.
  it('con 9 actividades o más, al llegar los datos el buscador recibe el foco y filtra', async () => {
    const many = Array.from({ length: 9 }, (_, i) => task(`t-${i}`, i === 7 ? 'Catálogo de sillas' : `Entrega ${i}`));
    let arrive!: () => void;
    const gate = new Promise<void>((resolve) => (arrive = resolve));
    tasksOf = () => gate.then(() => ({ items: many, total: 9 })) as never;
    mount();
    await pickCompany('Estudio Norte');
    await waitFor(() => expect(taskBox()).toHaveAttribute('aria-expanded', 'true'));
    const searchName = { name: /^Buscar en / };
    expect(screen.queryByRole('combobox', searchName)).not.toBeInTheDocument();
    await act(async () => arrive());
    const search = await screen.findByRole('combobox', searchName);
    await waitFor(() => expect(search).toHaveFocus());
    expect(document.getElementById(search.getAttribute('aria-activedescendant') ?? '')).toHaveTextContent('Entrega 0');
    await userEvent.keyboard('catalogo');
    await expectOptions(['Catálogo de sillas']);
  });

  it('si ya había empresas, un fallo al recargarlas no muestra el error', async () => {
    const { client } = mount({ companyId: 'co-norte' });
    await waitFor(() => expect(companyBox()).toHaveTextContent('Estudio Norte'));
    failing = ['/companies'];
    await act(async () => {
      await client.refetchQueries({ queryKey: ['companies'] });
      // TanStack avisa a los componentes en la siguiente vuelta.
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    expect(requests.filter((u) => u.pathname.endsWith('/companies'))).toHaveLength(2);
    expect(screen.queryByText(/no pudimos cargar/i)).not.toBeInTheDocument();
    await userEvent.click(companyBox());
    await expectOptions(['Estudio Norte', 'Café Lumbre', 'Casa Verde']);
  });

  it.each([
    ['empresas', '/companies', /^Empresa/],
    ['actividades', '/tasks', /^Actividad/],
  ])('tras «Reintentar» las %s, el foco queda en su control', async (_what, path, name) => {
    failing = [path];
    mount(path === '/tasks' ? { companyId: 'co-norte' } : {});
    const retry = await screen.findByRole('button', { name: 'Reintentar' });
    failing = [];
    await userEvent.click(retry);
    await waitFor(() => expect(screen.queryByText(/no pudimos cargar/i)).not.toBeInTheDocument());
    await waitFor(() => expect(screen.getByRole('combobox', { name })).toHaveFocus());
  });

  // AC-TIME-16: una empresa archivada no admite registrar en otras de sus actividades.
  it('al editar en una empresa archivada solo ofrece la guardada; las demás siguen igual', async () => {
    const saved = task('t-old', 'Catálogo guardado', vieja);
    const other = task('t-other', 'Otra de la archivada', vieja);
    const real = tasksOf;
    tasksOf = (id) => (id === vieja.id ? { items: [saved, other], total: 2 } : real(id));
    mount({ companyId: vieja.id, taskId: saved.id, current: { company: vieja, task: saved } as never });
    await waitFor(() => expect(requests.some((u) => u.searchParams.get('company_id') === vieja.id)).toBe(true));
    await userEvent.click(taskBox());
    await waitFor(() => expect(screen.queryByText(/cargando/i)).not.toBeInTheDocument());
    await expectOptions(['Catálogo guardado']);
    await userEvent.keyboard('{Escape}');
    await pickCompany('Estudio Norte');
    await expectOptions(['Web de reservas', 'Formulario de pago', 'Auditoría']);
  });

  it('cada error va en su campo', () => {
    mount({ errors: { task: 'Elige la actividad.' } });
    expect(taskBox()).toHaveAttribute('aria-invalid', 'true');
    expect(taskBox()).toHaveAccessibleDescription('Elige la actividad.');
    expect(companyBox()).toHaveAttribute('aria-invalid', 'false');
  });
});

describe('ActivityPicker: recientes', () => {
  const recents = () => screen.findByRole('group', { name: 'Recientes' });
  const titles = (group: HTMLElement) =>
    within(group)
      .getAllByRole('button')
      .map((b) => b.textContent);

  it('ofrece las 3 últimas distintas que la pantalla admite y elegir una completa las dos', async () => {
    const [web, pago, audit, sede] = TASKS;
    const running = task('t-run', 'En marcha', lumbre);
    const cancelled = task('t-x', 'Cancelada', norte, 'cancelled');
    const archived = task('t-y', 'De archivada', vieja);
    entries = () => [
      entry(running, null),
      entry(cancelled),
      entry(archived),
      entry(audit),
      entry(sede),
      entry(sede),
      entry(web),
      entry(pago),
    ];
    mount({ statuses: [...OPEN] });
    const group = await recents();
    // La entregada no la ofrece esta pantalla; la que está en marcha no tiene horas registradas.
    expect(titles(group)).toEqual([
      expect.stringContaining('Identidad de la sede'),
      expect.stringContaining('Web de reservas'),
      expect.stringContaining('Formulario de pago'),
    ]);
    const first = within(group).getAllByRole('button')[0];
    expect(first).toHaveTextContent('Café Lumbre');
    await userEvent.click(first);
    expect(onChange.mock.calls).toEqual([['co-lumbre', 't-sede']]);
    expect(companyBox()).toHaveTextContent('Café Lumbre');
    await waitFor(() => expect(taskBox()).toHaveTextContent('Identidad de la sede'));
  });

  it('si en los últimos 100 registros no hay tres distintas, mira hasta 2000', async () => {
    const [web, pago, , sede] = TASKS;
    entries = (limit) => {
      const latest = Array.from({ length: 100 }, () => entry(web));
      return limit > 100 ? [...latest, entry(pago), entry(sede)] : latest;
    };
    mount();
    await waitFor(async () => expect(titles(await recents())).toHaveLength(3));
    const limits = requests.filter((u) => u.pathname.endsWith('/time-entries')).map((u) => u.searchParams.get('limit'));
    expect(limits).toEqual(['100', '2000']);
  });

  it('sin registros no muestra el bloque de recientes', async () => {
    mount();
    await userEvent.click(companyBox());
    await option('Estudio Norte');
    expect(screen.queryByRole('group', { name: 'Recientes' })).not.toBeInTheDocument();
  });
});
