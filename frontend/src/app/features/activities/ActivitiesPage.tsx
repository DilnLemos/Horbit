import {
  Building2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  CircleDashed,
  Clock,
  ListChecks,
  Play,
  Plus,
  Search,
  Square,
} from 'lucide-react';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';

import { errorMessage } from '../../api/client';
import { useCompanies, useTasks } from '../../api/hooks';
import { isClosed, TASK_STATUSES, type Task, type TaskStatus } from '../../api/types';
import { formatDayMonth, formatDuration, formatMoney, formatTimer } from '../../lib/format';
import { useDocumentTitle } from '../../lib/forms';
import { useDebounced } from '../../lib/useDebounced';
import { Button, IconButton } from '../../ui/Button';
import { Input } from '../../ui/Field';
import { Picker } from '../../ui/Picker';
import { Select } from '../../ui/Select';
import { CompanyName, EmptyState, ErrorState, PageHeader, PriorityMark, Skeleton } from '../../ui/misc';
import { CompanySelect } from '../companies/CompanySelect';
import { EntryDialog } from '../entries/EntryDialog';
import { STATUS_OPTIONS } from '../tasks/options';
import { StatusSelect } from '../tasks/StatusSelect';
import { TaskDetail } from '../tasks/TaskDetail';
import { TaskDialog } from '../tasks/TaskDialog';
import { useTimerControls, useTimerElapsed } from '../timer/TimerProvider';
import { useReorder } from './MoveControl';

const PAGE = 50;

export default function ActivitiesPage() {
  useDocumentTitle('Actividades');
  const [params, setParams] = useSearchParams();
  // Un solo estado; de una dirección con varios manda el primero válido.
  const status = params.getAll('status').find((s): s is TaskStatus => (TASK_STATUSES as string[]).includes(s)) ?? '';
  const companyId = params.get('company') ?? '';
  const page = Math.max(0, Number(params.get('page') ?? 0) || 0);
  const [query, setQuery] = useState(params.get('q') ?? '');
  const debouncedQuery = useDebounced(query.trim(), 300);

  const update = (patch: Record<string, string | null>, replace = true) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(patch)) {
      next.delete(key);
      if (value) next.set(key, value);
    }
    setParams(next, { replace });
  };

  useEffect(() => {
    if ((params.get('q') ?? '') !== debouncedQuery) update({ q: debouncedQuery || null, page: null });
  }, [debouncedQuery]);

  const companies = useCompanies('all');
  const filters = {
    company_id: companyId || undefined,
    status: status ? [status] : undefined,
    q: debouncedQuery || undefined,
  };
  const tasks = useTasks({ ...filters, limit: PAGE, offset: page * PAGE });
  const { openStart, running, stop, stopping } = useTimerControls();

  const openId = params.get('id');
  const creating = params.get('new') === '1';
  const logging = params.get('log') === '1';
  const filtered = !!status || !!companyId || !!debouncedQuery;
  const total = tasks.data?.total ?? 0;

  const reorder = useReorder({
    items: tasks.data?.items ?? [],
    offset: page * PAGE,
    total,
    pageSize: PAGE,
    filters,
    stale: tasks.isPlaceholderData,
  });

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Actividades"
        subtitle="Lo que haces para cada empresa, con sus horas e importe."
        compact
        actions={
          <>
            <Button
              onClick={() => update({ log: '1' }, false)}
              className="max-sm:hidden"
              icon={<Plus className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />}
            >
              Registrar horas
            </Button>
            <Button
              variant="primary"
              onClick={() => update({ new: '1' }, false)}
              className="max-sm:hidden"
              icon={<Plus className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />}
            >
              Nueva actividad
            </Button>
            <AddMenu onCreate={() => update({ new: '1' }, false)} onLog={() => update({ log: '1' }, false)} />
          </>
        }
      />

      <div className="flex flex-col items-start gap-2">
        <div className="flex w-full flex-wrap gap-3">
          <label className="relative min-w-[14rem] basis-full lg:flex-1 lg:basis-0">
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
          <span className="flex w-full sm:w-auto sm:flex-1 lg:w-56 lg:flex-none">
            <Select
              aria-label="Filtrar por estado"
              value={status}
              onChange={(value) => update({ status: value || null, page: null })}
              options={[
                {
                  value: '',
                  label: 'Todos los estados',
                  icon: <CircleDashed className="size-4 shrink-0" aria-hidden="true" />,
                },
                ...STATUS_OPTIONS,
              ]}
              width={240}
              className="rounded-full text-[0.875rem]"
            />
          </span>
          <span className="flex w-full sm:w-auto sm:flex-1 lg:w-60 lg:flex-none">
            <CompanySelect
              aria-label="Empresa"
              companies={companies.data ?? []}
              emptyOption={{
                value: '',
                label: 'Todas las empresas',
                icon: <Building2 className="size-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />,
              }}
              value={companyId}
              onChange={(value) => update({ company: value || null, page: null })}
              className="rounded-full text-[0.875rem]"
            />
          </span>
        </div>
        {filtered && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              update({ status: null, company: null, q: null, page: null });
            }}
            className="touch-target h-9 px-2 text-[0.8125rem] font-medium underline underline-offset-4 hover:text-ink-2"
          >
            Limpiar filtros
          </button>
        )}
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
          <div ref={reorder.listRef} tabIndex={-1} role="group" aria-label="Lista de actividades" className="relative">
            <TaskTable
              tasks={tasks.data.items}
              runningTaskId={running?.task.id}
              onOpen={(id) => update({ id }, false)}
              onStart={(id) => openStart({ taskId: id })}
              onStop={stop}
              stopping={stopping}
              separate={!status}
              moveControl={reorder.control}
            />
            {reorder.marks}
          </div>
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

      {reorder.overlays}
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

/** En móvil, un solo «+» con las dos acciones de la cabecera. */
function AddMenu({ onCreate, onLog }: { onCreate: () => void; onLog: () => void }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <span className="sm:hidden">
      <button
        ref={trigger}
        type="button"
        aria-label="Crear o registrar"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
        className="grid size-11 cursor-pointer place-items-center rounded-full bg-action text-on-action"
      >
        <Plus className="size-5" strokeWidth={1.75} aria-hidden="true" />
      </button>
      <Picker open={open} onClose={() => setOpen(false)} anchor={trigger} width={248} dialog label="Crear o registrar">
        {[
          { label: 'Nueva actividad', Icon: ListChecks, run: onCreate },
          { label: 'Registrar horas', Icon: Clock, run: onLog },
        ].map(({ label, Icon, run }, i) => (
          <button
            key={label}
            type="button"
            data-autofocus={i === 0 || undefined}
            onClick={() => {
              setOpen(false);
              run();
            }}
            className="picker-option w-full"
          >
            <Icon className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
            {label}
          </button>
        ))}
      </Picker>
    </span>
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

const SEPARATOR = (
  <span className="flex items-center gap-4 text-[0.8125rem] font-medium text-ink-2 after:h-px after:flex-1 after:bg-line">
    Entregadas y canceladas
  </span>
);

/** Filas «billete»: cada actividad es una tarjeta blanca dentro de la tabla. */
function TaskTable({
  tasks,
  runningTaskId,
  onOpen,
  onStart,
  onStop,
  stopping,
  separate,
  moveControl,
}: {
  tasks: Task[];
  runningTaskId?: string;
  onOpen: (id: string) => void;
  onStart: (id: string) => void;
  onStop: () => void;
  stopping: boolean;
  /** Muestra el separador antes de las entregadas y canceladas. */
  separate: boolean;
  moveControl: (task: Task) => ReactNode;
}) {
  const cell = 'bg-surface py-3.5 transition-colors duration-120 group-hover:bg-paper-0';
  // Sin `priority` en la respuesta (backend anterior) no hay prioridad ni orden manual.
  const ranked = tasks.some((t) => t.priority);
  // Solo ante el bloque final de cerradas: nunca deja abiertas debajo (backend anterior, recarga en curso).
  const firstClosed = separate && ranked ? tasks[tasks.findLastIndex((t) => !isClosed(t.status)) + 1]?.id : undefined;
  return (
    <>
      {/* Escritorio: tabla con filas-tarjeta */}
      <div className="-mt-2 hidden overflow-x-auto lg:block">
        <table className="w-full table-fixed border-separate border-spacing-y-2 text-[0.9375rem]">
          <thead>
            <tr className="text-left text-[0.75rem] font-medium text-ink-2">
              {ranked && (
                <>
                  <th scope="col" className="w-14 py-2">
                    <span className="sr-only">Orden</span>
                  </th>
                  <th scope="col" className="w-[4.5rem] py-2 font-medium">
                    Prioridad
                  </th>
                </>
              )}
              <th scope="col" className={`w-42 py-2 font-medium ${ranked ? '' : 'pl-4'}`}>
                Estado
              </th>
              <th scope="col" className="py-2 pr-4 font-medium">
                Actividad
              </th>
              <th scope="col" className="w-24 py-2 pr-2 font-medium">
                Fecha límite
              </th>
              <th scope="col" className="w-24 py-2 pr-2 text-right font-medium">
                Horas
              </th>
              <th scope="col" className="w-28 py-2 pr-2 text-right font-medium">
                Importe
              </th>
              <th scope="col" className="w-16 py-2">
                <span className="sr-only">Cronómetro</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {tasks.map((task) => {
              const isRunning = task.id === runningTaskId;
              const closed = isClosed(task.status);
              const ring = isRunning
                ? 'shadow-[inset_0_1.5px_0_var(--color-solar),inset_0_-1.5px_0_var(--color-solar)]'
                : '';
              return (
                <Fragment key={task.id}>
                  {task.id === firstClosed && (
                    <tr>
                      <th scope="colgroup" colSpan={ranked ? 8 : 6} className="pt-3 pr-1.5 pb-1 pl-1.5 text-left">
                        {SEPARATOR}
                      </th>
                    </tr>
                  )}
                  <tr
                    data-row={ranked && !closed ? '' : undefined}
                    className={`group ${task.status === 'cancelled' ? 'text-ink-3' : ''} [&>td:first-child]:rounded-l-[16px] [&>td:last-child]:rounded-r-[16px] ${
                      isRunning
                        ? '[&>td:first-child]:shadow-[inset_1.5px_0_0_var(--color-solar),inset_0_1.5px_0_var(--color-solar),inset_0_-1.5px_0_var(--color-solar)] [&>td:last-child]:shadow-[inset_-1.5px_0_0_var(--color-solar),inset_0_1.5px_0_var(--color-solar),inset_0_-1.5px_0_var(--color-solar)]'
                        : ''
                    }`}
                  >
                    {ranked && (
                      <>
                        <td className={`${cell} ${ring} pl-1.5`}>{!closed && moveControl(task)}</td>
                        <td className={`${cell} ${ring}`}>
                          {task.priority && <PriorityMark priority={task.priority} />}
                        </td>
                      </>
                    )}
                    <td className={`${cell} ${ring} ${ranked ? '' : 'pl-4'}`}>
                      <StatusSelect task={task} />
                    </td>
                    <td className={`${cell} ${ring} pr-4`}>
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
                    <td className={`${cell} ${ring} pr-2`}>
                      <DueDate date={task.due_date} />
                    </td>
                    <td className={`${cell} ${ring} pr-2 text-right tnum`}>
                      {isRunning ? (
                        <RunningTime />
                      ) : (
                        <span className="font-medium">{formatDuration(task.tracked_seconds)}</span>
                      )}
                    </td>
                    <td className={`${cell} ${ring} pr-2 text-right font-medium tnum`}>
                      {formatMoney(task.amount, task.company.currency)}
                    </td>
                    <td className={`${cell} ${ring} pr-3 text-right`}>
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
                </Fragment>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Móvil y tableta: tarjetas */}
      <ul className="flex flex-col gap-2.5 lg:hidden">
        {tasks.map((task) => {
          const isRunning = task.id === runningTaskId;
          const closed = isClosed(task.status);
          return (
            <Fragment key={task.id}>
              {task.id === firstClosed && <li className="px-1 pt-2">{SEPARATOR}</li>}
              <li
                data-row={ranked && !closed ? '' : undefined}
                className={`flex gap-2 rounded-[20px] border-[1.5px] bg-surface p-4 ${isRunning ? 'border-solar' : 'border-transparent'} ${task.status === 'cancelled' ? 'text-ink-3' : ''}`}
              >
                {ranked && !closed && <div className="-mt-2 -ml-2.5">{moveControl(task)}</div>}
                <div className="min-w-0 flex-1">
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1">
                      {task.priority && <PriorityMark priority={task.priority} full />}
                      <button
                        type="button"
                        onClick={() => onOpen(task.id)}
                        // El área táctil de 44 px crece sin separar el título de la prioridad.
                        className="relative block min-h-6 max-w-full text-left text-[0.9375rem] leading-snug font-medium wrap-anywhere after:absolute after:inset-x-0 after:-inset-y-2.5"
                      >
                        {task.title}
                      </button>
                    </div>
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
                    <span className="flex min-w-0 items-center gap-1.5 text-[0.8125rem] text-ink-2">
                      <CompanyName company={task.company} />
                      <span className="whitespace-nowrap tnum">
                        · {task.due_date ? formatDayMonth(task.due_date) : 'Sin fecha'}
                      </span>
                    </span>
                    {isRunning ? (
                      <RunningTime />
                    ) : (
                      <span className="text-[0.9375rem] font-semibold tnum">
                        {formatDuration(task.tracked_seconds)}
                      </span>
                    )}
                  </div>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                    <StatusSelect task={task} />
                    <span className="text-[0.8125rem] font-medium tnum">
                      {formatMoney(task.amount, task.company.currency)}
                    </span>
                  </div>
                </div>
              </li>
            </Fragment>
          );
        })}
      </ul>
    </>
  );
}
