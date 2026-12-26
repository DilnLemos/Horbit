import { useMutation } from '@tanstack/react-query';
import { useState, type SubmitEvent } from 'react';

import type { Report } from '../../api/types';
import { saveBlob } from '../../lib/download';
import { formatDate, formatDuration, formatMoney, plural } from '../../lib/format';
import { Dialog } from '../../ui/Dialog';
import { Figure, Planet, Segmented } from '../../ui/misc';
import { useToast } from '../../ui/Toast';
import { PdfError, PdfFooter, SignaturesField } from './parts';
import { expectedFilename, fetchReportPdf } from './reportPdf';
import { useShareLink } from './ShareLink';

const MODES = [
  { value: 'pdf' as const, label: 'PDF' },
  { value: 'link' as const, label: 'Enlace temporal' },
];

/** Enviar las horas a la empresa para que las apruebe: en PDF o con un enlace temporal. */
export function ApprovalDialog({ report, onClose }: { report: Report; onClose: () => void }) {
  const toast = useToast();
  const period = `${formatDate(report.period.from)} – ${formatDate(report.period.to)}`;
  const [signatures, setSignatures] = useState(false);
  const download = useMutation({
    mutationFn: () => fetchReportPdf(report, { kind: 'hours', signatures }),
    onSuccess: ({ blob, filename }) => {
      saveBlob(blob, filename);
      toast(`Reporte de horas descargado: ${report.company.name}, ${period}.`);
      onClose();
    },
  });
  const generating = download.isPending;
  const [mode, setMode] = useState<'pdf' | 'link'>('pdf');
  const link = useShareLink(report, mode === 'link', onClose);
  const busy = generating || link.creating;

  function submit(event: SubmitEvent) {
    event.preventDefault();
    if (!generating) download.mutate();
  }

  return (
    <Dialog
      open
      onClose={() => !busy && onClose()}
      title="Enviar a aprobación"
      fitTitle
      description="La empresa revisa tus horas antes de recibir la cuenta de cobro."
      size="md"
      footer={
        mode === 'link' ? (
          link.footer
        ) : (
          <PdfFooter form="approval-form" generating={generating} failed={download.isError} onClose={onClose} />
        )
      }
    >
      <div className="flex flex-wrap items-center gap-x-8 gap-y-4 rounded-[20px] bg-ground p-4 sm:px-5">
        <div className="flex min-w-0 flex-1 basis-52 items-center gap-3 max-sm:basis-full">
          <Planet color={report.company.color} className="size-8 shrink-0" />
          <div className="min-w-0 break-words">
            <p className="font-medium">{report.company.name}</p>
            <p className="mt-0.5 text-[0.8125rem] text-ink-2 tnum">{period}</p>
            <p className="text-[0.8125rem] text-ink-2 tnum">
              {plural(report.totals.entries_count, 'registro', 'registros')} en{' '}
              {plural(report.totals.tasks_count, 'actividad', 'actividades')}
            </p>
          </div>
        </div>
        <dl className="flex flex-wrap gap-x-7 gap-y-3">
          <div>
            <dt className="text-[0.6875rem] font-medium text-ink-2">Horas</dt>
            <dd className="mt-1">
              <Figure value={formatDuration(report.totals.duration_seconds)} className="text-[2.5rem]" />
            </dd>
          </div>
          <div>
            <dt className="text-[0.6875rem] font-medium text-ink-2">Valor de las horas</dt>
            <dd className="mt-1">
              <Figure value={formatMoney(report.totals.amount, report.currency)} className="text-[2.5rem]" />
            </dd>
          </div>
        </dl>
      </div>
      <div className="mt-5 flex flex-col gap-2">
        <span className="text-[0.8125rem] font-medium" aria-hidden="true">
          Cómo lo envías
        </span>
        <Segmented
          label="Cómo lo envías"
          value={mode}
          options={MODES}
          onChange={(next) => !busy && setMode(next)}
          className="h-12! w-full! pointer-coarse:h-auto! [&>button]:flex-1"
        />
      </div>
      {/* El cambio de forma es un fundido; el alto no se anima. */}
      <div key={mode} className="mt-5 animate-[fade-in_120ms_ease]">
        {mode === 'link' ? (
          link.body
        ) : (
          <>
            <form id="approval-form" onSubmit={submit}>
              <SignaturesField checked={signatures} disabled={generating} onChange={setSignatures} />
              <dl className="mt-6">
                <dt className="text-[0.8125rem] text-ink-2">Archivo</dt>
                <dd className="mt-1 text-[0.8125rem] break-words">{expectedFilename(report, 'hours')}</dd>
              </dl>
            </form>
            <PdfError error={download.error} />
          </>
        )}
      </div>
    </Dialog>
  );
}
