// useLogout: solo sale con éxito o 401; con otro fallo la sesión sigue abierta.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

import { useLogout, useRecentTasks } from './hooks';

const h = vi.hoisted(() => ({ toast: vi.fn() }));

vi.mock('../ui/Toast', () => ({ useToast: () => h.toast }));

const assign = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubGlobal('location', { assign });
});
afterEach(() => vi.unstubAllGlobals());

async function logout(status: number) {
  const body = { error: { code: status === 401 ? 'not_authenticated' : 'internal_error', message: 'Fallo' } };
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(body), { status })),
  );
  const qc = new QueryClient();
  qc.setQueryData(['me'], { id: 'u-1' });
  const { result } = renderHook(() => useLogout(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    ),
  });
  await act(() => result.current.mutateAsync().catch(() => undefined));
  await waitFor(() => expect(result.current.isError).toBe(true));
  return qc;
}

describe('cerrar sesión', () => {
  it('con un 401 ya no había sesión: vacía la caché y sale a /login', async () => {
    const qc = await logout(401);
    expect(assign).toHaveBeenCalledWith('/login');
    expect(qc.getQueryData(['me'])).toBeUndefined();
    expect(h.toast).not.toHaveBeenCalled();
  });

  it('con otro error no navega ni vacía la caché, y avisa', async () => {
    const qc = await logout(500);
    expect(assign).not.toHaveBeenCalled();
    expect(qc.getQueryData(['me'])).toEqual({ id: 'u-1' });
    expect(h.toast).toHaveBeenCalledWith('No pudimos cerrar tu sesión.', 'error', 'Fallo');
  });
});

// AC-TIME-16: las recientes salen de los registros de ahora, no de una búsqueda larga anterior.
describe('actividades recientes', () => {
  const entry = (id: string) => ({
    task: { id, title: id, status: 'in_progress' },
    company: { id: 'co-1', status: 'active' },
    ended_at: '2026-12-01T16:00:00Z',
  });

  it('cuando los últimos 100 ya traen tres, no muestra las que guardó la búsqueda de 2000', async () => {
    let latest = Array.from({ length: 100 }, () => entry('vieja'));
    const older = [entry('antigua-1'), entry('antigua-2')];
    /** La segunda búsqueda larga no llega: lo que quede de la primera ya no vale. */
    let slow = false;
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => {
        const long = new URL(url, 'http://localhost').searchParams.get('limit') === '2000';
        if (long && slow) return new Promise<never>(() => {});
        return new Response(JSON.stringify({ items: long ? [...latest, ...older] : latest }), { status: 200 });
      }),
    );
    const client = new QueryClient();
    const mount = () =>
      renderHook(() => useRecentTasks(['in_progress']).map((r) => r.task.id), {
        wrapper: ({ children }: { children: ReactNode }) => (
          <QueryClientProvider client={client}>{children}</QueryClientProvider>
        ),
      });
    const first = mount();
    await waitFor(() => expect(first.result.current).toEqual(['vieja', 'antigua-1', 'antigua-2']));
    first.unmount();

    // Se registran horas en otras tres actividades y se vuelve a abrir el formulario.
    latest = [entry('nueva-1'), entry('nueva-2'), entry('nueva-3'), ...latest.slice(3)];
    slow = true;
    await client.invalidateQueries({ queryKey: ['entries'] });
    const again = mount();
    await waitFor(() => expect(again.result.current).toEqual(['nueva-1', 'nueva-2', 'nueva-3']));
  });
});
