import { ChevronLeft, ChevronRight, Play, Plus, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';

import { errorMessage } from '../../api/client';
import { useCompanies, useTasks } from '../../api/hooks';
import { TASK_STATUSES, type Task, type TaskStatus } from '../../api/types';
import { formatDate, formatDuration, formatMoney, STATUS_LABELS } from '../../lib/format';
import { useDocumentTitle } from '../../lib/forms';
import { useDebounced } from '../../lib/useDebounced';
import { Button, IconButton } from '../../ui/Button';
import { Input, Select } from '../../ui/Field';
import { CompanyName, EmptyState, ErrorState, PageHeader, Skeleton } from '../../ui/misc';
import { EntryDialog } from '../entries/EntryDialog';
import { StatusSelect } from '../tasks/StatusSelect';
import { TaskDetail } from '../tasks/TaskDetail';
import { TaskDialog } from '../tasks/TaskDialog';
import { useTimerControls } from '../timer/TimerProvider';

const PAGE = 50;

export default function ActivitiesPage() {
  useDocumentTitle('Actividades');
  const [params, setParams] = useSearchParams();
  const statuses = params.getAll('status').filter((s): s is TaskStatus => (TASK_STATUSES as string[]).includes(s));
  const companyId = params.get('company') ?? '';
  const page = Math.max(0, Number(params.get('page') ?? 0) || 0);
  const [query, setQuery] = useState(params.get('q') ?? '');
  const debouncedQuery = useDebounced(query.trim(), 300);

  const update = (patch: Record<string, string | string[] | null>, replace = true) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch)) {
      next.delete(key);
      if (Array.isArray(value)) value.forEach((v) => next.append(key, v));
      else if (value) next.set(key, value);
    }
    setParams(next, { replace });
  };

  useEffect(() => {
    if ((params.get('q') ?? '') !== debouncedQuery) update({ q: debouncedQuery || null, page: null });
  }, [debouncedQuery]);

  const companies = useCompanies('all');
  const tasks = useTasks({
    company_id: companyId || undefined,
    status: statuses.length ? statuses : undefined,
    q: debouncedQuery || undefined,
    limit: PAGE,
    offset: page * PAGE,
  });
  const { openStart, running } = useTimerControls();

  const openId = params.get('id');
  const creating = params.get('new') === '1';
  const logging = params.get('log') === '1';
  const filtered = statuses.length > 0 || !!companyId || !!debouncedQuery;
  const total = tasks.data?.total ?? 0;

  function toggleStatus(status: TaskStatus) {
    const next = statuses.includes(status) ? statuses.filter((s) => s !== status) : [...statuses, status];
    update({ status: next, page: null });
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Actividades"
        subtitle="Lo que haces para cada empresa, con sus horas e importe."
        actions={
          <>
            <Button onClick={() => update({ log: '1' }, false)} icon={<Plus className="size-4" aria-hidden="true" />}>
              Registrar horas
            </Button>
            <Button
              variant="primary"
              onClick={() => update({ new: '1' }, false)}
              icon={<Plus className="size-4" aria-hidden="true" />}
            >
              Nueva actividad
            </Button>
          </>
        }
      />

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap gap-3">
          <label className="relative min-w-[14rem] flex-1">
            <span className="sr-only">Buscar actividades</span>
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-ink-3"
              aria-hidden="true"
            />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por nombre o descripción"
              className="pl-9"
              maxLength={200}
            />
          </label>
          <Select
            aria-label="Empresa"
            value={companyId}
            onChange={(e) => update({ company: e.target.value || null, page: null })}
            className="w-auto min-w-[12rem]"
          >
            <option value="">Todas las empresas</option>
            {companies.data?.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
                {c.status === 'archived' ? ' (archivada)' : ''}
              </option>
            ))}
          </Select>
        </div>
        <div role="group" aria-label="Filtrar por estado" className="flex flex-wrap gap-2">
          {TASK_STATUSES.map((status) => {
            const active = statuses.includes(status);
            return (
              <button
                key={status}
                type="button"
                aria-pressed={active}
                onClick={() => toggleStatus(status)}
                className={`touch-target h-8 rounded-full border px-3.5 text-[0.8125rem] font-medium transition-colors duration-120 ${
                  active
                    ? 'border-ink-2 bg-raised text-ink'
                    : 'border-line text-ink-2 hover:border-line-strong hover:text-ink'
                }`}
              >
                {STATUS_LABELS[status]}
              </button>
            );
          })}
          {filtered && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                update({ status: [], company: null, q: null, page: null });
              }}
              className="h-8 px-2 text-[0.8125rem] text-ink-3 underline-offset-4 hover:text-ink hover:underline"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      </div>

      {tasks.isError ? (
        <ErrorState message={errorMessage(tasks.error)} onRetry={() => void tasks.refetch()} />
      ) : !tasks.data ? (
        <div className="flex flex-col gap-2" role="status" aria-label="Cargando actividades">
          {Array.from({ length: 5 }, (_, i) => (
            <Skeleton key={i} className="h-14" />
          ))}
        </div>
      ) : tasks.data.items.length === 0 ? (
        page > 0 ? (
          <EmptyState
            title="Esta página no tiene actividades"
            action={<Button onClick={() => update({ page: null })}>Ir a la primera página</Button>}
          >
            La lista cambió o el enlace apunta más allá del final.
          </EmptyState>
        ) : filtered ? (
          <EmptyState title="Ninguna actividad coincide">Prueba con otros filtros o con otra búsqueda.</EmptyState>
        ) : (
          <EmptyState
            title="Aún no tienes actividades"
            action={
              <Button
                variant="primary"
                onClick={() => update({ new: '1' }, false)}
                icon={<Plus className="size-4" aria-hidden="true" />}
              >
                Crear la primera
              </Button>
            }
          >
            Una actividad agrupa las horas de un trabajo para una empresa: un diseño, un sprint, una consultoría.
          </EmptyState>
        )
      ) : (
        <>
          <TaskTable
            tasks={tasks.data.items}
            runningTaskId={running?.task.id}
            onOpen={(id) => update({ id }, false)}
            onStart={(id) => openStart({ taskId: id })}
          />
          {total > PAGE && (
            <nav aria-label="Paginación" className="flex items-center justify-between gap-3 text-[0.875rem] text-ink-2">
              <span className="tnum">
                {page * PAGE + 1}–{Math.min(total, (page + 1) * PAGE)} de {total}
              </span>
              <span className="flex gap-1">
                <IconButton
                  label="Página anterior"
                  disabled={page === 0}
                  onClick={() => update({ page: String(page - 1) })}
                >
                  <ChevronLeft className="size-4" aria-hidden="true" />
                </IconButton>
                <IconButton
                  label="Página siguiente"
                  disabled={(page + 1) * PAGE >= total}
                  onClick={() => update({ page: String(page + 1) })}
                >
                  <ChevronRight className="size-4" aria-hidden="true" />
                </IconButton>
              </span>
            </nav>
          )}
        </>
      )}

      {openId && <TaskDetail taskId={openId} onClose={() => update({ id: null })} />}
      {creating && (
        <TaskDialog
          defaultCompanyId={companyId || undefined}
          onClose={() => update({ new: null })}
          onSaved={(task) => update({ new: null, id: task.id })}
        />
      )}
      {logging && <EntryDialog onClose={() => update({ log: null })} />}
    </div>
  );
}

function TaskTable({
  tasks,
  runningTaskId,
  onOpen,
  onStart,
}: {
  tasks: Task[];
  runningTaskId?: string;
  onOpen: (id: string) => void;
  onStart: (id: string) => void;
}) {
  return (
    <>
      {/* Escritorio y tableta: tabla con reglas */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full table-fixed text-[0.9375rem]">
          <thead>
            <tr className="border-b border-line-strong text-left">
              <th scope="col" className="label-caps py-2.5 pr-4 text-ink-3">
                Actividad
              </th>
              <th scope="col" className="label-caps w-40 py-2.5 pr-4 text-ink-3">
                Estado
              </th>
              <th scope="col" className="label-caps w-32 py-2.5 pr-4 text-right text-ink-3">
                Horas
              </th>
              <th scope="col" className="label-caps w-40 py-2.5 pr-4 text-right text-ink-3">
                Importe
              </th>
              <th scope="col" className="label-caps w-28 py-2.5 pr-4 text-ink-3 max-lg:hidden">
                Límite
              </th>
              <th scope="col" className="w-28 py-2.5">
                <span className="sr-only">Cronómetro</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {tasks.map((task) => {
              const isRunning = task.id === runningTaskId;
              return (
                <tr
                  key={task.id}
                  className={`border-b border-line transition-colors duration-120 hover:bg-surface/60 ${task.status === 'cancelled' ? 'text-ink-3' : ''}`}
                >
                  <td className="py-3 pr-4">
                    <button
                      type="button"
                      onClick={() => onOpen(task.id)}
                      className="block max-w-full truncate text-left font-medium hover:underline"
                      title={task.title}
                    >
                      {task.title}
                    </button>
                    <CompanyName company={task.company} className="mt-0.5 text-[0.8125rem] text-ink-2" />
                  </td>
                  <td className="py-3 pr-4">
                    <StatusSelect task={task} />
                  </td>
                  <td className="py-3 pr-4 text-right tnum">{formatDuration(task.tracked_seconds)}</td>
                  <td className="py-3 pr-4 text-right font-medium tnum">
                    {formatMoney(task.amount, task.company.currency)}
                  </td>
                  <td className="py-3 pr-4 text-ink-2 tnum max-lg:hidden">
                    {task.due_date ? formatDate(task.due_date) : '—'}
                  </td>
                  <td className="py-3 text-right">
                    {isRunning ? (
                      <span className="label-caps inline-flex items-center gap-1.5 pr-2 text-brass-light">
                        <span className="size-1.5 rounded-full bg-brass" aria-hidden="true" /> En marcha
                      </span>
                    ) : (
                      <IconButton
                        label={`Iniciar cronómetro en ${task.title}`}
                        onClick={() => onStart(task.id)}
                        disabled={task.company.status === 'archived' || !!runningTaskId}
                      >
                        <Play className="size-4" aria-hidden="true" />
                      </IconButton>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Móvil: lista */}
      <ul className="divide-y divide-line border-y border-line md:hidden">
        {tasks.map((task) => (
          <li key={task.id} className="flex items-start gap-3 py-3">
            <div className="min-w-0 flex-1">
              <button
                type="button"
                onClick={() => onOpen(task.id)}
                className="block max-w-full truncate text-left font-medium"
              >
                {task.title}
              </button>
              <CompanyName company={task.company} className="mt-0.5 text-[0.8125rem] text-ink-2" />
              <div className="mt-2 flex flex-wrap items-center gap-3 text-[0.8125rem]">
                <StatusSelect task={task} />
                <span className="text-ink-2 tnum">{formatDuration(task.tracked_seconds)}</span>
                <span className="font-medium tnum">{formatMoney(task.amount, task.company.currency)}</span>
              </div>
            </div>
            {task.id !== runningTaskId && (
              <IconButton
                label={`Iniciar cronómetro en ${task.title}`}
                onClick={() => onStart(task.id)}
                disabled={task.company.status === 'archived' || !!runningTaskId}
                className="size-11"
              >
                <Play className="size-4" aria-hidden="true" />
              </IconButton>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
