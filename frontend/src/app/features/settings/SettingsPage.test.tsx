// AC-SET-14 y AC-SET-13: Configuración → Recordatorios.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';

import { ToastProvider } from '../../ui/Toast';
import SettingsPage from './SettingsPage';

const h = vi.hoisted(() => ({ user: undefined as any }));

vi.mock('../../session', () => ({ useUser: () => h.user }));

const reminders = {
  timer_reminder_enabled: true,
  timer_reminder_minutes: 120,
  timer_chime_enabled: true,
  blocks_reminder_enabled: false,
  blocks_reminder_time: '18:00',
};

function makeUser(preferences: object = reminders, verified = true) {
  return {
    id: 'u-1',
    email: 'ana@example.com',
    full_name: 'Ana Prueba',
    role: 'user',
    document_id: null,
    default_hourly_rate: '0.00',
    currency: 'COP',
    timezone: 'America/Bogota',
    preferences: { time_format: '24h', week_starts_on: 'monday', calendar_view: 'week', ...preferences },
    created_at: '2026-01-01T00:00:00Z',
    email_verified_at: verified ? '2026-01-02T00:00:00Z' : null,
  };
}

let patches: any[] = [];

beforeEach(() => {
  patches = [];
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      observe() {}
      disconnect() {}
    },
  );
  Element.prototype.scrollIntoView = () => {};
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init?: RequestInit) => {
      if (init?.method === 'PATCH') patches.push(JSON.parse(String(init.body)));
      return new Response(JSON.stringify(h.user), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

function renderPage(user = makeUser()) {
  h.user = user;
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <ToastProvider>
          <SettingsPage />
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const section = () => within(screen.getByRole('region', { name: 'Recordatorios' }));
const save = () => userEvent.click(section().getByRole('button', { name: 'Guardar cambios' }));

async function setThreshold(hours: string, minutes: string) {
  for (const [label, value] of [
    ['Horas en marcha', hours],
    ['Minutos', minutes],
  ] as const) {
    const input = section().getByLabelText(label);
    await userEvent.clear(input);
    await userEvent.type(input, value);
  }
}

describe('Configuración → Recordatorios', () => {
  it('0 h 90 min se guarda como 90 minutos', async () => {
    renderPage();
    expect(section().getByLabelText('Horas en marcha')).toHaveValue(2);
    await setThreshold('0', '90');
    await save();
    await waitFor(() => expect(patches).toHaveLength(1));
    expect(patches[0].preferences.timer_reminder_minutes).toBe(90);
    expect(await screen.findByText('Recordatorios guardados.')).toBeInTheDocument();
  });

  it.each([
    ['0', '30', 30],
    ['23', '0', 1380],
  ])('acepta el límite %s h %s min', async (hours, minutes, total) => {
    renderPage();
    await setThreshold(hours, minutes);
    await save();
    await waitFor(() => expect(patches).toHaveLength(1));
    expect(patches[0].preferences.timer_reminder_minutes).toBe(total);
  });

  it.each([
    ['0', '29'],
    ['23', '1'],
  ])('%s h %s min queda fuera de rango: error y no se guarda', async (hours, minutes) => {
    renderPage();
    await setThreshold(hours, minutes);
    await save();
    await waitFor(() => expect(section().getByLabelText('Minutos')).toHaveAttribute('aria-invalid', 'true'));
    expect(section().getByLabelText('Horas en marcha')).toHaveAttribute('aria-invalid', 'true');
    expect(patches).toEqual([]);
  });

  it('con el correo sin verificar lo advierte y ofrece reenviarlo', () => {
    renderPage(makeUser(reminders, false));
    expect(section().getByRole('button', { name: 'Reenviar correo' })).toBeInTheDocument();
  });

  it('con el correo verificado no lo advierte', () => {
    renderPage();
    expect(section().queryByRole('button', { name: 'Reenviar correo' })).not.toBeInTheDocument();
  });

  it('con un backend que aún no envía los campos no hay sección ni entrada en el índice', () => {
    // La primera afirmación evita que la prueba pase sin la sección implementada.
    renderPage();
    expect(screen.getByRole('link', { name: 'Recordatorios' })).toBeInTheDocument();
    cleanup();
    renderPage(makeUser({}));
    expect(screen.queryByRole('region', { name: 'Recordatorios' })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Recordatorios' })).not.toBeInTheDocument();
  });
});

// AC-CTRL-01: las regiones de la zona horaria, en español.
describe('Configuración → Zona horaria', () => {
  it.each([
    ['America/Bogota', 'América'],
    ['Antarctica/Casey', 'Antártida'],
    ['Arctic/Longyearbyen', 'Ártico'],
    ['Indian/Maldives', 'Índico'],
  ])('%s muestra la región «%s»', async (zone, region) => {
    renderPage({ ...makeUser(), timezone: zone });
    const control = screen.getByRole('combobox', { name: 'Zona horaria' });
    await userEvent.click(control);
    expect(screen.getByRole('option', { selected: true })).toHaveTextContent(region);
  });
});
