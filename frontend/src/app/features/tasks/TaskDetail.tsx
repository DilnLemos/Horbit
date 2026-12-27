import { Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { errorMessage } from '../../api/client';
import { useDeleteEntry, useDeleteTask, useEntries, useTask } from '../../api/hooks';
import type { Task, TimeEntry } from '../../api/types';
import { formatDayMonth, formatDuration, formatMoney, formatTimeRange, formatWeekdayShort } from '../../lib/format';
import { localDate, todayIn } from '../../lib/zoned';
import { usePrefs } from '../../session';
import { Button, IconButton } from '../../ui/Button';
import { ConfirmDialog, Dialog } from '../../ui/Dialog';
import { CompanyName, ErrorState, Figure, PriorityMark, Skeleton } from '../../ui/misc';
import { useToast } from '../../ui/Toast';
import { EntryDialog } from '../entries/EntryDialog';
import { useTimerControls } from '../timer/TimerProvider';
import { StatusSelect } from './StatusSelect';
import { TaskDialog } from './TaskDialog';

/** Ficha de una actividad: totales del backend, registros de tiempo y acciones. */
export function TaskDetail({ taskId, onClose }: { taskId: string; onClose: () => void }) {
  const task = useTask(taskId);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const deleteTask = useDeleteTask();
  const toast = useToast();

  const t = task.data;
  return (
    <>
      <Dialog
        open
        onClose={onClose}
        variant="panel"
        title={t?.title ?? 'Actividad'}
        eyebrow={
          t ? (
            <div className="flex flex-col items-start gap-3">
              <StatusSelect task={t} />
              {t.priority && <PriorityMark priority={t.priority} full />}
            </div>
          ) : undefined
        }
        headerActions={
          t ? (
            <>
              <IconButton label="Editar actividad" onClick={() => setEditing(true)}>
                <Pencil className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
              </IconButton>
              <IconButton label="Eliminar actividad" onClick={() => setDeleting(true)}>
                <Trash2 className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
              </IconButton>
            </>
          ) : undefined
        }
        description={
          t ? <CompanyName company={t.company} className="text-[0.9375rem] font-medium text-ink" /> : undefined
        }
      >
        {task.isError ? (
          <ErrorState message={errorMessage(task.error)} onRetry={() => void task.refetch()} />
        ) : !t ? (
          <Skeleton className="h-60" />
        ) : (
          <TaskBody task={t} />
        )}
      </Dialog>
      {editing && t && <TaskDialog task={t} onClose={() => setEditing(false)} />}
      <ConfirmDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        title="¿Eliminar la actividad?"
        message={
          t && t.entries_count > 0
            ? `${t.entries_count === 1 ? 'También se eliminará su registro de tiempo' : `También se eliminarán sus ${t.entries_count} registros de tiempo`} (${formatDuration(t.tracked_seconds)}). Esta acción no se puede deshacer.`
            : 'Esta acción no se puede deshacer.'
        }
        confirmLabel="Eliminar"
        loading={deleteTask.isPending}
        error={deleteTask.error ? errorMessage(deleteTask.error) : null}
        onConfirm={() =>
          deleteTask.mutate(taskId, {
            onSuccess: () => {
              toast('Actividad eliminada.');
              setDeleting(false);
              onClose();
            },
          })
        }
      />
    </>
  );
}

function dueNote(due: string, today: string): string {
  const days = Math.round((Date.parse(`${due}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  if (days === 0) return 'Vence hoy';
  if (days === 1) return 'Mañana';
  if (days > 0) return `En ${days} días`;
  return days === -1 ? 'Venció ayer' : `Venció hace ${-days} días`;
}

function TaskBody({ task }: { task: Task }) {
  const { openStart, running } = useTimerControls();
  const { tz } = usePrefs();
  const [logging, setLogging] = useState(false);
  const isRunning = running?.task.id === task.id;
  const currency = task.company.currency;

  return (
    <div className="flex flex-col gap-6">
      {task.description && <p className="-mt-2 whitespace-pre-line text-ink-2">{task.description}</p>}

      <dl className="grid grid-cols-2 gap-3">
        <Stat
          label="Horas"
          value={formatDuration(task.tracked_seconds)}
          hint={`${task.entries_count} ${task.entries_count === 1 ? 'registro' : 'registros'}`}
        />
        <Stat label="Importe" value={formatMoney(task.amount, currency)} hint={currency} dark />
        <Stat
          label="Tarifa"
          value={`${formatMoney(task.effective_hourly_rate, currency)} / h`}
          hint={task.hourly_rate ? 'De la actividad' : 'De la empresa'}
        />
        <Stat
          label="Fecha límite"
          value={task.due_date ? `${formatDayMonth(task.due_date)} ${task.due_date.slice(0, 4)}` : 'Sin fecha'}
          hint={task.due_date ? dueNote(task.due_date, todayIn(tz)) : ' '}
        />
      </dl>

      <div className="grid grid-cols-2 gap-3">
        <Button
          variant="primary"
          disabled={isRunning || task.company.status === 'archived'}
          icon={<Play className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />}
          onClick={() => openStart({ taskId: task.id })}
        >
          {isRunning ? 'En marcha' : 'Iniciar cronómetro'}
        </Button>
        <Button
          icon={<Plus className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />}
          onClick={() => setLogging(true)}
          disabled={task.company.status === 'archived'}
        >
          Registrar horas
        </Button>
      </div>

      <TaskEntries task={task} />
      {logging && <EntryDialog defaults={{ taskId: task.id }} onClose={() => setLogging(false)} />}
    </div>
  );
}

function Stat({ label, value, hint, dark = false }: { label: string; value: string; hint?: string; dark?: boolean }) {
  return (
    <div className={`rounded-[18px] px-4 pt-4 pb-3 ${dark ? 'space bg-[#0d0d12]' : 'bg-ground'}`}>
      <dt className="text-[0.8125rem] font-medium text-ink-2">{label}</dt>
      <dd className="mt-1">
        <Figure value={value} className="text-[2.25rem]" />
      </dd>
      {hint && <dd className="mt-1 text-[0.75rem] text-ink-3">{hint}</dd>}
    </div>
  );
}

const ENTRIES_LIMIT = 500;

function TaskEntries({ task }: { task: Task }) {
  const { tz, timeFormat } = usePrefs();
  const entries = useEntries({ task_id: task.id, limit: ENTRIES_LIMIT });
  const [editing, setEditing] = useState<TimeEntry | null>(null);
  const [deleting, setDeleting] = useState<TimeEntry | null>(null);
  const del = useDeleteEntry();
  const toast = useToast();

  return (
    <section aria-labelledby="entries-title">
      <div className="mb-1 flex items-baseline justify-between gap-3 border-b border-line pb-3">
        <h3 id="entries-title" className="text-[1.0625rem] font-semibold">
          Registros
        </h3>
        <span className="text-[0.8125rem] text-ink-2 tnum">
          {task.entries_count} · {formatDuration(task.tracked_seconds)}
        </span>
      </div>
      {entries.isError ? (
        <ErrorState message={errorMessage(entries.error)} onRetry={() => void entries.refetch()} />
      ) : !entries.data ? (
        <Skeleton className="h-24" />
      ) : entries.data.length === 0 ? (
        <p className="mt-3 rounded-[16px] border-[1.5px] border-dashed border-line-strong px-4 py-6 text-center text-ink-2">
          Aún no hay horas registradas en esta actividad.
        </p>
      ) : (
        <>
          <ul className="divide-y divide-line">
            {entries.data.map((entry) => {
              const day = localDate(entry.started_at, tz);
              return (
                <li
                  key={entry.id}
                  className="grid grid-cols-[6.5rem_minmax(0,1fr)_auto_auto] items-center gap-x-3 py-3"
                >
                  <span className="text-[0.875rem] tnum">
                    <span className="block font-medium capitalize">
                      {formatWeekdayShort(day).replace('.', '')} {formatDayMonth(day)}
                    </span>
                    <span className="block text-[0.75rem] text-ink-2">
                      {formatTimeRange(entry.started_at, entry.ended_at, tz, timeFormat)}
                    </span>
                  </span>
                  <span className="min-w-0 text-[0.8125rem] text-ink-2">
                    <span className="line-clamp-2" title={entry.notes ?? undefined}>
                      {entry.notes ?? (entry.billable ? '' : 'No facturable')}
                    </span>
                    {entry.notes && !entry.billable && <span className="block text-ink-3">No facturable</span>}
                  </span>
                  <span className="text-right text-[0.9375rem] font-semibold whitespace-nowrap tnum">
                    {entry.duration_seconds !== null ? formatDuration(entry.duration_seconds) : 'En curso'}
                    {entry.amount !== null && entry.billable && (
                      <span className="block text-[0.75rem] font-normal text-ink-3">
                        {formatMoney(entry.amount, entry.company.currency)}
                      </span>
                    )}
                  </span>
                  <span className="flex whitespace-nowrap">
                    {entry.ended_at && (
                      <>
                        <IconButton label="Editar registro" onClick={() => setEditing(entry)}>
                          <Pencil className="size-4" strokeWidth={1.75} aria-hidden="true" />
                        </IconButton>
                        <IconButton label="Eliminar registro" onClick={() => setDeleting(entry)}>
                          <Trash2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
                        </IconButton>
                      </>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
          {entries.data.length >= ENTRIES_LIMIT && (
            <p className="mt-2 text-[0.8125rem] text-ink-3">
              Se muestran los {ENTRIES_LIMIT} registros más recientes. El reporte de la empresa los incluye todos.
            </p>
          )}
        </>
      )}
      {editing && <EntryDialog entry={editing} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={!!deleting}
        onClose={() => setDeleting(null)}
        title="¿Eliminar el registro?"
        message={
          deleting?.duration_seconds
            ? `Se eliminarán ${formatDuration(deleting.duration_seconds)} de esta actividad.`
            : ''
        }
        confirmLabel="Eliminar"
        loading={del.isPending}
        error={del.error ? errorMessage(del.error) : null}
        onConfirm={() =>
          deleting &&
          del.mutate(deleting.id, {
            onSuccess: () => {
              toast('Registro eliminado.');
              setDeleting(null);
            },
          })
        }
      />
    </section>
  );
}
