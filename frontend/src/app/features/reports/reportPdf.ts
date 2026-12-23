import { ApiError, apiFile } from '../../api/client';
import type { Report } from '../../api/types';

export type ReportKind = 'billing' | 'hours';

const PREFIX: Record<ReportKind, string> = {
  billing: 'horbit-cuenta-de-cobro-',
  hours: 'horbit-reporte-de-horas-',
};

/**
 * Nombre que pondrá el servidor (mismo algoritmo que `pdf_filename` del backend). Solo se
 * muestra: al guardar se usa el de la cabecera `Content-Disposition`.
 */
export function expectedFilename(report: Report, kind: ReportKind): string {
  const slug =
    report.company.name
      .normalize('NFKD')
      .replace(/[^\x00-\x7f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'empresa';
  return `${PREFIX[kind]}${slug}-${report.period.from}_${report.period.to}.pdf`;
}

export async function fetchReportPdf(
  report: Report,
  { kind, signatures, number }: { kind: ReportKind; signatures: boolean; number?: number },
): Promise<{ blob: Blob; filename: string }> {
  const { blob, filename } = await apiFile('/reports/pdf', {
    query: {
      company_id: report.company.id,
      from: report.period.from,
      to: report.period.to,
      kind,
      signatures,
      number,
    },
  });
  // Un backend anterior ignora `kind` y devolvería la cuenta de cobro como si fuera el reporte de horas.
  if (kind === 'hours' && !filename?.startsWith(PREFIX.hours)) {
    throw new ApiError(0, 'stale_server', 'Horbit se está actualizando. Inténtalo de nuevo en unos minutos.');
  }
  return { blob, filename: filename ?? expectedFilename(report, kind) };
}
