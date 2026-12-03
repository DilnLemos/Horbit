import { CircleAlert, Download, RotateCcw } from 'lucide-react';
import { useMutation } from '@tanstack/react-query';
import { useState, type SubmitEvent, type ReactNode } from 'react';

import { apiFile, errorMessage } from '../../api/client';
import type { Report } from '../../api/types';
import { formatDate, formatDuration, formatMoney, plural } from '../../lib/format';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Field, Input } from '../../ui/Field';
import { Figure, OrbitGlyph, Planet } from '../../ui/misc';
import { useToast } from '../../ui/Toast';

/**
 * Nombre que pondrá el servidor (mismo algoritmo que `pdf_filename` del backend). Solo se
 * muestra: al guardar se usa el de la cabecera `Content-Disposition`.
 */
function expectedFilename(report: Report): string {
  const slug =
    report.company.name
      .normalize('NFKD')
      .replace(/[^\x00-\x7f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 40) || 'empresa';
  return `horbit-cuenta-de-cobro-${slug}-${report.period.from}_${report.period.to}.pdf`;
}

function saveBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

const NUMBER_ERROR = 'Escribe el número de reporte, de 1 a 9999.';

/** Número de reporte válido: entero de 1 a 9999 (el servidor valida lo mismo). */
function parseReportNumber(text: string): number | null {
  const value = text.trim();
  if (!/^\d{1,4}$/.test(value)) return null;
  const n = Number(value);
  return n >= 1 && n <= 9999 ? n : null;
}

/** Exportar la cuenta de cobro: vista previa → generando → descargada (o error con reintento). */
export function ExportDialog({ report, onClose }: { report: Report; onClose: () => void }) {
  const toast = useToast();
  const filename = expectedFilename(report);
  const period = `${formatDate(report.period.from)} – ${formatDate(report.period.to)}`;
  const [numberText, setNumberText] = useState('');
  const [numberError, setNumberError] = useState<string | null>(null);
  const reportNumber = parseReportNumber(numberText);
  const download = useMutation({
    mutationFn: (number: number) =>
      apiFile('/reports/pdf', {
        query: { company_id: report.company.id, from: report.period.from, to: report.period.to, number },
      }),
    onSuccess: ({ blob, filename: served }) => {
      saveBlob(blob, served ?? filename);
      toast(`Cuenta de cobro descargada: ${report.company.name}, ${period}.`);
      onClose();
    },
  });
  const generating = download.isPending;

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (generating) return;
    if (reportNumber === null) {
      setNumberError(NUMBER_ERROR);
      return;
    }
    download.mutate(reportNumber);
  }

  return (
    <Dialog
      open
      onClose={() => !generating && onClose()}
      title="Exportar cuenta de cobro"
      size="lg"
      aside={<Preview report={report} period={period} reportNumber={reportNumber} />}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={generating}>
            Cancelar
          </Button>
          <Button
            variant="primary"
            loading={generating}
            type="submit"
            form="export-form"
            icon={
              download.isError ? (
                <RotateCcw className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Download className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
              )
            }
          >
            {generating ? 'Generando PDF…' : download.isError ? 'Reintentar' : 'Descargar PDF'}
          </Button>
        </>
      }
    >
      <form id="export-form" onSubmit={submit} noValidate className="mb-5">
        <Field
          label="Número de reporte"
          error={numberError ?? undefined}
          hint={`Sale en una esquina del PDF como N${reportNumber ?? 4}°.`}
        >
          {(a) => (
            <Input
              {...a}
              inputMode="numeric"
              autoComplete="off"
              maxLength={4}
              required
              aria-required="true"
              value={numberText}
              disabled={generating}
              onChange={(e) => {
                setNumberText(e.target.value.replace(/\D/g, '').slice(0, 4));
                setNumberError(null);
              }}
            />
          )}
        </Field>
      </form>
      <dl className="divide-y divide-line border-b border-line text-[0.9375rem]">
        <Row label="Empresa">
          <span className="inline-flex items-center gap-2.5 text-[1rem]">
            <Planet color={report.company.color} className="size-3.5" />
            {report.company.name}
          </span>
        </Row>
        <Row label="Período">
          <span className="text-[1rem] tnum">{period}</span>
        </Row>
        <Row label="Registros">
          <span className="tnum">
            {report.totals.entries_count} en {plural(report.totals.tasks_count, 'actividad', 'actividades')} ·{' '}
            {formatDuration(report.totals.duration_seconds)}
          </span>
        </Row>
        <Row label="Total">
          <Figure value={formatMoney(report.totals.amount, report.currency)} className="text-[2rem] sm:text-[2.5rem]" />
        </Row>
        <Row label="Archivo">
          <span className="text-[0.8125rem] break-all text-ink-2">{filename}</span>
        </Row>
      </dl>
      <div aria-live="polite">
        {download.isError && (
          <div className="mt-5 flex gap-3 rounded-[16px] border-[1.5px] border-danger bg-danger-soft px-4 py-3.5 text-[0.875rem]">
            <CircleAlert className="mt-px size-[18px] shrink-0 text-danger" strokeWidth={1.75} aria-hidden="true" />
            <div>
              <p className="font-semibold text-danger">No se pudo generar el PDF</p>
              <p className="mt-0.5 text-ink">{errorMessage(download.error)} Tus datos no cambiaron.</p>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-4 py-3.5 sm:grid-cols-[7.5rem_minmax(0,1fr)]">
      <dt className="text-[0.875rem] text-ink-2">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

const PREVIEW_ROWS = 14;

/** Miniatura de la cuenta de cobro con los datos del reporte; el PDF real lo genera el servidor. */
function Preview({ report, period, reportNumber }: { report: Report; period: string; reportNumber: number | null }) {
  const rows = report.entries.slice(0, PREVIEW_ROWS);
  const longest = Math.max(1, ...rows.map((e) => e.task_title.length));
  return (
    <figure className="m-0 flex h-full flex-col items-center gap-4 px-10 pt-7 pb-6">
      <div
        className="flex aspect-[8.5/11] w-full flex-col rounded-[6px] border-[1.5px] border-ink bg-white px-4 pt-4 pb-3 text-[#0d0d12] shadow-[0_18px_40px_-20px_rgb(13_13_18/0.35)]"
        aria-hidden="true"
      >
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1 text-[7px] font-bold">
            <OrbitGlyph className="size-3" /> Horbit
          </span>
          <span className="flex items-center gap-1.5">
            <span className="text-[5px] text-[#636574]">Cada hora cuenta.</span>
            {reportNumber !== null && <span className="text-[8px] font-bold tnum">N{reportNumber}°</span>}
          </span>
        </div>
        <p className="mt-2.5 text-[8px] font-bold">Cuenta de cobro — Soporte de actividades</p>
        <div className="mt-2 grid grid-cols-3 gap-2 text-[5px] leading-[1.35]">
          <div>
            <p className="font-bold text-[#c23e0d]">PRESTADOR</p>
            <p className="truncate">{report.professional.full_name}</p>
            {report.professional.document_id && <p className="text-[#636574]">CC {report.professional.document_id}</p>}
          </div>
          <div>
            <p className="font-bold text-[#c23e0d]">CLIENTE</p>
            <p className="truncate">{report.company.name}</p>
            {report.company.tax_id && <p className="text-[#636574]">NIT {report.company.tax_id}</p>}
          </div>
          <div>
            <p className="font-bold text-[#c23e0d]">PERÍODO</p>
            <p>{formatDate(report.period.from)}</p>
            <p>{formatDate(report.period.to)}</p>
          </div>
        </div>
        <p className="mt-2.5 text-[6px] font-bold">Detalle de actividades</p>
        <div className="mt-1.5 grid grid-cols-[6%_18%_1fr_14%_16%] gap-x-1 rounded-[2px] bg-[#ffe6da] px-1 py-[3px] text-[4.5px] font-bold">
          <span>#</span>
          <span>Fecha</span>
          <span>Actividad</span>
          <span>Duración</span>
          <span>Importe</span>
        </div>
        {rows.map((e, i) => (
          <div
            key={e.id}
            className={`grid grid-cols-[6%_18%_1fr_14%_16%] items-center gap-x-1 px-1 py-[3px] ${i % 2 ? 'bg-[#f1f2f6]' : ''}`}
          >
            <span className="h-[2px] w-1 rounded-full bg-[#b4b5c2]" />
            <span className="h-[2px] w-4/5 rounded-full bg-[#d0d3dc]" />
            <span
              className="h-[2px] rounded-full bg-[#d0d3dc]"
              style={{ width: `${35 + (e.task_title.length / longest) * 60}%` }}
            />
            <span className="h-[2px] w-3/4 rounded-full bg-[#d0d3dc]" />
            <span className="h-[2px] w-4/5 rounded-full bg-[#d0d3dc]" />
          </div>
        ))}
        {report.entries.length > PREVIEW_ROWS && (
          <p className="mt-1 px-1 text-[4.5px] text-[#636574]">
            + {report.entries.length - PREVIEW_ROWS} registros más
          </p>
        )}
        <div className="mt-2.5 flex items-center justify-between px-1 text-[5.5px] font-bold tnum">
          <span>Total · {formatDuration(report.totals.duration_seconds)}</span>
          <span>{formatMoney(report.totals.amount, report.currency)}</span>
        </div>
        <p className="mt-auto flex justify-between gap-2 text-[4px] text-[#80818f]">
          <span>
            Soporte de actividades del {period}. No es una factura electrónica ni un documento tributario oficial.
          </span>
        </p>
      </div>
      <figcaption className="max-w-[16rem] text-center text-[0.75rem] text-ink-2">
        Vista previa con los mismos datos del reporte. El PDF final lo genera el servidor.
      </figcaption>
    </figure>
  );
}
