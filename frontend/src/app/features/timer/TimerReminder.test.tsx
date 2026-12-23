// AC-TIME-15 y AC-TIME-14: el aviso de cronómetro encendido.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';

import { ToastProvider } from '../../ui/Toast';
import { TimerProvider } from './TimerProvider';
import * as reminderModule from './TimerReminder';

const TimerReminder = (reminderModule as any).TimerReminder ?? (reminderModule as any).default;

const h = vi.hoisted(() => ({ ringOnce: vi.fn(() => () => {}), chime: true }));

vi.mock('./chime', () => ({ ringOnce: h.ringOnce }));
vi.mock('../../session', () => {
  const user = () => ({
    id: 'u-1',
    timezone: 'America/Bogota',
    currency: 'COP',
    preferences: {
      time_format: '24h',
      week_starts_on: 'monday',
      calendar_view: 'week',
      timer_reminder_enabled: true,
      timer_reminder_minutes: 120,
      timer_chime_enabled: h.chime,
    },
  });
  return {
    useUser: user,
    usePrefs: () => ({
      tz: 'America/Bogota',
      timeFormat: '24h',
      weekStart: 'monday',
      calendarView: 'week',
      currency: 'COP',
    }),
  };
});

// El servidor vive en 2030: solo corrigiendo el desfase el aviso está vencido (o no).
const NOW = Date.parse('2030-01-01T10:00:00Z');
const iso = (offsetSeconds: number) => new Date(NOW + offsetSeconds * 1000).toISOString();

const entry = {
  id: 'e-1',
  task: { id: 't-1', title: 'Rediseño de la tienda', status: 'in_progress' },
  company: { id: 'co-1', name: 'Café Andino' },
  started_at: iso(-7200),
  ended_at: null,
  duration_seconds: null,
  amount: null,
  hourly_rate: '90000.00',
  billable: true,
  notes: null,
  source: 'timer',
  created_at: iso(-7200),
  updated_at: iso(-7200),
};

type Reply = { status?: number; body?: unknown };

function mockApi(routes: Record<string, () => Reply>) {
  const calls: string[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      const route = `${init?.method ?? 'GET'} ${new URL(url, 'http://localhost').pathname.replace(/^\/api\/v1/, '')}`;
      calls.push(route);
      const reply = routes[route]?.() ?? { status: 404, body: { error: { code: 'not_found', message: 'x' } } };
      const status = reply.status ?? 200;
      return new Response(status === 204 ? null : JSON.stringify(reply.body), {
        status,
        headers: { 'Content-Type': 'application/json' },
      });
    }),
  );
  return calls;
}

const timer =
  (reminderAt: string | null, current: unknown = entry) =>
  () => ({
    body: { entry: current, server_time: iso(0), reminder_at: reminderAt },
  });
const fail = (status: number, code: string) => () => ({
  status,
  body: { error: { code, message: 'Mensaje del servidor', details: [] } },
});

function renderNotice() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ToastProvider>
          <TimerProvider>
            <main id="main" tabIndex={-1} />
            <TimerReminder />
          </TimerProvider>
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return client;
}

const notice = () => screen.queryByRole('region', { name: 'Aviso del cronómetro' });
const findNotice = () => screen.findByRole('region', { name: 'Aviso del cronómetro' });

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  h.ringOnce.mockClear();
  h.chime = true;
});

describe('aviso de cronómetro', () => {
  it('ya vencido al cargar: aparece con sus dos botones y sin campana', async () => {
    mockApi({ 'GET /timer': timer(iso(-60)) });
    renderNotice();
    const region = await findNotice();
    expect(within(region).getByRole('button', { name: 'Detener' })).toBeInTheDocument();
    expect(within(region).getByRole('button', { name: 'Sigo trabajando' })).toBeInTheDocument();
    expect(region).toHaveTextContent('2 h');
    expect(h.ringOnce).not.toHaveBeenCalled();
  });

  it.each([
    ['suena', true, 1],
    ['con la campana silenciada no suena', false, 0],
  ])('al cumplirse con la web abierta aparece y %s', async (_name, chime, rings) => {
    h.chime = chime;
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const calls = mockApi({ 'GET /timer': timer(iso(30)) });
    renderNotice();
    await waitFor(() => expect(calls).toContain('GET /timer'));
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(notice()).not.toBeInTheDocument();
    await act(() => vi.advanceTimersByTimeAsync(25_000));
    await findNotice();
    expect(h.ringOnce).toHaveBeenCalledTimes(rings);
  });

  it('si al vencer no se puede consultar el servidor, aparece igual', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    let n = 0;
    const calls = mockApi({ 'GET /timer': () => (n++ === 0 ? timer(iso(30))() : fail(500, 'internal_error')()) });
    renderNotice();
    await waitFor(() => expect(calls).toContain('GET /timer'));
    await act(() => vi.advanceTimersByTimeAsync(35_000));
    expect(await findNotice()).toBeInTheDocument();
  });

  it('si cambia la actividad con el aviso visible, muestra la nueva', async () => {
    let current = entry;
    mockApi({ 'GET /timer': () => timer(iso(-60), current)() });
    const client = renderNotice();
    const region = await findNotice();
    expect(region).toHaveTextContent('Rediseño de la tienda');
    current = { ...entry, task: { ...entry.task, id: 't-2', title: 'Sesión de fotos' } };
    await act(() => client.invalidateQueries());
    await waitFor(() => expect(region).toHaveTextContent('Sesión de fotos'));
    expect(region).not.toHaveTextContent('Rediseño de la tienda');
  });

  it('«Sigo trabajando» responde al servidor, quita el aviso y lleva el foco a #main', async () => {
    let answered = false;
    const calls = mockApi({
      'GET /timer': () => timer(answered ? iso(7200) : iso(-60))(),
      'POST /timer/continue': () => {
        answered = true;
        return timer(iso(7200))();
      },
    });
    renderNotice();
    const region = await findNotice();
    within(region).getByRole('button', { name: 'Sigo trabajando' }).focus();
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(notice()).not.toBeInTheDocument());
    expect(calls).toContain('POST /timer/continue');
    expect(calls).not.toContain('POST /timer/stop');
    expect(document.getElementById('main')).toHaveFocus();
    expect(screen.getByText(/avisaremos de nuevo en 2 h/)).toBeInTheDocument();
  });

  it('«Detener» guarda el registro y quita el aviso', async () => {
    let stopped = false;
    const calls = mockApi({
      'GET /timer': () => (stopped ? timer(null, null)() : timer(iso(-60))()),
      'POST /timer/stop': () => {
        stopped = true;
        return { body: { ...entry, ended_at: iso(0) } };
      },
    });
    renderNotice();
    await userEvent.click(within(await findNotice()).getByRole('button', { name: 'Detener' }));
    await waitFor(() => expect(notice()).not.toBeInTheDocument());
    expect(calls).toContain('POST /timer/stop');
  });

  it.each([
    ['Detener', 'POST /timer/stop', /No pudimos detener el cronómetro/],
    ['Sigo trabajando', 'POST /timer/continue', /No pudimos guardar tu respuesta/],
  ])('si falla «%s», el error sale dentro del aviso y no como toast', async (button, route, message) => {
    mockApi({ 'GET /timer': timer(iso(-60)), [route]: fail(500, 'internal_error') });
    renderNotice();
    const region = await findNotice();
    await userEvent.click(within(region).getByRole('button', { name: button }));
    await waitFor(() => expect(region).toHaveTextContent(message));
    expect(screen.queryByText('Mensaje del servidor')).not.toBeInTheDocument();
    expect(notice()).toBeInTheDocument();
  });

  it('si el cronómetro ya se detuvo en otro dispositivo (404), el aviso se quita', async () => {
    let gone = false;
    mockApi({
      'GET /timer': () => (gone ? timer(null, null)() : timer(iso(-60))()),
      'POST /timer/continue': () => {
        gone = true;
        return fail(404, 'no_running_timer')();
      },
    });
    renderNotice();
    await userEvent.click(within(await findNotice()).getByRole('button', { name: 'Sigo trabajando' }));
    await waitFor(() => expect(notice()).not.toBeInTheDocument());
  });
});
