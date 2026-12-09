/**
 * Usuarios (Figma «Admin · Usuarios»): búsqueda, filtros, orden por cabecera y paginación en la
 * URL. Con `?id=` la misma ruta muestra la ficha; quitar `id` vuelve a la lista con sus filtros.
 */
import { ArrowDown, ArrowUp, ChevronRight, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';

import { useAdminOverview, useAdminUsers } from '../../api/admin';
import type { AdminUser, AdminUserSort, AdminUserStatus, SortOrder } from '../../api/types';
import { formatDate } from '../../lib/format';
import { useDocumentTitle } from '../../lib/forms';
import { useDebounced } from '../../lib/useDebounced';
import { localDate } from '../../lib/zoned';
import { usePrefs, useUser } from '../../session';
import { Button } from '../../ui/Button';
import { Input } from '../../ui/Field';
import { Skeleton } from '../../ui/misc';
import { AdminError } from './AdminError';
import {
  formatCount,
  formatHours,
  isUuid,
  lastActivityText,
  nextSort,
  PAGE_SIZE,
  pageCount,
  parseUsersParams,
  usageSummary,
  usersQuery,
} from './rules';
import { UserDetail } from './UserDetail';
import {
  AdminEmpty,
  AdminHeader,
  AdminSubnav,
  FilterChip,
  Pagination,
  PillSelect,
  RoleBadge,
  StatusBadge,
  YouBadge,
} from './ui';

type Patch = Record<string, string | null>;

export default function UsersPage() {
  const [params] = useSearchParams();
  const id = params.get('id');
  return isUuid(id) ? <UserDetail id={id} /> : <UsersList />;
}

const SORT_OPTIONS: { value: string; label: string }[] = [
  { value: 'created_at:desc', label: 'Alta más reciente' },
  { value: 'created_at:asc', label: 'Alta más antigua' },
  { value: 'last_seen_at:desc', label: 'Actividad más reciente' },
  { value: 'last_seen_at:asc', label: 'Actividad más antigua' },
  { value: 'email:asc', label: 'Correo A–Z' },
  { value: 'email:desc', label: 'Correo Z–A' },
];

function UsersList() {
  useDocumentTitle('Usuarios · Administración');
  const [params, setParams] = useSearchParams();
  const p = parseUsersParams(params);
  const [query, setQuery] = useState(p.q);
  const debounced = useDebounced(query.trim(), 300);

  /** Cambiar un filtro vuelve a la página 1. Cada cambio deja una entrada en el historial. */
  const update = (patch: Patch, replace = false) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    if (!('page' in patch)) next.delete('page');
    setParams(next, { replace });
  };

  useEffect(() => {
    // Escribir no llena el historial: la búsqueda reemplaza la entrada actual.
    if (p.q !== debounced) update({ q: debounced || null }, true);
  }, [debounced]);

  // «Atrás» a una búsqueda anterior: el campo sigue a la URL.
  useEffect(() => {
    setQuery((current) => (current.trim() === p.q ? current : p.q));
  }, [p.q]);

  const overview = useAdminOverview();
  const users = useAdminUsers(usersQuery(p));
  const counts = overview.data && {
    all: overview.data.users_total,
    active: overview.data.users_total - overview.data.suspended_total,
    suspended: overview.data.suspended_total,
  };
  const filtered = !!p.q || p.status !== 'all' || !!p.role;
  const total = users.data?.total ?? 0;
  const pages = pageCount(total);
  const from = (p.page - 1) * PAGE_SIZE + 1;
  const to = Math.min(total, p.page * PAGE_SIZE);

  const statusChips: { value: AdminUserStatus; label: string }[] = [
    { value: 'all', label: 'Todos' },
    { value: 'active', label: 'Activos' },
    { value: 'suspended', label: 'Suspendidos' },
  ];

  const roleSelect = (className: string) => (
    <PillSelect
      prefix="Rol"
      className={className}
      value={p.role ?? ''}
      onChange={(e) => update({ role: e.target.value || null })}
    >
      <option value="">Todos</option>
      <option value="user">Usuario</option>
      <option value="admin">Admin</option>
    </PillSelect>
  );

  return (
    <div className="flex flex-col gap-5 md:gap-7">
      <AdminHeader />
      <AdminSubnav />

      <div className="flex flex-col gap-3">
        <div className="flex gap-2.5">
          <label className="relative min-w-0 flex-1">
            <span className="sr-only">Buscar por nombre o correo</span>
            <Search
              className="pointer-events-none absolute top-1/2 left-5 size-[18px] -translate-y-1/2 text-ink-2"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por nombre o correo"
              className="rounded-full pl-12"
              maxLength={100}
              data-testid="admin-user-search"
            />
          </label>
          {roleSelect('max-md:hidden')}
        </div>
        <div
          role="group"
          aria-label="Filtrar por estado"
          className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] sm:-mx-6 sm:px-6 md:mx-0 md:px-0"
        >
          {roleSelect('md:hidden')}
          <span className="mr-1 text-[0.8125rem] text-ink-2 max-md:hidden" aria-hidden="true">
            Estado
          </span>
          {statusChips.map((s) => (
            <FilterChip
              key={s.value}
              active={p.status === s.value}
              count={counts?.[s.value]}
              onClick={() => update({ status: s.value === 'all' ? null : s.value })}
            >
              {s.label}
            </FilterChip>
          ))}
        </div>
        <div className="flex items-center justify-between gap-3 md:hidden">
          <span className="text-[0.8125rem] text-ink-2 tnum">
            {users.data ? (total === 1 ? '1 usuario' : `${formatCount(total)} usuarios`) : ''}
          </span>
          <PillSelect
            prefix="Orden"
            value={`${p.sort}:${p.order}`}
            onChange={(e) => {
              const [sort, order] = e.target.value.split(':');
              update({ sort, order });
            }}
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </PillSelect>
        </div>
      </div>

      {users.isError ? (
        <AdminError error={users.error} onRetry={() => void users.refetch()} />
      ) : !users.data ? (
        <UsersSkeleton />
      ) : users.data.items.length === 0 ? (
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
              La lista cambió o el enlace apunta más allá del final.
            </AdminEmpty>
          ) : filtered ? (
            <AdminEmpty
              title={p.q ? `Nadie coincide con «${p.q}»` : 'Ninguna cuenta coincide'}
              action={
                <Button
                  variant="primary"
                  onClick={() => {
                    setQuery('');
                    update({ q: null, status: null, role: null });
                  }}
                >
                  Quitar filtros
                </Button>
              }
            >
              {emptyText(p.status, !!p.q)}
            </AdminEmpty>
          ) : (
            <AdminEmpty title="Aún no hay cuentas">Cuando alguien se registre en Horbit aparecerá aquí.</AdminEmpty>
          )}
        </div>
      ) : (
        <>
          <UsersTable
            users={users.data.items}
            sort={p.sort}
            order={p.order}
            onSort={(column) => update(nextSort(p, column))}
            caption={`Usuarios, ${p.page > 1 ? `página ${p.page} de ${pages}, ` : ''}ordenados por ${SORT_LABELS[p.sort]} ${p.order === 'asc' ? 'ascendente' : 'descendente'}`}
          />
          <UserCards users={users.data.items} />
          {(total > PAGE_SIZE || p.page > 1) && (
            <Pagination
              page={p.page}
              pages={pages}
              onPage={(page) => update({ page: page > 1 ? String(page) : null })}
              summary={
                <>
                  <span className="max-sm:hidden">Mostrando </span>
                  {from}–{to} de {formatCount(total)}
                  <span className="max-sm:hidden"> usuarios</span>
                </>
              }
            />
          )}
        </>
      )}
    </div>
  );
}

const SORT_LABELS: Record<AdminUserSort, string> = {
  created_at: 'alta',
  last_seen_at: 'última actividad',
  email: 'correo',
};

function emptyText(status: AdminUserStatus, searching: boolean): string {
  const who =
    status === 'suspended'
      ? 'No hay cuentas suspendidas'
      : status === 'active'
        ? 'No hay cuentas activas'
        : 'No hay cuentas';
  return searching
    ? `${who} con ese nombre o correo. Prueba con otra parte del correo${status !== 'all' ? ' o quita el filtro de estado' : ''}.`
    : `${who} con estos filtros. Quítalos para ver todas las cuentas.`;
}

/** Enlace a la ficha que conserva los filtros de la lista (el botón «Usuarios» vuelve a ellos). */
function useDetailHref() {
  const [params] = useSearchParams();
  return (id: string) => {
    const next = new URLSearchParams(params);
    next.set('id', id);
    return `/app/admin/users?${next.toString()}`;
  };
}

function SortHeader({
  label,
  column,
  sort,
  order,
  onSort,
  className = '',
  align = 'left',
}: {
  label: string;
  column: AdminUserSort;
  sort: AdminUserSort;
  order: SortOrder;
  onSort: (column: AdminUserSort) => void;
  className?: string;
  align?: 'left' | 'right';
}) {
  const active = sort === column;
  const Arrow = order === 'asc' ? ArrowUp : ArrowDown;
  return (
    <th
      scope="col"
      aria-sort={active ? (order === 'asc' ? 'ascending' : 'descending') : undefined}
      className={`px-0 font-medium ${className}`}
    >
      <button
        type="button"
        onClick={() => onSort(column)}
        className={`-mx-1.5 inline-flex h-8 items-center gap-1 rounded-full px-1.5 transition-colors duration-120 hover:text-ink ${
          active ? 'font-semibold text-ink' : ''
        } ${align === 'right' ? 'flex-row-reverse' : ''}`}
      >
        {label}
        {active && <Arrow className="size-3.5" strokeWidth={2} aria-hidden="true" />}
      </button>
    </th>
  );
}

function UsersTable({
  users,
  sort,
  order,
  onSort,
  caption,
}: {
  users: AdminUser[];
  sort: AdminUserSort;
  order: SortOrder;
  onSort: (column: AdminUserSort) => void;
  caption: string;
}) {
  const me = useUser();
  const { tz } = usePrefs();
  const href = useDetailHref();
  const th = 'font-medium';
  const num = 'pl-3 text-right tnum';
  const wide = 'hidden xl:table-cell';
  return (
    <div className="hidden overflow-hidden rounded-[var(--radius-space)] bg-surface md:block">
      {/* En tableta la tabla puede desplazarse en horizontal: región enfocable para el teclado. */}
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label="Tabla de usuarios">
        <table className="w-full min-w-[780px] table-fixed xl:min-w-0 text-[0.8125rem] leading-[1.38]">
          <caption className="sr-only">{caption}</caption>
          <thead className="bg-sunken text-left text-[0.6875rem] tracking-[0.01em] text-ink-3">
            <tr className="h-10">
              <SortHeader label="Usuario" column="email" sort={sort} order={order} onSort={onSort} className="pl-5" />
              <th scope="col" className={`w-[84px] ${th}`}>
                Rol
              </th>
              <th scope="col" className={`w-[116px] ${th}`}>
                Estado
              </th>
              <SortHeader
                label="Alta"
                column="created_at"
                sort={sort}
                order={order}
                onSort={onSort}
                className="w-[88px]"
              />
              <SortHeader
                label="Última actividad"
                column="last_seen_at"
                sort={sort}
                order={order}
                onSort={onSort}
                className="w-[112px]"
              />
              <th scope="col" className={`w-[68px] ${num} ${th} ${wide}`}>
                Empresas
              </th>
              <th scope="col" className={`w-14 ${num} ${th} ${wide}`}>
                Tareas
              </th>
              <th scope="col" className={`w-[72px] ${num} ${th} ${wide}`}>
                Registros
              </th>
              <th scope="col" className={`w-[92px] ${num} ${th}`}>
                Horas
              </th>
              <th scope="col" className={`w-[76px] pr-5 ${num} ${th}`}>
                Sesiones
              </th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => (
              <tr
                key={u.id}
                className="h-[60px] border-b border-line transition-colors duration-120 last:border-b-0 hover:bg-paper-50"
              >
                <td className="pr-3 pl-5">
                  <Link
                    to={href(u.id)}
                    className="block truncate font-medium text-ink hover:underline"
                    data-testid="admin-user-link"
                  >
                    {u.full_name}
                  </Link>
                  <span className="block truncate text-ink-2">{u.email}</span>
                </td>
                <td className="pr-3">
                  <span className="inline-flex items-center gap-1">
                    <RoleBadge role={u.role} />
                    {u.id === me.id && <span className="sr-only">(tú)</span>}
                  </span>
                </td>
                <td className="pr-3">
                  <StatusBadge suspended={u.suspended_at !== null} />
                </td>
                <td className="tnum">{formatDate(localDate(u.created_at, tz))}</td>
                <td className="text-ink-2">
                  {u.suspended_at && u.last_seen_at
                    ? formatDate(localDate(u.last_seen_at, tz))
                    : lastActivityText(u, tz)}
                </td>
                <td className={`${num} ${wide}`}>{formatCount(u.companies_count)}</td>
                <td className={`${num} ${wide}`}>{formatCount(u.tasks_count)}</td>
                <td className={`${num} ${wide}`}>{formatCount(u.time_entries_count)}</td>
                <td className={`${num} whitespace-nowrap`}>{formatHours(u.hours_tracked)}</td>
                <td className={`${num} pr-5`}>{u.active_sessions}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** Móvil: cada fila pasa a tarjeta; toda la tarjeta es el enlace a la ficha. */
function UserCards({ users }: { users: AdminUser[] }) {
  const me = useUser();
  const { tz } = usePrefs();
  const href = useDetailHref();
  return (
    <ul className="flex flex-col gap-3 md:hidden">
      {users.map((u) => {
        const activity = u.suspended_at
          ? `Suspendida el ${formatDate(localDate(u.suspended_at, tz))}`
          : u.last_seen_at
            ? `Activa ${lastActivityText(u, tz).replace(/^Hace/, 'hace').replace(/^Ayer/, 'ayer')}`
            : 'Sin registro de actividad';
        const sessions = u.suspended_at ? null : u.active_sessions === 1 ? '1 sesión' : `${u.active_sessions} sesiones`;
        return (
          <li key={u.id}>
            <Link
              to={href(u.id)}
              className="block rounded-[var(--radius-card)] bg-surface p-4 transition-colors duration-120 active:bg-paper-50"
            >
              <span className="flex items-center gap-2">
                <span className="min-w-0 flex-1 truncate text-[0.9375rem] font-medium">{u.full_name}</span>
                <ChevronRight className="size-5 shrink-0 text-ink-2" strokeWidth={1.75} aria-hidden="true" />
              </span>
              <span className="mt-1 block truncate text-[0.8125rem] text-ink-2">{u.email}</span>
              <span className="mt-2.5 flex flex-wrap gap-1.5">
                <RoleBadge role={u.role} />
                <StatusBadge suspended={u.suspended_at !== null} />
                {u.id === me.id && <YouBadge />}
              </span>
              <span className="mt-2.5 block text-[0.8125rem] text-ink">{usageSummary(u)}</span>
              <span className="mt-1 block text-[0.8125rem] text-ink-3">
                {[`Alta ${formatDate(localDate(u.created_at, tz))}`, activity, sessions].filter(Boolean).join(' · ')}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function UsersSkeleton() {
  return (
    <div aria-busy="true">
      <span className="sr-only" role="status">
        Cargando
      </span>
      <div className="hidden overflow-hidden rounded-[var(--radius-space)] bg-surface md:block">
        <div className="h-10 bg-sunken" />
        {Array.from({ length: 8 }, (_, i) => (
          <div key={i} className="flex h-[60px] items-center gap-6 border-b border-line px-5 last:border-b-0">
            <div className="flex w-56 flex-col gap-1.5">
              <Skeleton className="h-3.5 w-3/4" />
              <Skeleton className="h-3 w-full" />
            </div>
            <Skeleton className="h-6 w-16 rounded-full" />
            <Skeleton className="h-6 w-16 rounded-full" />
            <Skeleton className="h-3 w-20" />
            <Skeleton className="h-3 w-16" />
            <Skeleton className="ml-auto h-3 w-24" />
          </div>
        ))}
      </div>
      <div className="flex flex-col gap-3 md:hidden">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="flex flex-col gap-2 rounded-[var(--radius-card)] bg-surface p-4">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-3 w-2/3" />
            <Skeleton className="h-6 w-32 rounded-full" />
            <Skeleton className="h-3 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
