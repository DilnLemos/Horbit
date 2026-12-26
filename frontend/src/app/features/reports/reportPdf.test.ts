// AC-PDF-08 (F1-21): si el servidor no entrega un reporte de horas, la descarga del PDF de horas se rechaza.
import type { Report } from '../../api/types';
import { expectedFilename, fetchReportPdf } from './reportPdf';

const report = {
  company: { id: 'co-1', name: 'Agencia Nébula' },
  period: { from: '2026-03-01', to: '2026-03-31' },
} as Report;

const BILLING = 'horbit-cuenta-de-cobro-agencia-nebula-2026-03-01_2026-03-31.pdf';
const HOURS = 'horbit-reporte-de-horas-agencia-nebula-2026-03-01_2026-03-31.pdf';

/** El servidor responde un PDF con ese nombre (o sin cabecera); devuelve el espía de `fetch`. */
function serve(filename: string | null) {
  const headers: Record<string, string> = { 'Content-Type': 'application/pdf' };
  if (filename) headers['Content-Disposition'] = `attachment; filename="${filename}"`;
  const fetchMock = vi.fn(async (_url: string) => new Response('%PDF-1.4', { headers }));
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

const sent = (fetchMock: ReturnType<typeof serve>) => new URL(fetchMock.mock.calls[0]![0], 'http://horbit.test');

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('reportPdf', () => {
  // Un backend anterior ignora `kind` y devuelve la cuenta de cobro.
  it.each([BILLING, null])('rechaza el PDF de horas si llega %s y no lo entrega', async (served) => {
    serve(served);
    await expect(fetchReportPdf(report, { kind: 'hours', signatures: false })).rejects.toMatchObject({
      status: 0,
      code: 'stale_server',
      message: 'Horbit se está actualizando. Inténtalo de nuevo en unos minutos.',
    });
  });

  it('pide el PDF de horas con firmas y sin número de reporte', async () => {
    const fetchMock = serve(HOURS);
    await expect(fetchReportPdf(report, { kind: 'hours', signatures: true })).resolves.toMatchObject({
      filename: HOURS,
    });
    const url = sent(fetchMock);
    expect(url.pathname).toBe('/api/v1/reports/pdf');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      company_id: 'co-1',
      from: '2026-03-01',
      to: '2026-03-31',
      kind: 'hours',
      signatures: 'true',
    });
  });

  it('pide la cuenta de cobro con su número y sin firmas', async () => {
    const fetchMock = serve(BILLING);
    await expect(fetchReportPdf(report, { kind: 'billing', signatures: false, number: 4 })).resolves.toMatchObject({
      filename: BILLING,
    });
    const params = sent(fetchMock).searchParams;
    expect(params.get('number')).toBe('4');
    expect(params.get('signatures') ?? 'false').toBe('false');
  });

  it('anticipa el nombre de archivo de cada documento', () => {
    expect(expectedFilename(report, 'billing')).toBe(BILLING);
    expect(expectedFilename(report, 'hours')).toBe(HOURS);
  });
});
