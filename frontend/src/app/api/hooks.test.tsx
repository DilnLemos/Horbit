// useLogout: solo sale con éxito o 401; con otro fallo la sesión sigue abierta.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';

import { useLogout } from './hooks';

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
