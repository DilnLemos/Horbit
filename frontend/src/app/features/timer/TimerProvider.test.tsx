import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';

import type { TimeEntry } from '../../api/types';
import { TimerProvider, useTimerControls } from './TimerProvider';

const h = vi.hoisted(() => ({ toast: vi.fn() }));

vi.mock('../../ui/Toast', () => ({ useToast: () => h.toast }));
vi.mock('../../session', () => ({
  usePrefs: () => ({
    tz: 'America/Bogota',
    timeFormat: '24h',
    weekStart: 'monday',
    calendarView: 'week',
    currency: 'COP',
  }),
}));

// jsdom no implementa el diálogo modal nativo.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.open = false;
  };
});

const entry: TimeEntry = {
  id: 'e-1',
  task: {
    id: 't-1',
    title: 'Rediseño de la tienda',
    status: 'in_progress',
    hourly_rate: null,
    effective_hourly_rate: '90000.00',
  } as unknown as TimeEntry['task'],
  company: { id: 'co-1', name: 'Café Andino' } as unknown as TimeEntry['company'],
  started_at: '2026-03-05T14:00:00Z',
  ended_at: null,
  duration_seconds: null,
  amount: null,
  hourly_rate: '90000.00' as unknown as TimeEntry['hourly_rate'],
  billable: true,
  notes: null,
  source: 'timer',
  created_at: '2026-03-05T14:00:00Z',
  updated_at: '2026-03-05T14:00:00Z',
};

type Reply = { status?: number; body?: unknown };
interface Call {
  method: string;
  path: string;
  body: unknown;
}

/** Sustituye fetch: `routes` mapea «MÉTODO /ruta» a una respuesta (o a una función que la calcula). */
function mockApi(routes: Record<string, Reply | ((url: URL) => Reply)>) {
  const calls: Call[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const target = new URL(url, 'http://localhost');
      const path = target.pathname.replace(/^\/api\/v1/, '');
      const method = init?.method ?? 'GET';
      calls.push({ method, path, body: init?.body ? JSON.parse(String(init.body)) : undefined });
      const route = routes[`${method} ${path}`];
      const reply = typeof route === 'function' ? route(target) : route;
      if (!reply) return new Response(JSON.stringify({ error: { code: 'not_found', message: 'x' } }), { status: 404 });
      const status = reply.status ?? 200;
      return new Response(status === 204 ? null : JSON.stringify(reply.body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });
    }),
  );
  return calls;
}

const idle = { body: { entry: null, server_time: '2026-03-05T14:00:00Z' } };
const running = { body: { entry, server_time: '2026-03-05T14:30:00Z' } };
const apiError = (status: number, code: string, message: string): Reply => ({
  status,
  body: { error: { code, message, details: [] } },
});

function Probe() {
  const t = useTimerControls();
  return (
    <div>
      <p data-testid="state">{t.loading ? 'loading' : t.running ? `running:${t.running.task.title}` : 'idle'}</p>
      <p data-testid="skew">{t.skewMs}</p>
      <button onClick={() => t.openStart({ taskId: 't-1' })}>iniciar</button>
      <button onClick={() => t.openStart()}>elegir</button>
      <button onClick={t.stop} disabled={t.stopping}>
        detener
      </button>
      <button onClick={t.requestDiscard}>descartar</button>
    </div>
  );
}

function renderProvider() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <TimerProvider>
          <Probe />
        </TimerProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return client;
}

const state = () => screen.getByTestId('state');

afterEach(() => {
  vi.unstubAllGlobals();
  h.toast.mockReset();
});

describe('TimerProvider', () => {
  it('useTimerControls expone «cargando», sin cronómetro y el cronómetro en marcha', async () => {
    mockApi({ 'GET /timer': running });
    renderProvider();
    expect(state()).toHaveTextContent('loading');
    await waitFor(() => expect(state()).toHaveTextContent('running:Rediseño de la tienda'));
    // El desfase es el del reloj del servidor frente al local (no exacto: depende de Date.now()).
    expect(Number(screen.getByTestId('skew').textContent)).not.toBeNaN();
  });

  it('expone «sin cronómetro» cuando el servidor no tiene ninguno', async () => {
    mockApi({ 'GET /timer': idle });
    renderProvider();
    await waitFor(() => expect(state()).toHaveTextContent('idle'));
  });

  it('useTimerControls falla fuera del proveedor', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<Probe />)).toThrow('useTimerControls fuera de TimerProvider');
    spy.mockRestore();
  });

  it('start: con una actividad inicia en un clic, avisa y pasa a «en marcha»', async () => {
    let live = false; // el servidor recuerda el cronómetro: el refetch posterior debe verlo
    const calls = mockApi({
      'GET /timer': () => (live ? running : idle),
      'POST /timer/start': () => {
        live = true;
        return { status: 201, body: entry };
      },
    });
    renderProvider();
    await waitFor(() => expect(state()).toHaveTextContent('idle'));
    await userEvent.click(screen.getByRole('button', { name: 'iniciar' }));
    await waitFor(() => expect(state()).toHaveTextContent('running:Rediseño de la tienda'));
    expect(calls.find((c) => c.path === '/timer/start')?.body).toEqual({ task_id: 't-1' });
    expect(h.toast).toHaveBeenCalledWith('Cronómetro en marcha.');
  });

  it('start: un error del servidor se muestra como aviso de error', async () => {
    mockApi({
      'GET /timer': idle,
      'POST /timer/start': apiError(409, 'timer_already_running', 'Ya hay un cronómetro en marcha.'),
    });
    renderProvider();
    await waitFor(() => expect(state()).toHaveTextContent('idle'));
    await userEvent.click(screen.getByRole('button', { name: 'iniciar' }));
    await waitFor(() => expect(h.toast).toHaveBeenCalledWith('Ya hay un cronómetro en marcha.', 'error'));
    expect(state()).toHaveTextContent('idle');
  });

  // AC-TIME-16: lo que se envía es lo que se ve.
  it('start: cambiar la empresa en «Nueva actividad» quita la actividad ya elegida de otra', async () => {
    const company = (id: string, name: string) => ({
      id,
      name,
      status: 'active',
      color: '#7C9CFF',
      currency: 'COP',
      default_hourly_rate: '90000.00',
      stats: { open_tasks_count: 1 },
    });
    const companies = [company('co-a', 'Estudio Norte'), company('co-b', 'Café Lumbre')];
    const task = (id: string, title: string, owner: (typeof companies)[number]) => ({
      id,
      title,
      status: 'in_progress',
      priority: 'medium',
      due_date: null,
      company: owner,
    });
    const tasks = [task('a1', 'Web de reservas', companies[0]!), task('b1', 'Identidad de la sede', companies[1]!)];
    const calls = mockApi({
      'GET /timer': idle,
      'GET /companies': { body: { items: companies } },
      'GET /tasks': (url) => {
        const items = tasks.filter((t) => t.company.id === url.searchParams.get('company_id'));
        return { body: { items, total: items.length } };
      },
      'GET /time-entries': { body: { items: [] } },
      'POST /timer/start': { status: 201, body: entry },
    });
    renderProvider();
    await waitFor(() => expect(state()).toHaveTextContent('idle'));
    await userEvent.click(screen.getByRole('button', { name: 'elegir' }));

    const pick = async (box: RegExp, option: RegExp) => {
      const control = await screen.findByRole('combobox', { name: box });
      if (control.getAttribute('aria-expanded') !== 'true') await userEvent.click(control);
      await userEvent.click(await screen.findByRole('option', { name: option }));
    };
    await pick(/^Empresa/, /Estudio Norte/);
    await pick(/^Actividad/, /Web de reservas/);
    await userEvent.click(screen.getByRole('button', { name: 'Nueva actividad' }));
    await pick(/^Empresa/, /Café Lumbre/);
    await userEvent.click(screen.getByRole('button', { name: 'Actividad existente' }));

    const activity = screen.getByRole('combobox', { name: /^Actividad/ });
    expect(screen.getByRole('combobox', { name: /^Empresa/ })).toHaveTextContent('Café Lumbre');
    await userEvent.click(screen.getByRole('button', { name: 'Iniciar' }));
    const sent = () => calls.filter((c) => c.path === '/timer/start').map((c) => c.body);
    await waitFor(() =>
      expect({ sent: sent(), invalid: activity.getAttribute('aria-invalid') }).toEqual({ sent: [], invalid: 'true' }),
    );
    expect(activity).toHaveAccessibleDescription(/elige la actividad/i);
    expect(activity).not.toHaveTextContent('Web de reservas');
  });

  it('start: si las empresas no cargan lo dice y deja reintentar, sin pedir que se cree una', async () => {
    let down = true;
    const company = { id: 'co-a', name: 'Estudio Norte', status: 'active', stats: { open_tasks_count: 1 } };
    mockApi({
      'GET /timer': idle,
      'GET /companies': () => (down ? apiError(500, 'internal_error', 'Algo falló.') : { body: { items: [company] } }),
      'GET /time-entries': { body: { items: [] } },
    });
    renderProvider();
    await waitFor(() => expect(state()).toHaveTextContent('idle'));
    await userEvent.click(screen.getByRole('button', { name: 'elegir' }));
    expect(await screen.findByText('No pudimos cargar las empresas.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Crear empresa' })).not.toBeInTheDocument();
    down = false;
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByRole('combobox', { name: /^Empresa/ })).toBeInTheDocument();
    expect(screen.queryByText('No pudimos cargar las empresas.')).not.toBeInTheDocument();
  });

  // AC-TIME-16: lo elegido no desaparece porque la lista se recargue sin ello.
  it('start: la actividad elegida que deja de ofrecerse sigue a la vista y es la que se envía', async () => {
    const company = {
      id: 'co-a',
      name: 'Estudio Norte',
      status: 'active',
      color: '#7C9CFF',
      stats: { open_tasks_count: 2 },
    };
    const task = (id: string, title: string) => ({ id, title, status: 'in_progress', due_date: null, company });
    let items = [task('a1', 'Web de reservas'), task('a2', 'Formulario de pago')];
    const calls = mockApi({
      'GET /timer': idle,
      'GET /companies': { body: { items: [company] } },
      'GET /tasks': () => ({ body: { items, total: items.length } }),
      'GET /time-entries': { body: { items: [] } },
      'POST /timer/start': { status: 201, body: entry },
    });
    const client = renderProvider();
    await waitFor(() => expect(state()).toHaveTextContent('idle'));
    await userEvent.click(screen.getByRole('button', { name: 'elegir' }));
    await userEvent.click(await screen.findByRole('combobox', { name: /^Empresa/ }));
    await userEvent.click(await screen.findByRole('option', { name: /Estudio Norte/ }));
    await userEvent.click(await screen.findByRole('option', { name: /Web de reservas/ }));
    const activity = screen.getByRole('combobox', { name: /^Actividad/ });
    expect(activity).toHaveTextContent('Web de reservas');

    items = items.slice(1);
    await act(async () => {
      await client.refetchQueries({ queryKey: ['tasks'] });
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    expect(calls.filter((c) => c.path === '/tasks')).toHaveLength(2);
    expect(activity).toHaveTextContent('Web de reservas');
    await userEvent.click(screen.getByRole('button', { name: 'Iniciar' }));
    await waitFor(() =>
      expect(calls.filter((c) => c.path === '/timer/start').map((c) => c.body)).toEqual([{ task_id: 'a1' }]),
    );
  });

  it('stop: guarda el registro, avisa y deja el cronómetro en «sin cronómetro»', async () => {
    let live = true;
    const calls = mockApi({
      'GET /timer': () => (live ? running : idle),
      'POST /timer/stop': () => {
        live = false;
        return { body: { ...entry, ended_at: 'x' } };
      },
    });
    renderProvider();
    await waitFor(() => expect(state()).toHaveTextContent('running'));
    await userEvent.click(screen.getByRole('button', { name: 'detener' }));
    await waitFor(() => expect(state()).toHaveTextContent('idle'));
    expect(calls.find((c) => c.path === '/timer/stop')?.body).toEqual({});
    expect(h.toast).toHaveBeenCalledWith('Registro guardado.');
  });

  it('stop: otro error genérico se avisa y no abre el diálogo de corrección', async () => {
    mockApi({
      'GET /timer': running,
      'POST /timer/stop': apiError(500, 'internal_error', 'Algo falló.'),
    });
    renderProvider();
    await waitFor(() => expect(state()).toHaveTextContent('running'));
    await userEvent.click(screen.getByRole('button', { name: 'detener' }));
    await waitFor(() => expect(h.toast).toHaveBeenCalledWith('Algo falló.', 'error'));
    expect(screen.queryByText('¿A qué hora terminaste?')).not.toBeInTheDocument();
    expect(state()).toHaveTextContent('running');
  });

  it('stop: entry_too_long abre el diálogo para corregir la hora de fin y envía ended_at', async () => {
    const calls = mockApi({
      'GET /timer': running,
      'POST /timer/stop': (() => {
        let n = 0;
        return () => (n++ === 0 ? apiError(422, 'entry_too_long', 'Más de 24 h.') : { body: entry });
      })(),
    });
    renderProvider();
    await waitFor(() => expect(state()).toHaveTextContent('running'));
    await userEvent.click(screen.getByRole('button', { name: 'detener' }));
    expect(await screen.findByText('¿A qué hora terminaste?')).toBeInTheDocument();
    expect(h.toast).not.toHaveBeenCalledWith('Más de 24 h.', 'error');
    // Propuesta: 8 h después del inicio, en la zona del usuario (14:00Z = 09:00 Bogotá → 17:00).
    expect(screen.getByRole('combobox', { name: 'Fecha de fin' })).toHaveTextContent(/5\s+mar\.?\s+2026/i);
    expect(screen.getByLabelText('Hora de fin')).toHaveValue('17:00');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar registro' }));
    await waitFor(() => expect(h.toast).toHaveBeenCalledWith('Registro guardado con la hora corregida.'));
    const stops = calls.filter((c) => c.path === '/timer/stop');
    expect(stops).toHaveLength(2);
    expect(stops[1]!.body).toEqual({ ended_at: '2026-03-05T22:00:00.000Z' });
    await waitFor(() => expect(screen.queryByText('¿A qué hora terminaste?')).not.toBeInTheDocument());
  });

  // AC-CTRL-03
  it('stop: con una hora imposible, el campo se marca y no se envía la corrección', async () => {
    const calls = mockApi({
      'GET /timer': running,
      'POST /timer/stop': apiError(422, 'entry_too_long', 'Más de 24 h.'),
    });
    renderProvider();
    await waitFor(() => expect(state()).toHaveTextContent('running'));
    await userEvent.click(screen.getByRole('button', { name: 'detener' }));
    const end = await screen.findByRole('textbox', { name: 'Hora de fin' });
    await userEvent.clear(end);
    await userEvent.type(end, '25:99');
    await userEvent.click(screen.getByRole('button', { name: 'Guardar registro' }));
    await waitFor(() => expect(end).toHaveAttribute('aria-invalid', 'true'));
    expect(calls.filter((c) => c.path === '/timer/stop')).toHaveLength(1);
  });

  it('stop: no_running_timer vuelve a pedir el estado al servidor, sin aviso de error', async () => {
    let timerReplies = 0;
    const calls = mockApi({
      'GET /timer': () => (timerReplies++ === 0 ? running : idle),
      'POST /timer/stop': apiError(409, 'no_running_timer', 'No hay cronómetro.'),
    });
    renderProvider();
    await waitFor(() => expect(state()).toHaveTextContent('running'));
    await userEvent.click(screen.getByRole('button', { name: 'detener' }));
    await waitFor(() => expect(state()).toHaveTextContent('idle'));
    expect(calls.filter((c) => c.method === 'GET' && c.path === '/timer')).toHaveLength(2);
    expect(h.toast).not.toHaveBeenCalled();
  });

  it('discard: pide confirmación, descarta, avisa y deja de estar en marcha', async () => {
    let live = true;
    const calls = mockApi({
      'GET /timer': () => (live ? running : idle),
      'POST /timer/discard': () => {
        live = false;
        return { status: 204 };
      },
    });
    renderProvider();
    await waitFor(() => expect(state()).toHaveTextContent('running'));
    await userEvent.click(screen.getByRole('button', { name: 'descartar' }));
    expect(await screen.findByText('¿Descartar el cronómetro?')).toBeInTheDocument();
    expect(calls.some((c) => c.path === '/timer/discard')).toBe(false);
    await userEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    await waitFor(() => expect(state()).toHaveTextContent('idle'));
    expect(h.toast).toHaveBeenCalledWith('Cronómetro descartado.');
  });

  it('discard: cancelar no descarta nada', async () => {
    const calls = mockApi({ 'GET /timer': running });
    renderProvider();
    await waitFor(() => expect(state()).toHaveTextContent('running'));
    await userEvent.click(screen.getByRole('button', { name: 'descartar' }));
    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar' }));
    expect(calls.some((c) => c.path === '/timer/discard')).toBe(false);
    expect(state()).toHaveTextContent('running');
  });
});
