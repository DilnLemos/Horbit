import { Archive, ArchiveRestore, ArrowRight, FileText, ListChecks, Mail, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';

import { errorMessage } from '../../api/client';
import {
  useArchiveCompany,
  useCompanies,
  useCompany,
  useDeleteCompany,
  useTasks,
  type CompanyStatusFilter,
} from '../../api/hooks';
import type { Company } from '../../api/types';
import { formatDuration, formatMoney, plural } from '../../lib/format';
import { useDocumentTitle } from '../../lib/forms';
import { Button, ButtonLink, IconButton } from '../../ui/Button';
import { ConfirmDialog, Dialog } from '../../ui/Dialog';
import { EmptyState, ErrorState, Figure, PageHeader, PhaseGlyph, Planet, Segmented, Skeleton } from '../../ui/misc';
import { useToast } from '../../ui/Toast';
import { CompanyDialog } from './CompanyDialog';

export default function CompaniesPage() {
  useDocumentTitle('Empresas');
  const [params, setParams] = useSearchParams();
  const rawStatus = params.get('status');
  const status: CompanyStatusFilter = rawStatus === 'archived' || rawStatus === 'all' ? rawStatus : 'active';
  const companies = useCompanies(status);
  const openId = params.get('id');
  const creating = params.get('new') === '1';

  const set = (key: string, value: string | null, replace = false) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace });
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Empresas"
        subtitle="A quién le facturas, con su tarifa por hora y moneda."
        actions={
          <Button
            variant="primary"
            onClick={() => set('new', '1')}
            icon={<Plus className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />}
          >
            Nueva empresa
          </Button>
        }
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label="Mostrar"
          value={status}
          onChange={(v) => set('status', v === 'active' ? null : v, true)}
          options={[
            { value: 'active', label: 'Activas' },
            { value: 'archived', label: 'Archivadas' },
            { value: 'all', label: 'Todas' },
          ]}
        />
        <p className="text-[0.8125rem] text-ink-2">Ordenadas por horas este mes</p>
      </div>

      {companies.isError ? (
        <ErrorState message={errorMessage(companies.error)} onRetry={() => void companies.refetch()} />
      ) : !companies.data ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[268px] rounded-[var(--radius-card)]" />
          ))}
        </div>
      ) : companies.data.length === 0 ? (
        status === 'archived' ? (
          <EmptyState title="No hay empresas archivadas">
            Al archivar una empresa conservas su historial sin que aparezca al registrar horas.
          </EmptyState>
        ) : (
          <EmptyState
            title="Aún no tienes empresas"
            action={
              <Button
                variant="primary"
                onClick={() => set('new', '1')}
                icon={<Plus className="size-4" aria-hidden="true" />}
              >
                Crear la primera
              </Button>
            }
          >
            Crea una empresa por cada cliente al que le facturas por horas.
          </EmptyState>
        )
      ) : (
        <ul className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {[...companies.data]
            .sort((a, b) => b.stats.month_seconds - a.stats.month_seconds)
            .map((company) => (
              <li key={company.id}>
                <CompanyCard company={company} onOpen={() => set('id', company.id)} />
              </li>
            ))}
          {status !== 'archived' && (
            <li>
              <button
                type="button"
                onClick={() => set('new', '1')}
                className="group flex h-full min-h-[240px] w-full flex-col items-center justify-center gap-3 rounded-[var(--radius-card)] border-[1.5px] border-dashed border-ink p-6 text-center transition-colors duration-120 hover:bg-surface"
              >
                <span className="grid size-14 place-items-center rounded-full border-[1.5px] border-ink bg-surface transition-transform duration-200 ease-[var(--ease-out-expo)] group-hover:rotate-90 motion-reduce:group-hover:rotate-0">
                  <Plus className="size-6" strokeWidth={1.75} aria-hidden="true" />
                </span>
                <span className="text-[1.0625rem] font-semibold">Nueva empresa</span>
                <span className="text-[0.8125rem] text-ink-2">Tarifa, moneda y color de su planeta.</span>
              </button>
            </li>
          )}
        </ul>
      )}

      {openId && <CompanyDetail id={openId} onClose={() => set('id', null)} />}
      {creating && <CompanyDialog onClose={() => set('new', null)} />}
    </div>
  );
}

function CompanyCard({ company, onOpen }: { company: Company; onOpen: () => void }) {
  const open = company.stats.open_tasks_count;
  return (
    <article
      className={`group relative flex h-full flex-col rounded-[var(--radius-card)] border-[1.5px] border-transparent bg-surface p-6 transition-colors duration-120 hover:border-ink ${
        company.status === 'archived' ? 'opacity-75' : ''
      }`}
    >
      <div className="flex items-start gap-3.5">
        <Planet color={company.color} className="size-12" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[1.375rem] leading-tight font-semibold tracking-[-0.01em]">
            {/* El nombre abre la ficha; la tarjeta entera es su zona de clic. */}
            <button
              type="button"
              onClick={onOpen}
              className="max-w-full truncate text-left after:absolute after:inset-0 after:rounded-[var(--radius-card)] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:outline-solar"
            >
              {company.name}
            </button>
          </h2>
          <p className="mt-0.5 truncate text-[0.8125rem] text-ink-2">
            {company.tax_id ? `NIT ${company.tax_id}` : 'Sin identificación'}
            {company.status === 'archived' ? ' · Archivada' : ''}
          </p>
        </div>
      </div>
      <p className="mt-5 flex items-baseline gap-2">
        <Figure
          value={`${formatMoney(company.default_hourly_rate, company.currency)} / h`}
          className="text-[2.75rem]"
          unitClassName="text-[0.5em] mx-1"
        />
        <span className="rounded-full bg-sunken px-2 py-0.5 text-[0.6875rem] font-semibold text-ink-2">
          {company.currency}
        </span>
      </p>
      <dl className="mt-4 grid grid-cols-2 gap-3 rounded-[16px] bg-ground px-4 py-3">
        <div>
          <dt className="text-[0.6875rem] text-ink-2">Horas este mes</dt>
          <dd className="mt-0.5 text-[0.9375rem] font-medium tnum">{formatDuration(company.stats.month_seconds)}</dd>
        </div>
        <div>
          <dt className="text-[0.6875rem] text-ink-2">Importe este mes</dt>
          <dd className="mt-0.5 text-[0.9375rem] font-medium tnum">
            {formatMoney(company.stats.month_amount, company.currency)}
          </dd>
        </div>
      </dl>
      <Link
        to={`/app/activities?company=${company.id}`}
        className="relative z-10 mt-2 flex min-h-11 items-center gap-2 text-[0.8125rem] text-ink-2 hover:text-ink"
      >
        <ListChecks className="size-4" strokeWidth={1.75} aria-hidden="true" />
        <span className="flex-1">
          {open === 0 ? 'Sin actividades activas' : plural(open, 'actividad activa', 'actividades activas')}
        </span>
        <ArrowRight className="size-[18px] text-ink" strokeWidth={1.75} aria-hidden="true" />
      </Link>
    </article>
  );
}

function CompanyDetail({ id, onClose }: { id: string; onClose: () => void }) {
  const company = useCompany(id);
  const archive = useArchiveCompany();
  const del = useDeleteCompany();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const c = company.data;

  return (
    <>
      <Dialog
        open
        onClose={onClose}
        variant="panel"
        title={c?.name ?? 'Empresa'}
        header={(titleId, close) => (
          <header className="space relative m-3 mb-2 overflow-hidden rounded-[24px] bg-surface px-6 pt-4 pb-6">
            <div className="relative z-10 flex items-center gap-1">
              {c && (
                <>
                  <IconButton label="Editar empresa" onClick={() => setEditing(true)} className="hover:bg-white/10">
                    <Pencil className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
                  </IconButton>
                  <IconButton
                    label={c.status === 'active' ? 'Archivar empresa' : 'Restaurar empresa'}
                    className="hover:bg-white/10"
                    disabled={archive.isPending}
                    onClick={() =>
                      archive.mutate(
                        { id: c.id, archived: c.status === 'active' },
                        {
                          onSuccess: (saved) =>
                            toast(saved.status === 'archived' ? 'Empresa archivada.' : 'Empresa restaurada.'),
                          onError: (error) => toast(errorMessage(error), 'error'),
                        },
                      )
                    }
                  >
                    {c.status === 'active' ? (
                      <Archive className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <ArchiveRestore className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
                    )}
                  </IconButton>
                </>
              )}
              <span className="ml-auto [&_button]:hover:bg-white/10">{close}</span>
            </div>
            {c && (
              <div className="pointer-events-none absolute top-6 right-5 size-36" aria-hidden="true">
                <svg className="absolute inset-0 size-full" viewBox="0 0 144 144" fill="none">
                  <ellipse cx="72" cy="66" rx="70" ry="22" transform="rotate(-24 72 66)" stroke="#80818F" />
                </svg>
                <Planet color={c.color} className="absolute top-[36px] left-[36px] size-[64px]" edge="transparent" />
                {/* La mitad de delante va sobre el planeta: la órbita lo rodea. */}
                <svg className="absolute inset-0 size-full" viewBox="0 0 144 144" fill="none">
                  <path d="M142 66A70 22 0 0 1 2 66" transform="rotate(-24 72 66)" stroke="#F5F5F7" />
                  <circle cx="133" cy="40" r="5" fill="#F5F5F7" />
                </svg>
              </div>
            )}
            <h2 id={titleId} className="display relative mt-10 max-w-[70%] text-[2.75rem] break-words">
              {c?.name ?? 'Empresa'}
            </h2>
            {c && (
              <p className="relative mt-1 text-[0.8125rem] text-ink-2">
                {c.tax_id ? `NIT ${c.tax_id}` : 'Sin identificación'}
                {c.status === 'archived' ? ' · Archivada' : ''}
              </p>
            )}
          </header>
        )}
      >
        {company.isError ? (
          <ErrorState message={errorMessage(company.error)} onRetry={() => void company.refetch()} />
        ) : !c ? (
          <Skeleton className="h-40" />
        ) : (
          <div className="flex flex-col gap-5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-[0.9375rem]">
              <span className="inline-flex min-w-0 items-center gap-2.5">
                <Mail className="size-[18px] shrink-0 text-ink-2" strokeWidth={1.75} aria-hidden="true" />
                <span className="truncate">{c.email ?? 'Sin correo'}</span>
              </span>
              <span className="text-[0.75rem] text-ink-2">Aparece en la cuenta de cobro</span>
            </div>
            <dl className="grid grid-cols-3 gap-2.5">
              <MiniStat
                label="Tarifa"
                value={`${formatMoney(c.default_hourly_rate, c.currency)} / h`}
                note={c.currency}
              />
              <MiniStat label="Horas este mes" value={formatDuration(c.stats.month_seconds)} note="Este mes" />
              <MiniStat
                label="Importe este mes"
                value={formatMoney(c.stats.month_amount, c.currency)}
                note={c.currency}
                dark
              />
            </dl>
            {c.description && <p className="whitespace-pre-line text-ink-2">{c.description}</p>}
            <div className="grid grid-cols-2 gap-3">
              <ButtonLink
                to={`/app/activities?company=${c.id}&new=1`}
                variant="primary"
                className={c.status === 'archived' ? 'pointer-events-none opacity-45' : ''}
                aria-disabled={c.status === 'archived' || undefined}
              >
                <Plus className="size-[18px]" strokeWidth={1.75} aria-hidden="true" /> Nueva actividad
              </ButtonLink>
              <ButtonLink to={`/app/reports?company=${c.id}`} variant="secondary">
                <FileText className="size-[18px]" strokeWidth={1.75} aria-hidden="true" /> Ver reporte
              </ButtonLink>
            </div>
            <CompanyTasks companyId={c.id} />
            <div className="border-t border-line pt-4">
              <Button
                size="sm"
                variant="danger"
                icon={<Trash2 className="size-4" strokeWidth={1.75} aria-hidden="true" />}
                onClick={() => setDeleting(true)}
              >
                Eliminar empresa
              </Button>
            </div>
          </div>
        )}
      </Dialog>
      {editing && c && <CompanyDialog company={c} onClose={() => setEditing(false)} />}
      {c && (
        <ConfirmDialog
          open={deleting}
          onClose={() => setDeleting(false)}
          title="¿Eliminar la empresa?"
          message={
            <p>
              {c.stats.tasks_count === 0
                ? 'No tiene actividades registradas.'
                : c.stats.tasks_count === 1
                  ? 'Se eliminará su actividad y todas sus horas registradas.'
                  : `Se eliminarán sus ${c.stats.tasks_count} actividades y todas sus horas registradas.`}{' '}
              Si solo quieres ocultarla, archívala.
            </p>
          }
          typeToConfirm={c.name}
          confirmLabel="Eliminar definitivamente"
          loading={del.isPending}
          error={del.error ? errorMessage(del.error) : null}
          onConfirm={() =>
            del.mutate(
              { id: c.id, confirm: c.name },
              {
                onSuccess: () => {
                  toast('Empresa eliminada.');
                  setDeleting(false);
                  onClose();
                },
              },
            )
          }
        />
      )}
    </>
  );
}

function MiniStat({
  label,
  value,
  note,
  dark = false,
}: {
  label: string;
  value: string;
  note: string;
  dark?: boolean;
}) {
  return (
    <div className={`min-w-0 rounded-[16px] px-3.5 pt-3 pb-2.5 ${dark ? 'space bg-[#0d0d12]' : 'bg-ground'}`}>
      <dt className="truncate text-[0.6875rem] font-medium text-ink-2">{label}</dt>
      <dd className="mt-1">
        <Figure value={value} className="text-[1.625rem]" unitClassName="text-[0.55em] mx-0.5" />
      </dd>
      <dd className="mt-0.5 text-[0.6875rem] text-ink-3">{note}</dd>
    </div>
  );
}

const TASKS_LIMIT = 30;

/** Actividades de la empresa con su fase y horas. */
function CompanyTasks({ companyId }: { companyId: string }) {
  const tasks = useTasks({ company_id: companyId, limit: TASKS_LIMIT, offset: 0 });
  const items = tasks.data?.items ?? [];
  const active = items.filter((t) => t.status === 'pending' || t.status === 'in_progress').length;
  const delivered = items.filter((t) => t.status === 'delivered').length;
  return (
    <section aria-labelledby="company-tasks">
      <div className="flex items-baseline justify-between gap-3 border-b border-line pb-3">
        <h3 id="company-tasks" className="text-[1.0625rem] font-semibold">
          Actividades
        </h3>
        {tasks.data && (
          <span className="text-[0.8125rem] text-ink-2">
            {plural(active, 'activa', 'activas')} · {plural(delivered, 'entregada', 'entregadas')}
          </span>
        )}
      </div>
      {tasks.isError ? (
        <div className="mt-3">
          <ErrorState message={errorMessage(tasks.error)} onRetry={() => void tasks.refetch()} />
        </div>
      ) : !tasks.data ? (
        <Skeleton className="mt-3 h-24" />
      ) : items.length === 0 ? (
        <p className="py-4 text-[0.875rem] text-ink-2">Aún no tiene actividades.</p>
      ) : (
        <ul className="divide-y divide-line">
          {items.map((t) => (
            <li key={t.id}>
              <Link
                to={`/app/activities?id=${t.id}`}
                className={`flex items-center gap-3 py-3 text-[0.9375rem] hover:underline ${t.status === 'cancelled' ? 'text-ink-3' : ''}`}
              >
                <PhaseGlyph status={t.status} />
                <span className="min-w-0 flex-1 truncate">{t.title}</span>
                <span className="tnum">{formatDuration(t.tracked_seconds)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
