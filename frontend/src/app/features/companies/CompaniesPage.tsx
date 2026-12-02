import { Archive, ArchiveRestore, Pencil, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';

import { errorMessage } from '../../api/client';
import {
  useArchiveCompany,
  useCompanies,
  useCompany,
  useDeleteCompany,
  type CompanyStatusFilter,
} from '../../api/hooks';
import type { Company } from '../../api/types';
import { formatDuration, formatMoney, plural } from '../../lib/format';
import { useDocumentTitle } from '../../lib/forms';
import { Button } from '../../ui/Button';
import { ConfirmDialog, Dialog } from '../../ui/Dialog';
import { CompanyDot, EmptyState, ErrorState, PageHeader, Segmented, Skeleton } from '../../ui/misc';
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
        subtitle="A quién le facturas, con su tarifa y moneda."
        actions={
          <Button
            variant="primary"
            onClick={() => set('new', '1')}
            icon={<Plus className="size-4" aria-hidden="true" />}
          >
            Nueva empresa
          </Button>
        }
      />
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

      {companies.isError ? (
        <ErrorState message={errorMessage(companies.error)} onRetry={() => void companies.refetch()} />
      ) : !companies.data ? (
        <Skeleton className="h-48" />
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
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {companies.data.map((company) => (
            <li key={company.id}>
              <CompanyCard company={company} onOpen={() => set('id', company.id)} />
            </li>
          ))}
        </ul>
      )}

      {openId && <CompanyDetail id={openId} onClose={() => set('id', null)} />}
      {creating && <CompanyDialog onClose={() => set('new', null)} />}
    </div>
  );
}

function CompanyCard({ company, onOpen }: { company: Company; onOpen: () => void }) {
  return (
    <article
      className={`flex h-full flex-col rounded-xl border border-line p-5 transition-colors duration-120 hover:border-line-strong ${company.status === 'archived' ? 'opacity-70' : ''}`}
    >
      <div className="flex items-start gap-3">
        <CompanyDot color={company.color} className="mt-2 size-2.5" />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-lg font-semibold">
            <button type="button" onClick={onOpen} className="max-w-full truncate text-left hover:underline">
              {company.name}
            </button>
          </h2>
          <p className="text-[0.8125rem] text-ink-3">
            {company.tax_id ? `NIT ${company.tax_id} · ` : ''}
            {company.currency}
            {company.status === 'archived' ? ' · Archivada' : ''}
          </p>
        </div>
      </div>
      <dl className="mt-5 grid grid-cols-3 gap-3 border-t border-line pt-4 text-[0.875rem]">
        <div>
          <dt className="label-caps text-ink-3">Tarifa</dt>
          <dd className="mt-1 font-medium tnum">{formatMoney(company.default_hourly_rate, company.currency)}</dd>
        </div>
        <div>
          <dt className="label-caps text-ink-3">Este mes</dt>
          <dd className="mt-1 tnum">{formatDuration(company.stats.month_seconds)}</dd>
        </div>
        <div>
          <dt className="label-caps text-brass">Importe</dt>
          <dd className="mt-1 font-medium text-brass-light tnum">
            {formatMoney(company.stats.month_amount, company.currency)}
          </dd>
        </div>
      </dl>
      <p className="mt-3 text-[0.8125rem] text-ink-3">
        <Link to={`/app/activities?company=${company.id}`} className="hover:text-ink hover:underline">
          {company.stats.open_tasks_count} {company.stats.open_tasks_count === 1 ? 'abierta' : 'abiertas'} de{' '}
          {plural(company.stats.tasks_count, 'actividad', 'actividades')}
        </Link>
      </p>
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
      <Dialog open onClose={onClose} title={c?.name ?? 'Empresa'} size="md">
        {company.isError ? (
          <ErrorState message={errorMessage(company.error)} onRetry={() => void company.refetch()} />
        ) : !c ? (
          <Skeleton className="h-40" />
        ) : (
          <div className="flex flex-col gap-5">
            <dl className="grid grid-cols-2 gap-x-6 gap-y-3 text-[0.9375rem]">
              <Row label="Identificación" value={c.tax_id ?? '—'} />
              <Row label="Correo" value={c.email ?? '—'} />
              <Row label="Tarifa por hora" value={formatMoney(c.default_hourly_rate, c.currency)} />
              <Row label="Moneda" value={c.currency} />
              <Row label="Horas este mes" value={formatDuration(c.stats.month_seconds)} />
              <Row label="Importe este mes" value={formatMoney(c.stats.month_amount, c.currency)} />
            </dl>
            {c.description && <p className="whitespace-pre-line text-ink-2">{c.description}</p>}
            <div className="flex flex-wrap gap-2 border-t border-line pt-4">
              <Button
                size="sm"
                icon={<Pencil className="size-3.5" aria-hidden="true" />}
                onClick={() => setEditing(true)}
              >
                Editar
              </Button>
              <Button
                size="sm"
                variant="ghost"
                loading={archive.isPending}
                icon={
                  c.status === 'active' ? (
                    <Archive className="size-3.5" aria-hidden="true" />
                  ) : (
                    <ArchiveRestore className="size-3.5" aria-hidden="true" />
                  )
                }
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
                {c.status === 'active' ? 'Archivar' : 'Restaurar'}
              </Button>
              <Button
                size="sm"
                variant="danger"
                className="ml-auto"
                icon={<Trash2 className="size-3.5" aria-hidden="true" />}
                onClick={() => setDeleting(true)}
              >
                Eliminar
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

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[0.8125rem] text-ink-3">{label}</dt>
      <dd className="truncate tnum">{value}</dd>
    </div>
  );
}
