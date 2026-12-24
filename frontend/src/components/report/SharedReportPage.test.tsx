// AC-REP-10, AC-REP-11 y AC-REP-13 (F1-21): la página pública /reporte#<token>.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import SharedReportPage from './SharedReportPage';

const TOKEN = 'token-ficticio_0000000000000000000000000000';

const share = {
  professional_name: 'Valentina Ríos',
  company_name: 'Estudio Norte',
  period: { from: '2026-11-01', to: '2026-11-30' },
  currency: 'COP',
  timezone: 'America/Bogota',
  time_format: '24h',
  generated_at: '2026-12-01T15:15:00Z',
  expires_at: '2026-12-02T15:15:00Z',
  entries: [
    {
      // 22:00 → 01:30 del día siguiente en Bogotá.
      date: '2026-11-18',
      task_title: 'Landing de temporada',
      task_description: 'Página para las vacaciones de diciembre.',
      started_at: '2026-11-19T03:00:00Z',
      ended_at: '2026-11-19T06:30:00Z',
      duration_seconds: 12600,
      hourly_rate: '90000.00',
      amount: '315000',
    },
    {
      // 19:00 → 20:00 en Bogotá: en UTC es el día siguiente, pero para quien trabajó no.
      date: '2026-11-19',
      task_title: 'Landing de temporada',
      task_description: null,
      started_at: '2026-11-20T00:00:00Z',
      ended_at: '2026-11-20T01:00:00Z',
      duration_seconds: 3600,
      hourly_rate: '90000.00',
      amount: '90000',
    },
  ],
  tasks: [
    {
      title: 'Landing de temporada',
      entries_count: 2,
      duration_seconds: 16200,
      rates: ['90000.00'],
      amount: '405000',
    },
  ],
  totals: { tasks_count: 1, entries_count: 2, duration_seconds: 16200, amount: '405000' },
};

const reply = (status: number, body: unknown) => () =>
  Promise.resolve(new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));
const ok = reply(200, share);
const failure = (status: number, code: string) => reply(status, { error: { code, message: 'x', details: [] } });
const offline = () => Promise.reject(new TypeError('Failed to fetch'));

/** Abre la página con ese fragmento; cada petición consume la siguiente respuesta. */
function open(hash: string, ...replies: (() => Promise<Response>)[]) {
  const fetchMock = vi.fn((_url: string, _init?: RequestInit) => (replies.shift() ?? offline)());
  vi.stubGlobal('fetch', fetchMock);
  window.history.replaceState(null, '', `/reporte${hash}`);
  render(<SharedReportPage />);
  return fetchMock;
}

const heading = (name: string) => screen.findByRole('heading', { level: 1, name });
const pageText = () => document.body.textContent ?? '';

afterEach(() => {
  vi.unstubAllGlobals();
  window.history.replaceState(null, '', '/');
});

describe('SharedReportPage', () => {
  it('pide la copia con el token en el cuerpo, nunca en la URL', async () => {
    const fetchMock = open(`#${TOKEN}`, ok);
    await screen.findAllByText(/Landing de temporada/);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/v1/shared-reports/open');
    expect(init?.method).toBe('POST');
    expect(JSON.parse(String(init?.body))).toEqual({ token: TOKEN });
    expect(JSON.stringify(init?.headers)).not.toContain(TOKEN);
  });

  it('muestra la copia: quién, período, descripciones, fechas de la copia, zona y totales', async () => {
    open(`#${TOKEN}`, ok);
    expect(await heading('Reporte de horas')).toBeInTheDocument();
    await screen.findAllByText(/Página para las vacaciones de diciembre\./);

    for (const text of [
      'Valentina Ríos te comparte las horas que trabajó para Estudio Norte del 01/11/2026 al 30/11/2026.',
      'Para aprobar las horas o pedir un cambio, respóndele directamente a Valentina Ríos. Esta página es solo de lectura.',
      'Copia del',
      '01/12/2026, 10:15',
      'Vence el',
      '02/12/2026, 10:15',
      'Horas en',
      'hora estándar de Colombia',
      'Valor de las horas',
      'Por actividad',
      'Detalle de registros',
      'Horbit es una herramienta para registrar horas de trabajo.',
    ]) {
      expect(pageText()).toContain(text);
    }
    expect(pageText()).toMatch(/\$\s405\.000/);
    expect(pageText()).toMatch(/\$\s315\.000/);
  });

  it('marca «+1 d» solo si el registro termina otro día en la zona de quien trabajó', async () => {
    open(`#${TOKEN}`, ok);
    await screen.findAllByText(/Landing de temporada/);

    expect(pageText()).toMatch(/01:30\s*\(\+1 d\)/);
    expect(pageText()).not.toMatch(/20:00\s*\(\+1 d\)/);
  });

  it('usa la zona de quien trabajó, no la del equipo de quien abre', async () => {
    open(`#${TOKEN}`, reply(200, { ...share, timezone: 'Asia/Tokyo' }));
    await screen.findAllByText(/Landing de temporada/);

    expect(pageText()).toContain('12:00');
    expect(pageText()).toContain('15:30');
    expect(pageText()).not.toContain('22:00');
  });

  it('anuncia la carga mientras el servidor no responde', async () => {
    open(`#${TOKEN}`, () => new Promise<Response>(() => {}));
    expect(await screen.findByRole('status')).toHaveTextContent('Abriendo el reporte…');
    expect(pageText()).toContain('Puede tardar cerca de un minuto. No cierres esta página.');
    expect(await heading('Reporte de horas')).toBeInTheDocument();
  });

  it('sin token dice que no está disponible y no hace ninguna petición', async () => {
    const fetchMock = open('', ok);
    expect(await heading('Este enlace no está disponible')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    [404, 'share_unavailable'],
    [422, 'validation_error'],
  ])('con %i %s dice que no está disponible, sin reintento', async (status, code) => {
    open(`#${TOKEN}`, failure(status, code));
    expect(await heading('Este enlace no está disponible')).toBeInTheDocument();
    expect(pageText()).toContain(
      'Puede que haya vencido, que ya no esté activo o que esté incompleto. Pídele uno nuevo a la persona que te lo envió.',
    );
    // Sin anuncio, quien usa lector de pantalla no se entera de que la carga terminó.
    expect(screen.getByRole('alert')).toHaveTextContent('Este enlace no está disponible');
    expect(screen.queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Conoce Horbit' })).toHaveAttribute('href', '/');
  });

  it.each([
    ['sin conexión', offline],
    ['con un 500', failure(500, 'internal_error')],
  ])('%s ofrece «Reintentar» y al pulsarlo abre el reporte', async (_case, first) => {
    const fetchMock = open(`#${TOKEN}`, first, ok);
    expect(await heading('No pudimos cargar el reporte')).toBeInTheDocument();
    expect(pageText()).toContain('Revisa tu conexión a internet e inténtalo de nuevo. El enlace puede seguir vigente.');
    expect(screen.getByRole('alert')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await heading('Reporte de horas')).toBeInTheDocument();
    await screen.findAllByText(/Landing de temporada/);
    // El botón desaparece: el foco pasa al título, no se pierde en <body>.
    expect(screen.getByRole('heading', { level: 1 })).toHaveFocus();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
