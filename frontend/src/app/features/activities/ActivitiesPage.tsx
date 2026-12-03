import { Building2, CalendarDays, ChevronLeft, ChevronRight, Play, Plus, Search, Square } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router';

import { errorMessage } from '../../api/client';
import { useCompanies, useTasks } from '../../api/hooks';
import { TASK_STATUSES, type Task, type TaskStatus } from '../../api/types';
import { formatDayMonth, formatDuration, formatMoney, formatTimer, STATUS_LABELS } from '../../lib/format';
import { useDocumentTitle } from '../../lib/forms';
import { useDebounced } from '../../lib/useDebounced';
import { Button, IconButton } from '../../ui/Button';
import { Input, Select } from '../../ui/Field';
import { CompanyName, EmptyState, ErrorState, PageHeader, Skeleton } from '../../ui/misc';
import { EntryDialog } from '../entries/EntryDialog';
import { StatusSelect } from '../tasks/StatusSelect';
import { TaskDetail } from '../tasks/TaskDetail';
import { TaskDialog } from '../tasks/TaskDialog';
import { useTimerControls, useTimerElapsed } from '../timer/TimerProvider';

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
  const { openStart, running, stop, stopping } = useTimerControls();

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
            <Button
              onClick={() => update({ log: '1' }, false)}
              icon={<Plus className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />}
            >
              Registrar horas
            </Button>
            <Button
              variant="primary"
              onClick={() => update({ new: '1' }, false)}
              icon={<Plus className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />}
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
              className="pointer-events-none absolute top-1/2 left-5 size-[18px] -translate-y-1/2 text-ink-2"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por nombre o descripción"
              className="rounded-full pl-12"
              maxLength={200}
            />
          </label>
          <label className="relative w-full sm:w-auto">
            <span className="sr-only">Empresa</span>
            <Building2
              className="pointer-events-none absolute top-1/2 left-4 size-[18px] -translate-y-1/2 text-ink"
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <Select
              aria-label="Empresa"
              value={companyId}
              onChange={(e) => update({ company: e.target.value || null, page: null })}
              className="min-w-[15rem] rounded-full pl-11 text-[0.875rem]"
            >
              <option value="">Todas las empresas</option>
              {companies.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                  {c.status === 'archived' ? ' (archivada)' : ''}
                </option>
              ))}
            </Select>
          </label>
        </div>
        <div role="group" aria-label="Filtrar por estado" className="flex flex-wrap items-center gap-2">
          <span className="mr-2 text-[0.8125rem] text-ink-2" aria-hidden="true">
            Estado
          </span>
          {TASK_STATUSES.map((status) => {
            const active = statuses.includes(status);
            return (
              <button
                key={status}
                type="button"
                aria-pressed={active}
                onClick={() => toggleStatus(status)}
                className={`touch-target inline-flex h-9 items-center gap-2 rounded-full border-[1.5px] px-4 text-[0.8125rem] font-medium transition-colors duration-120 ${
                  active ? 'border-ink bg-action text-on-action' : 'border-ink bg-surface text-ink hover:bg-sunken'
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
              className="h-9 px-2 text-[0.8125rem] font-medium underline underline-offset-4 hover:text-ink-2"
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
            <Skeleton key={i} className="h-[68px] rounded-[16px]" />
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
            onStop={stop}
            stopping={stopping}
          />
          {total > PAGE && (
            <nav aria-label="Paginación" className="flex items-center justify-between gap-3 text-[0.875rem] text-ink-2">
              <span className="tnum">
                Mostrando {page * PAGE + 1}–{Math.min(total, (page + 1) * PAGE)} de {total} actividades
              </span>
              <span className="flex items-center gap-2">
                <IconButton
                  label="Página anterior"
                  outlined
                  className="size-11"
                  disabled={page === 0}
                  onClick={() => update({ page: String(page - 1) })}
                >
                  <ChevronLeft className="size-5" strokeWidth={1.75} aria-hidden="true" />
                </IconButton>
                <span className="font-medium text-ink tnum">
                  Página {page + 1} de {Math.ceil(total / PAGE)}
                </span>
                <IconButton
                  label="Página siguiente"
                  outlined
                  className="size-11"
                  disabled={(page + 1) * PAGE >= total}
                  onClick={() => update({ page: String(page + 1) })}
                >
                  <ChevronRight className="size-5" strokeWidth={1.75} aria-hidden="true" />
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

function RunningTime() {
  const elapsed = useTimerElapsed();
  return (
    <span className="inline-flex items-center gap-2 font-semibold text-solar-text tnum" role="timer">
      <span
        className="size-2 rounded-full bg-solar motion-safe:animate-[pulse-dot_2s_var(--ease-in-out)_infinite]"
        aria-hidden="true"
      />
      {formatTimer(elapsed)}
    </span>
  );
}

function TimerAction({
  task,
  isRunning,
  anyRunning,
  onStart,
  onStop,
  stopping,
}: {
  task: Task;
  isRunning: boolean;
  anyRunning: boolean;
  onStart: (id: string) => void;
  onStop: () => void;
  stopping: boolean;
}) {
  if (isRunning) {
    return (
      <IconButton
        label={`Detener y guardar ${task.title}`}
        onClick={onStop}
        disabled={stopping}
        className="size-11 bg-action text-on-action hover:bg-action-hover"
      >
        <Square className="size-4" strokeWidth={2} aria-hidden="true" />
      </IconButton>
    );
  }
  return (
    <IconButton
      label={`Iniciar cronómetro en ${task.title}`}
      onClick={() => onStart(task.id)}
      disabled={task.company.status === 'archived' || anyRunning}
      className="size-11 border-[1.5px] border-transparent hover:border-ink hover:bg-surface"
    >
      <Play className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
    </IconButton>
  );
}

function DueDate({ date }: { date: string | null }) {
  return (
    <span className="inline-flex items-center gap-2 text-[0.8125rem] text-ink-2 tnum">
      <CalendarDays className="size-4 text-ink-3" strokeWidth={1.75} aria-hidden="true" />
      {date ? formatDayMonth(date) : 'Sin fecha'}
    </span>
  );
}

/** Filas «billete»: cada actividad es una tarjeta blanca dentro de la tabla. */
function TaskTable({
  tasks,
  runningTaskId,
  onOpen,
  onStart,
  onStop,
  stopping,
}: {
  tasks: Task[];
  runningTaskId?: string;
  onOpen: (id: string) => void;
  onStart: (id: string) => void;
  onStop: () => void;
  stopping: boolean;
}) {
  const cell = 'bg-surface py-3.5 transition-colors duration-120 group-hover:bg-paper-0';
  return (
    <>
      {/* Escritorio y tableta: tabla con filas-tarjeta */}
      <div className="-mt-2 hidden overflow-x-auto md:block">
        <table className="w-full table-fixed border-separate border-spacing-y-2 text-[0.9375rem]">
          <thead>
            <tr className="text-left text-[0.75rem] font-medium text-ink-2">
              <th scope="col" className="w-48 px-4 py-2 font-medium">
                Estado
              </th>
              <th scope="col" className="py-2 pr-4 font-medium">
                Actividad
              </th>
              <th scope="col" className="w-32 py-2 pr-4 font-medium max-lg:hidden">
                Fecha límite
              </th>
              <th scope="col" className="w-32 py-2 pr-4 text-right font-medium">
                Horas
              </th>
              <th scope="col" className="w-36 py-2 pr-4 text-right font-medium">
                Importe
              </th>
              <th scope="col" className="w-20 py-2">
                <span className="sr-only">Cronómetro</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {tasks.map((task) => {
              const isRunning = task.id === runningTaskId;
              return (
                <tr key={task.id} className={`group ${task.status === 'cancelled' ? 'text-ink-3' : ''}`}>
                  <td
                    className={`${cell} rounded-l-[16px] px-4 ${isRunning ? 'shadow-[inset_1.5px_0_0_var(--color-solar),inset_0_1.5px_0_var(--color-solar),inset_0_-1.5px_0_var(--color-solar)]' : ''}`}
                  >
                    <StatusSelect task={task} />
                  </td>
                  <td
                    className={`${cell} pr-4 ${isRunning ? 'shadow-[inset_0_1.5px_0_var(--color-solar),inset_0_-1.5px_0_var(--color-solar)]' : ''}`}
                  >
                    <button
                      type="button"
                      onClick={() => onOpen(task.id)}
                      className="block max-w-full truncate text-left font-medium hover:underline"
                      title={task.title}
                    >
                      {task.title}
                    </button>
                    <CompanyName company={task.company} className="mt-1 text-[0.8125rem] text-ink-2" />
                  </td>
                  <td
                    className={`${cell} pr-4 max-lg:hidden ${isRunning ? 'shadow-[inset_0_1.5px_0_var(--color-solar),inset_0_-1.5px_0_var(--color-solar)]' : ''}`}
                  >
                    <DueDate date={task.due_date} />
                  </td>
                  <td
                    className={`${cell} pr-4 text-right tnum ${isRunning ? 'shadow-[inset_0_1.5px_0_var(--color-solar),inset_0_-1.5px_0_var(--color-solar)]' : ''}`}
                  >
                    {isRunning ? (
                      <RunningTime />
                    ) : (
                      <span className="font-medium">{formatDuration(task.tracked_seconds)}</span>
                    )}
                  </td>
                  <td
                    className={`${cell} pr-4 text-right font-medium tnum ${isRunning ? 'shadow-[inset_0_1.5px_0_var(--color-solar),inset_0_-1.5px_0_var(--color-solar)]' : ''}`}
                  >
                    {formatMoney(task.amount, task.company.currency)}
                  </td>
                  <td
                    className={`${cell} rounded-r-[16px] pr-3 text-right ${isRunning ? 'shadow-[inset_-1.5px_0_0_var(--color-solar),inset_0_1.5px_0_var(--color-solar),inset_0_-1.5px_0_var(--color-solar)]' : ''}`}
                  >
                    <TimerAction
                      task={task}
                      isRunning={isRunning}
                      anyRunning={!!runningTaskId}
                      onStart={onStart}
                      onStop={onStop}
                      stopping={stopping}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Móvil: tarjetas */}
      <ul className="flex flex-col gap-2.5 md:hidden">
        {tasks.map((task) => {
          const isRunning = task.id === runningTaskId;
          return (
            <li
              key={task.id}
              className={`rounded-[20px] border-[1.5px] bg-surface p-4 ${isRunning ? 'border-solar' : 'border-transparent'}`}
            >
              <div className="flex items-start gap-3">
                <button
                  type="button"
                  onClick={() => onOpen(task.id)}
                  className="touch-target min-w-0 flex-1 text-left text-[0.9375rem] leading-snug font-medium"
                >
                  {task.title}
                </button>
                <TimerAction
                  task={task}
                  isRunning={isRunning}
                  anyRunning={!!runningTaskId}
                  onStart={onStart}
                  onStop={onStop}
                  stopping={stopping}
                />
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                <CompanyName company={task.company} className="text-[0.8125rem] text-ink-2" />
                {isRunning ? (
                  <RunningTime />
                ) : (
                  <span className="text-[0.9375rem] font-semibold tnum">{formatDuration(task.tracked_seconds)}</span>
                )}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-3">
                <StatusSelect task={task} />
                <DueDate date={task.due_date} />
                <span className="ml-auto text-[0.8125rem] font-medium tnum">
                  {formatMoney(task.amount, task.company.currency)}
                </span>
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
