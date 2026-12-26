import { ArrowRight, Download, Info, Send } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';

import { errorMessage } from '../../api/client';
import { useCompanies, useReport } from '../../api/hooks';
import type { Report } from '../../api/types';
import { formatClock, formatDate, formatDuration, formatMoney, formatTime } from '../../lib/format';
import { useDocumentTitle } from '../../lib/forms';
import { periodFromParams, presetRange } from '../../lib/periods';
import { todayIn } from '../../lib/zoned';
import { usePrefs } from '../../session';
import { Button } from '../../ui/Button';
import { Select } from '../../ui/Field';
import { EmptyState, ErrorState, Figure, PageHeader, Planet, Skeleton, StatusPill } from '../../ui/misc';
import { PeriodPicker } from '../shared/PeriodPicker';
import { ApprovalDialog } from './ApprovalDialog';
import { ExportDialog } from './ExportDialog';

/** Registros visibles antes de «Ver los N registros». */
const DETAIL_PREVIEW = 8;

export default function ReportsPage() {
  useDocumentTitle('Reportes');
  const { tz, weekStart } = usePrefs();
  const [params, setParams] = useSearchParams();
  const companyFieldId = useId();
  const [from, to] = periodFromParams(
    params.get('from'),
    params.get('to'),
    presetRange('this_month', todayIn(tz), weekStart),
  );
  const companies = useCompanies('all');
  const companyId =
    params.get('company') ?? companies.data?.find((c) => c.status === 'active')?.id ?? companies.data?.[0]?.id ?? null;
  const company = companies.data?.find((c) => c.id === companyId);
  const report = useReport(companyId, from, to);
  const [exporting, setExporting] = useState(false);
  const [approving, setApproving] = useState(false);

  const set = (patch: Record<string, string>) =>
    setParams({ company: companyId ?? '', from, to, ...patch }, { replace: true });
  const hasEntries = (report.data?.totals.entries_count ?? 0) > 0;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Reportes"
        subtitle="Horas e importes por empresa y período, listos para cobrar."
        stacked
        actions={
          <>
            <Button
              variant="secondary"
              disabled={!hasEntries}
              onClick={() => setApproving(true)}
              icon={<Send className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />}
            >
              Enviar a aprobación
            </Button>
            <Button
              variant="primary"
              disabled={!hasEntries}
              onClick={() => setExporting(true)}
              icon={<Download className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />}
            >
              Exportar cuenta de cobro PDF
            </Button>
          </>
        }
      />

      {companies.isError ? (
        <ErrorState message={errorMessage(companies.error)} onRetry={() => void companies.refetch()} />
      ) : companies.data?.length === 0 ? (
        <EmptyState title="Aún no tienes empresas">
          Crea una empresa y registra horas para generar su cuenta de cobro.
        </EmptyState>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-4">
            <div className="flex w-full flex-col gap-2 sm:w-[16.25rem]">
              <label htmlFor={companyFieldId} className="text-[0.8125rem] font-medium">
                Empresa
              </label>
              <span className="relative">
                {company && (
                  <Planet
                    color={company.color}
                    className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2"
                  />
                )}
                <Select
                  id={companyFieldId}
                  value={companyId ?? ''}
                  onChange={(e) => set({ company: e.target.value })}
                  className="rounded-full border-ink pl-10 text-[0.875rem]"
                >
                  {companies.data?.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                      {c.status === 'archived' ? ' (archivada)' : ''}
                    </option>
                  ))}
                </Select>
              </span>
            </div>
            <div className="flex flex-col gap-2">
              <span className="text-[0.8125rem] font-medium" aria-hidden="true">
                Período
              </span>
              <PeriodPicker from={from} to={to} onChange={(a, b) => set({ from: a, to: b })} />
            </div>
            <div className="flex flex-col gap-2 max-sm:hidden">
              <span className="text-[0.8125rem] font-medium" aria-hidden="true">
                Rango
              </span>
              <p className="flex h-11 items-center gap-2 rounded-full border-[1.5px] border-line bg-surface px-4 text-[0.9375rem] tnum">
                Desde {formatDate(from)}
                <ArrowRight className="size-4 text-ink-2" strokeWidth={1.75} aria-hidden="true" />
                Hasta {formatDate(to)}
              </p>
            </div>
          </div>
          <p className="flex items-start gap-2.5 rounded-[12px] bg-sunken px-4 py-3 text-[0.8125rem] text-ink-2">
            <Info className="mt-px size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            La cuenta de cobro es un soporte de actividades: no es una factura electrónica ni un documento tributario.
          </p>

          {report.isError ? (
            <ErrorState message={errorMessage(report.error)} onRetry={() => void report.refetch()} />
          ) : !report.data ? (
            <Skeleton className="h-96 rounded-[var(--radius-space)]" />
          ) : !hasEntries ? (
            <EmptyState title="Sin horas en este período">
              No hay registros de esta empresa entre las fechas elegidas. Prueba con otro período.
            </EmptyState>
          ) : (
            <ReportView report={report.data} />
          )}
        </>
      )}

      {approving && report.data && <ApprovalDialog report={report.data} onClose={() => setApproving(false)} />}
      {exporting && report.data && <ExportDialog report={report.data} onClose={() => setExporting(false)} />}
    </div>
  );
}

function StatChip({ label, children, dark = false }: { label: string; children: ReactNode; dark?: boolean }) {
  return (
    <div className={`rounded-[16px] px-4 pt-3 pb-2.5 ${dark ? 'space bg-[#0d0d12]' : 'bg-ground'}`}>
      <dt className="text-[0.6875rem] font-medium text-ink-2">{label}</dt>
      <dd className="mt-0.5">{children}</dd>
    </div>
  );
}

const th = 'py-3 text-[0.75rem] font-medium text-ink-2';

function ReportView({ report }: { report: Report }) {
  const { timeFormat } = usePrefs();
  const [showAll, setShowAll] = useState(false);
  const currency = report.currency;
  const entries = showAll ? report.entries : report.entries.slice(0, DETAIL_PREVIEW);
  const hidden = report.entries.length - DETAIL_PREVIEW;

  return (
    <article aria-label="Reporte" className="rounded-[var(--radius-space)] bg-surface p-5 sm:p-8">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-5">
        <div className="flex min-w-0 flex-1 basis-72 items-center gap-5">
          <Planet color={report.company.color} className="size-14 shrink-0" />
          <div className="min-w-0">
            <p className="truncate text-[1.375rem] leading-tight font-semibold tracking-[-0.01em]">
              {report.company.name}
            </p>
            <p className="mt-1 text-[0.8125rem] text-ink-2 tnum">
              {formatDate(report.period.from)} – {formatDate(report.period.to)}
              {report.company.tax_id ? ` · NIT ${report.company.tax_id}` : ''}
            </p>
          </div>
        </div>
        <dl className="flex flex-wrap gap-3">
          <StatChip label="Actividades">
            <Figure value={String(report.totals.tasks_count)} className="text-[2.25rem]" />
          </StatChip>
          <StatChip label="Horas">
            <Figure value={formatDuration(report.totals.duration_seconds)} className="text-[2.25rem]" />
          </StatChip>
          <StatChip label="Total" dark>
            <span data-testid="report-total">
              <Figure value={formatMoney(report.totals.amount, currency)} className="text-[2.25rem]" />
            </span>
          </StatChip>
        </dl>
      </header>

      <section aria-labelledby="by-task" className="mt-10">
        <h2 id="by-task" className="mb-4 text-[1.0625rem] font-semibold">
          Por actividad
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-[0.9375rem]">
            <thead>
              <tr className="text-left">
                <th scope="col" className={`${th} w-40 rounded-l-[12px] bg-ground pl-3`}>
                  Estado
                </th>
                <th scope="col" className={`${th} bg-ground pr-4`}>
                  Actividad
                </th>
                <th scope="col" className={`${th} bg-ground pr-4 text-right`}>
                  Registros
                </th>
                <th scope="col" className={`${th} bg-ground pr-4 text-right`}>
                  Horas
                </th>
                <th scope="col" className={`${th} bg-ground pr-4 text-right`}>
                  Tarifa/h
                </th>
                <th scope="col" className={`${th} rounded-r-[12px] bg-ground pr-3 text-right`}>
                  Importe
                </th>
              </tr>
            </thead>
            <tbody>
              {report.tasks.map((t) => (
                <tr key={t.task_id} className="border-b border-line">
                  <td className="py-3 pl-3">
                    <StatusPill status={t.status} />
                  </td>
                  <td className="py-3 pr-4 font-medium">{t.title}</td>
                  <td className="py-3 pr-4 text-right tnum">{t.entries_count}</td>
                  <td className="py-3 pr-4 text-right tnum">{formatDuration(t.duration_seconds)}</td>
                  <td className="py-3 pr-4 text-right tnum">
                    {t.rates.map((r) => formatMoney(r, currency)).join(' · ')}
                  </td>
                  <td className="py-3 pr-3 text-right font-medium tnum">{formatMoney(t.amount, currency)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="font-semibold">
                <td />
                <th scope="row" className="pt-4 pr-4 text-left font-semibold">
                  Total
                </th>
                <td className="pt-4 pr-4 text-right tnum">{report.totals.entries_count}</td>
                <td className="pt-4 pr-4 text-right tnum">{formatDuration(report.totals.duration_seconds)}</td>
                <td />
                <td className="pt-4 pr-3 text-right tnum">{formatMoney(report.totals.amount, currency)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <section aria-labelledby="detail" className="mt-10">
        <div className="mb-4 flex items-baseline justify-between gap-3">
          <h2 id="detail" className="text-[1.0625rem] font-semibold">
            Detalle de registros
          </h2>
          {hidden > 0 && (
            <button
              type="button"
              onClick={() => setShowAll((v) => !v)}
              aria-expanded={showAll}
              aria-controls="detail-table"
              className="group inline-flex items-center gap-1.5 text-[0.8125rem] font-medium underline underline-offset-4 hover:text-ink-2"
            >
              {showAll ? 'Ver menos' : `Ver los ${report.entries.length} registros`}
              <ArrowRight
                className={`size-4 transition-transform duration-200 ease-[var(--ease-out-expo)] ${showAll ? '-rotate-90' : 'rotate-90'}`}
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </button>
          )}
        </div>
        <div className="overflow-x-auto">
          <table id="detail-table" className="w-full min-w-[720px] text-[0.9375rem]">
            <thead>
              <tr className="text-left">
                <th scope="col" className={`${th} w-32 rounded-l-[12px] bg-ground pl-3`}>
                  Fecha
                </th>
                <th scope="col" className={`${th} bg-ground pr-4`}>
                  Actividad
                </th>
                <th scope="col" className={`${th} bg-ground pr-4 text-right`}>
                  Inicio
                </th>
                <th scope="col" className={`${th} bg-ground pr-4 text-right`}>
                  Fin
                </th>
                <th scope="col" className={`${th} bg-ground pr-4 text-right`}>
                  Duración
                </th>
                <th scope="col" className={`${th} rounded-r-[12px] bg-ground pr-3 text-right`}>
                  Importe
                </th>
              </tr>
            </thead>
            <tbody>
              {entries.map((e) => (
                <tr key={e.id} className="border-b border-line">
                  <td className="py-3 pl-3 tnum">{formatDate(e.date)}</td>
                  <td className="max-w-[18rem] truncate py-3 pr-4" title={e.task_title}>
                    {e.task_title}
                  </td>
                  <td className="py-3 pr-4 text-right tnum">{formatTime(e.started_at, report.timezone, timeFormat)}</td>
                  <td className="py-3 pr-4 text-right tnum">{formatTime(e.ended_at, report.timezone, timeFormat)}</td>
                  <td className="py-3 pr-4 text-right tnum">{formatClock(e.duration_seconds)}</td>
                  <td className="py-3 pr-3 text-right tnum">{formatMoney(e.amount, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </article>
  );
}
