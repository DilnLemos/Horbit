import { FileDown } from 'lucide-react';
import { useSearchParams } from 'react-router';

import { API_BASE, buildQuery, errorMessage } from '../../api/client';
import { useCompanies, useReport } from '../../api/hooks';
import type { Report } from '../../api/types';
import { formatClock, formatDate, formatDuration, formatMoney, formatTimeRange } from '../../lib/format';
import { useDocumentTitle } from '../../lib/forms';
import { periodFromParams, presetRange } from '../../lib/periods';
import { todayIn } from '../../lib/zoned';
import { usePrefs } from '../../session';
import { buttonClass } from '../../ui/Button';
import { Select } from '../../ui/Field';
import { CompanyDot, EmptyState, ErrorState, PageHeader, Skeleton, StatusPill } from '../../ui/misc';
import { PeriodPicker } from '../shared/PeriodPicker';

export default function ReportsPage() {
  useDocumentTitle('Reportes');
  const { tz, weekStart } = usePrefs();
  const [params, setParams] = useSearchParams();
  const [from, to] = periodFromParams(
    params.get('from'),
    params.get('to'),
    presetRange('this_month', todayIn(tz), weekStart),
  );
  const companies = useCompanies('all');
  const companyId =
    params.get('company') ?? companies.data?.find((c) => c.status === 'active')?.id ?? companies.data?.[0]?.id ?? null;
  const report = useReport(companyId, from, to);

  const set = (patch: Record<string, string>) =>
    setParams({ company: companyId ?? '', from, to, ...patch }, { replace: true });
  const pdfHref = companyId ? `${API_BASE}/reports/pdf${buildQuery({ company_id: companyId, from, to })}` : undefined;
  const hasEntries = (report.data?.totals.entries_count ?? 0) > 0;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Reportes" subtitle="Horas e importes por empresa y período, listos para cobrar." />

      {companies.isError ? (
        <ErrorState message={errorMessage(companies.error)} onRetry={() => void companies.refetch()} />
      ) : companies.data?.length === 0 ? (
        <EmptyState title="Aún no tienes empresas">
          Crea una empresa y registra horas para generar su cuenta de cobro.
        </EmptyState>
      ) : (
        <>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex min-w-[14rem] flex-col gap-1.5 text-[0.8125rem] font-medium text-ink-2">
              Empresa
              <Select value={companyId ?? ''} onChange={(e) => set({ company: e.target.value })}>
                {companies.data?.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.status === 'archived' ? ' (archivada)' : ''}
                  </option>
                ))}
              </Select>
            </label>
            <div className="flex flex-col gap-1.5">
              <span className="text-[0.8125rem] font-medium text-ink-2" aria-hidden="true">
                Período
              </span>
              <PeriodPicker from={from} to={to} onChange={(a, b) => set({ from: a, to: b })} />
            </div>
            <div className="ml-auto flex flex-col items-end gap-1">
              {hasEntries && pdfHref ? (
                <a href={pdfHref} download className={buttonClass('primary')}>
                  <FileDown className="size-4" aria-hidden="true" /> Exportar cuenta de cobro PDF
                </a>
              ) : (
                <button type="button" disabled className={buttonClass('primary')}>
                  <FileDown className="size-4" aria-hidden="true" /> Exportar cuenta de cobro PDF
                </button>
              )}
            </div>
          </div>
          <p className="-mt-3 text-[0.8125rem] text-ink-3">
            La cuenta de cobro es un soporte de actividades: no es una factura electrónica ni un documento tributario
            oficial.
          </p>

          {report.isError ? (
            <ErrorState message={errorMessage(report.error)} onRetry={() => void report.refetch()} />
          ) : !report.data ? (
            <Skeleton className="h-80" />
          ) : !hasEntries ? (
            <EmptyState title="Sin horas en este período">
              No hay registros de esta empresa entre las fechas elegidas. Prueba con otro período.
            </EmptyState>
          ) : (
            <ReportView report={report.data} />
          )}
        </>
      )}
    </div>
  );
}

function ReportView({ report }: { report: Report }) {
  const { timeFormat } = usePrefs();
  const currency = report.currency;
  return (
    <article aria-label="Reporte" className="flex flex-col gap-8">
      <header className="grid gap-4 border-y border-line py-5 sm:grid-cols-[1fr_auto]">
        <div>
          <p className="flex items-center gap-2 text-xl font-semibold">
            <CompanyDot color={report.company.color} className="size-2.5" />
            {report.company.name}
          </p>
          <p className="mt-1 text-[0.875rem] text-ink-2 tnum">
            {formatDate(report.period.from)} – {formatDate(report.period.to)}
            {report.company.tax_id ? ` · NIT ${report.company.tax_id}` : ''}
          </p>
        </div>
        <dl className="grid grid-cols-3 gap-6 sm:text-right">
          <div>
            <dt className="label-caps text-ink-3">Actividades</dt>
            <dd className="mt-1 text-lg font-semibold tnum">{report.totals.tasks_count}</dd>
          </div>
          <div>
            <dt className="label-caps text-ink-3">Horas</dt>
            <dd className="mt-1 text-lg font-semibold tnum">{formatDuration(report.totals.duration_seconds)}</dd>
          </div>
          <div>
            <dt className="label-caps text-brass">Total</dt>
            <dd className="mt-1 text-lg font-semibold text-brass-light tnum" data-testid="report-total">
              {formatMoney(report.totals.amount, currency)}
            </dd>
          </div>
        </dl>
      </header>

      <section aria-labelledby="by-task">
        <h2 id="by-task" className="label-caps mb-3 text-ink-2">
          Resumen por actividad
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px] text-[0.9375rem]">
            <thead>
              <tr className="border-b border-line-strong text-left text-[0.8125rem] text-ink-3">
                <th scope="col" className="py-2 pr-4 font-medium">
                  Actividad
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Estado
                </th>
                <th scope="col" className="py-2 pr-4 text-right font-medium">
                  Registros
                </th>
                <th scope="col" className="py-2 pr-4 text-right font-medium">
                  Horas
                </th>
                <th scope="col" className="py-2 pr-4 text-right font-medium">
                  Tarifa
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  Importe
                </th>
              </tr>
            </thead>
            <tbody>
              {report.tasks.map((t) => (
                <tr key={t.task_id} className="border-b border-line">
                  <td className="py-2.5 pr-4 font-medium">{t.title}</td>
                  <td className="py-2.5 pr-4">
                    <StatusPill status={t.status} />
                  </td>
                  <td className="py-2.5 pr-4 text-right tnum">{t.entries_count}</td>
                  <td className="py-2.5 pr-4 text-right tnum">{formatClock(t.duration_seconds)}</td>
                  <td className="py-2.5 pr-4 text-right text-ink-2 tnum">
                    {t.rates.map((r) => formatMoney(r, currency)).join(' · ')}
                  </td>
                  <td className="py-2.5 text-right font-medium tnum">{formatMoney(t.amount, currency)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row" colSpan={3} className="pt-3 pr-4 text-left font-semibold">
                  Total
                </th>
                <td className="pt-3 pr-4 text-right font-semibold tnum">
                  {formatClock(report.totals.duration_seconds)}
                </td>
                <td />
                <td className="pt-3 text-right font-semibold text-brass-light tnum">
                  {formatMoney(report.totals.amount, currency)}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </section>

      <section aria-labelledby="detail">
        <h2 id="detail" className="label-caps mb-3 text-ink-2">
          Detalle de registros
        </h2>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-[0.875rem]">
            <thead>
              <tr className="border-b border-line-strong text-left text-[0.8125rem] text-ink-3">
                <th scope="col" className="py-2 pr-4 font-medium">
                  Fecha
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Actividad
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Horario
                </th>
                <th scope="col" className="py-2 pr-4 text-right font-medium">
                  Duración
                </th>
                <th scope="col" className="py-2 pr-4 text-right font-medium">
                  Tarifa
                </th>
                <th scope="col" className="py-2 text-right font-medium">
                  Importe
                </th>
              </tr>
            </thead>
            <tbody>
              {report.entries.map((e) => (
                <tr key={e.id} className="border-b border-line/70">
                  <td className="py-2 pr-4 tnum">{formatDate(e.date)}</td>
                  <td className="max-w-[16rem] truncate py-2 pr-4">{e.task_title}</td>
                  <td className="py-2 pr-4 text-ink-2 tnum">
                    {formatTimeRange(e.started_at, e.ended_at, report.timezone, timeFormat)}
                  </td>
                  <td className="py-2 pr-4 text-right tnum">{formatClock(e.duration_seconds)}</td>
                  <td className="py-2 pr-4 text-right text-ink-2 tnum">{formatMoney(e.hourly_rate, currency)}</td>
                  <td className="py-2 text-right tnum">{formatMoney(e.amount, currency)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </article>
  );
}
