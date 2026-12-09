/**
 * Auditoría (Figma «Admin · Auditoría»): la bitácora de acciones, lo más reciente primero.
 * Filtros por acción, autor y cuenta afectada (desde la ficha) en la URL.
 */
import { X } from 'lucide-react';
import { useSearchParams } from 'react-router';

import { useAdminUser, useAdminUsers, useAuditLog } from '../../api/admin';
import { AUDIT_ACTIONS, type AuditAction, type AuditEntry } from '../../api/types';
import { useDocumentTitle } from '../../lib/forms';
import { Button } from '../../ui/Button';
import { Skeleton } from '../../ui/misc';
import { AdminError } from './AdminError';
import { ACTION_LABELS, auditDetail, auditQuery, formatCount, PAGE_SIZE, pageCount, parseAuditParams } from './rules';
import {
  ActionIcon,
  Actor,
  AdminEmpty,
  AdminHeader,
  AdminSubnav,
  DateTime,
  FilterChip,
  Pagination,
  PillSelect,
  Target,
} from './ui';

const ACTION_PLURAL: Record<AuditAction, string> = {
  suspend: 'suspensiones',
  reactivate: 'reactivaciones',
  revoke_sessions: 'cierres de sesiones',
  password_reset: 'enlaces de contraseña',
  role_change: 'cambios de rol',
};

export default function AuditPage() {
  useDocumentTitle('Auditoría · Administración');
  const [params, setParams] = useSearchParams();
  const p = parseAuditParams(params);

  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (!('page' in patch)) next.delete('page');
    setParams(next);
  };

  const audit = useAuditLog(auditQuery(p));
  // Autores posibles: las cuentas admin de hoy (la CLI no tiene cuenta y no se filtra por id).
  const admins = useAdminUsers({ role: 'admin', sort: 'email', order: 'asc', page_size: 100 });
  const target = useAdminUser(p.target ?? null);
  const targetEmail = target.data?.email;

  const filtered = !!(p.action || p.actor || p.target);
  const total = audit.data?.total ?? 0;
  const pages = pageCount(total);
  const from = (p.page - 1) * PAGE_SIZE + 1;
  const to = Math.min(total, p.page * PAGE_SIZE);
  const clear = () => update({ action: null, actor: null, target: null });

  return (
    <div className="flex flex-col gap-5 md:gap-7">
      <AdminHeader />
      <AdminSubnav />

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <PillSelect
            prefix="Hecha por"
            value={p.actor ?? ''}
            onChange={(e) => update({ actor: e.target.value || null })}
          >
            <option value="">Cualquiera</option>
            {admins.data?.items.map((a) => (
              <option key={a.id} value={a.id}>
                {a.email}
              </option>
            ))}
            {/* Un autor que ya no es admin sigue siendo filtrable desde un enlace. */}
            {p.actor && admins.data && !admins.data.items.some((a) => a.id === p.actor) && (
              <option value={p.actor}>Otra cuenta</option>
            )}
          </PillSelect>
          {p.target && (
            <span className="inline-flex h-9 max-w-full items-center gap-1.5 rounded-full bg-action pr-1 pl-3.5 text-[0.8125rem] text-on-action">
              <span className="text-on-action/70">Sobre</span>
              <span className="truncate font-medium">{targetEmail ?? (target.isError ? 'Cuenta eliminada' : '…')}</span>
              <button
                type="button"
                onClick={() => update({ target: null })}
                className="touch-target grid size-7 shrink-0 place-items-center rounded-full transition-colors duration-120 hover:bg-white/15"
                aria-label="Quitar el filtro de cuenta"
              >
                <X className="size-3.5" strokeWidth={2} aria-hidden="true" />
              </button>
            </span>
          )}
          <span className="ml-auto text-[0.8125rem] text-ink-2 tnum" aria-live="polite">
            {audit.data ? (total === 1 ? '1 acción' : `${formatCount(total)} acciones`) : ''}
          </span>
        </div>
        <div
          role="group"
          aria-label="Filtrar por acción"
          className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] sm:-mx-6 sm:px-6 md:mx-0 md:flex-wrap md:px-0"
        >
          <span className="mr-1 text-[0.8125rem] text-ink-2 max-md:hidden" aria-hidden="true">
            Acción
          </span>
          <FilterChip active={!p.action} onClick={() => update({ action: null })}>
            Todas
          </FilterChip>
          {AUDIT_ACTIONS.map((a) => (
            <FilterChip key={a} active={p.action === a} onClick={() => update({ action: a })}>
              {ACTION_LABELS[a]}
            </FilterChip>
          ))}
        </div>
      </div>

      {audit.isError ? (
        <AdminError error={audit.error} onRetry={() => void audit.refetch()} />
      ) : !audit.data ? (
        <AuditSkeleton />
      ) : audit.data.items.length === 0 ? (
        <div className="rounded-[var(--radius-card)] bg-surface md:rounded-[var(--radius-space)]">
          {p.page > 1 && total > 0 ? (
            <AdminEmpty
              title="Esta página está vacía"
              action={
                <Button variant="primary" onClick={() => update({ page: null })}>
                  Ir a la primera página
                </Button>
              }
            >
              La bitácora cambió o el enlace apunta más allá del final.
            </AdminEmpty>
          ) : filtered ? (
            <AdminEmpty
              title={
                (p.action ? `Sin ${ACTION_PLURAL[p.action]}` : 'Sin acciones') + (p.target ? ' para esta cuenta' : '')
              }
              action={
                <Button variant="primary" onClick={clear}>
                  Quitar filtros
                </Button>
              }
            >
              {p.target && targetEmail
                ? `Nada de esto sobre ${targetEmail} todavía. Quita los filtros para ver todo el registro.`
                : 'Ninguna acción coincide con los filtros. Quítalos para ver todo el registro.'}
            </AdminEmpty>
          ) : (
            <AdminEmpty title="Aún no hay acciones">
              Cada suspensión, reactivación, cierre de sesiones, enlace de contraseña o cambio de rol quedará aquí con
              su autor.
            </AdminEmpty>
          )}
        </div>
      ) : (
        <>
          <AuditTable entries={audit.data.items} />
          <AuditCards entries={audit.data.items} />
          <Pagination
            page={p.page}
            pages={pages}
            onPage={(page) => update({ page: page > 1 ? String(page) : null })}
            summary={
              <>
                <span className="max-sm:hidden">Mostrando </span>
                {from}–{to} de {formatCount(total)}
                <span className="max-sm:hidden"> acciones · las más recientes primero</span>
              </>
            }
          />
        </>
      )}
    </div>
  );
}

function AuditTable({ entries }: { entries: AuditEntry[] }) {
  return (
    <div className="hidden overflow-hidden rounded-[var(--radius-space)] bg-surface md:block">
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tabla de auditoría">
        <table className="w-full min-w-[720px] table-fixed text-[0.8125rem] leading-[1.38]">
          <caption className="sr-only">Bitácora de acciones de administración, las más recientes primero</caption>
          <thead className="bg-sunken text-left text-[0.6875rem] tracking-[0.01em] text-ink-3">
            <tr className="h-10">
              <th scope="col" className="w-[140px] pl-5 font-medium">
                Cuándo
              </th>
              <th scope="col" className="w-[200px] font-medium">
                Acción
              </th>
              <th scope="col" className="font-medium">
                Hecha por
              </th>
              <th scope="col" className="font-medium">
                Sobre
              </th>
              <th scope="col" className="w-[24%] pr-5 font-medium">
                Detalle
              </th>
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => {
              const detail = auditDetail(e);
              return (
                <tr key={e.id} className="h-16 border-b border-line last:border-b-0" data-testid="audit-row">
                  <td className="pl-5">
                    <DateTime instant={e.created_at} stacked />
                  </td>
                  <td>
                    <span className="flex items-center gap-2.5 font-medium">
                      <ActionIcon action={e.action} className="size-7" />
                      {ACTION_LABELS[e.action as AuditAction] ?? e.action}
                    </span>
                  </td>
                  <td className="pr-3">
                    <span className="flex min-w-0">
                      <Actor email={e.actor_email} />
                    </span>
                  </td>
                  <td className="pr-3">
                    <span className="flex min-w-0">
                      <Target email={e.target_email} />
                    </span>
                  </td>
                  <td className="truncate pr-5 text-ink-2" title={detail ?? undefined}>
                    {detail ?? '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Móvil: cada fila pasa a tarjeta (Cuándo + Acción arriba; Hecha por / Sobre / Detalle debajo). */
function AuditCards({ entries }: { entries: AuditEntry[] }) {
  return (
    <ul className="flex flex-col gap-3 md:hidden">
      {entries.map((e) => {
        const detail = auditDetail(e);
        return (
          <li key={e.id} className="rounded-[var(--radius-card)] bg-surface p-4 text-[0.8125rem]">
            <div className="flex items-center gap-2.5">
              <ActionIcon action={e.action} className="size-7" />
              <span className="flex-1 font-medium">{ACTION_LABELS[e.action as AuditAction] ?? e.action}</span>
              <span className="text-ink-3">
                <DateTime instant={e.created_at} />
              </span>
            </div>
            <dl className="mt-3 grid grid-cols-[auto_minmax(0,1fr)] gap-x-3 gap-y-1.5">
              <dt className="text-ink-3">Hecha por</dt>
              <dd className="flex min-w-0">
                <Actor email={e.actor_email} />
              </dd>
              <dt className="text-ink-3">Sobre</dt>
              <dd className="flex min-w-0">
                <Target email={e.target_email} />
              </dd>
              <dt className="text-ink-3">Detalle</dt>
              <dd className="break-words text-ink-2">{detail ?? '—'}</dd>
            </dl>
          </li>
        );
      })}
    </ul>
  );
}

function AuditSkeleton() {
  return (
    <div
      aria-busy="true"
      className="overflow-hidden rounded-[var(--radius-card)] bg-surface md:rounded-[var(--radius-space)]"
    >
      <span className="sr-only" role="status">
        Cargando
      </span>
      <div className="h-10 bg-sunken max-md:hidden" />
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i} className="flex h-16 items-center gap-6 border-b border-line px-5 last:border-b-0">
          <Skeleton className="h-3.5 w-20" />
          <Skeleton className="size-7 rounded-full" />
          <Skeleton className="h-3.5 w-28" />
          <Skeleton className="h-3.5 w-36 max-md:hidden" />
          <Skeleton className="ml-auto h-3.5 w-24" />
        </div>
      ))}
    </div>
  );
}
