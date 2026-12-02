import { Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { errorMessage } from '../../api/client';
import { useDeleteEntry, useDeleteTask, useEntries, useTask } from '../../api/hooks';
import type { Task, TimeEntry } from '../../api/types';
import { formatClock, formatDate, formatDuration, formatMoney, formatTimeRange } from '../../lib/format';
import { localDate } from '../../lib/zoned';
import { usePrefs } from '../../session';
import { Button, IconButton } from '../../ui/Button';
import { ConfirmDialog, Dialog } from '../../ui/Dialog';
import { CompanyName, ErrorState, Skeleton } from '../../ui/misc';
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
        title={t?.title ?? 'Actividad'}
        size="lg"
        description={t ? <CompanyName company={t.company} /> : undefined}
      >
        {task.isError ? (
          <ErrorState message={errorMessage(task.error)} onRetry={() => void task.refetch()} />
        ) : !t ? (
          <Skeleton className="h-60" />
        ) : (
          <TaskBody task={t} onEdit={() => setEditing(true)} onDelete={() => setDeleting(true)} />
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

function TaskBody({ task, onEdit, onDelete }: { task: Task; onEdit: () => void; onDelete: () => void }) {
  const { openStart, running } = useTimerControls();
  const [logging, setLogging] = useState(false);
  const isRunning = running?.task.id === task.id;
  const currency = task.company.currency;

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-2">
        <StatusSelect task={task} />
        <span className="flex-1" />
        <Button size="sm" variant="ghost" icon={<Pencil className="size-3.5" aria-hidden="true" />} onClick={onEdit}>
          Editar
        </Button>
        <Button size="sm" variant="ghost" icon={<Trash2 className="size-3.5" aria-hidden="true" />} onClick={onDelete}>
          Eliminar
        </Button>
      </div>

      <dl className="grid grid-cols-2 border-y border-line sm:grid-cols-4">
        <Stat label="Horas" value={formatDuration(task.tracked_seconds)} />
        <Stat label="Importe" value={formatMoney(task.amount, currency)} brass />
        <Stat
          label="Tarifa"
          value={`${formatMoney(task.effective_hourly_rate, currency)}/h`}
          hint={task.hourly_rate ? 'De la actividad' : 'De la empresa'}
        />
        <Stat label="Fecha límite" value={task.due_date ? formatDate(task.due_date) : 'Sin fecha'} />
      </dl>

      {task.description && <p className="whitespace-pre-line text-ink-2">{task.description}</p>}

      <div className="flex flex-wrap gap-2">
        <Button
          variant="primary"
          size="sm"
          disabled={isRunning || task.company.status === 'archived'}
          icon={<Play className="size-3.5" aria-hidden="true" />}
          onClick={() => openStart({ taskId: task.id })}
        >
          {isRunning ? 'Cronómetro en marcha' : 'Iniciar cronómetro'}
        </Button>
        <Button
          size="sm"
          icon={<Plus className="size-3.5" aria-hidden="true" />}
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

function Stat({ label, value, hint, brass = false }: { label: string; value: string; hint?: string; brass?: boolean }) {
  return (
    <div className="border-line py-3 pr-3 [&:nth-child(n+2)]:sm:border-l [&:nth-child(n+2)]:sm:pl-4 [&:nth-child(even)]:max-sm:border-l [&:nth-child(even)]:max-sm:pl-4">
      <dt className={`label-caps ${brass ? 'text-brass' : 'text-ink-3'}`}>{label}</dt>
      <dd className={`mt-1.5 font-semibold tnum ${brass ? 'text-brass-light' : ''}`}>{value}</dd>
      {hint && <dd className="text-[0.75rem] text-ink-3">{hint}</dd>}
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
      <h3 id="entries-title" className="label-caps mb-2 text-ink-2">
        Registros de tiempo
      </h3>
      {entries.isError ? (
        <ErrorState message={errorMessage(entries.error)} onRetry={() => void entries.refetch()} />
      ) : !entries.data ? (
        <Skeleton className="h-24" />
      ) : entries.data.length === 0 ? (
        <p className="rounded-lg border border-dashed border-line-strong px-4 py-5 text-center text-ink-3">
          Aún no hay horas registradas en esta actividad.
        </p>
      ) : (
        <div className="-mx-1 overflow-x-auto">
          <table className="w-full min-w-[560px] text-[0.875rem]">
            <thead>
              <tr className="border-b border-line text-left text-ink-3">
                <th scope="col" className="py-2 pr-3 pl-1 font-medium">
                  Fecha
                </th>
                <th scope="col" className="py-2 pr-3 font-medium">
                  Horario
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  Duración
                </th>
                <th scope="col" className="py-2 pr-3 text-right font-medium">
                  Importe
                </th>
                <th scope="col" className="py-2 pr-1 text-right font-medium">
                  <span className="sr-only">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {entries.data.map((entry) => (
                <tr key={entry.id} className="border-b border-line/70 align-top">
                  <td className="py-2.5 pr-3 pl-1 tnum">{formatDate(localDate(entry.started_at, tz))}</td>
                  <td className="py-2.5 pr-3 text-ink-2 tnum">
                    {formatTimeRange(entry.started_at, entry.ended_at, tz, timeFormat)}
                    {entry.notes && (
                      <p className="mt-0.5 max-w-xs truncate text-[0.8125rem] text-ink-3" title={entry.notes}>
                        {entry.notes}
                      </p>
                    )}
                  </td>
                  <td className="py-2.5 pr-3 text-right tnum">
                    {entry.duration_seconds !== null ? formatClock(entry.duration_seconds) : 'En curso'}
                  </td>
                  <td className="py-2.5 pr-3 text-right tnum">
                    {entry.amount === null ? (
                      '—'
                    ) : entry.billable ? (
                      formatMoney(entry.amount, entry.company.currency)
                    ) : (
                      <span className="text-ink-3">No facturable</span>
                    )}
                  </td>
                  <td className="py-1.5 pr-1 text-right whitespace-nowrap">
                    {entry.ended_at && (
                      <>
                        <IconButton label="Editar registro" onClick={() => setEditing(entry)}>
                          <Pencil className="size-3.5" aria-hidden="true" />
                        </IconButton>
                        <IconButton label="Eliminar registro" onClick={() => setDeleting(entry)}>
                          <Trash2 className="size-3.5" aria-hidden="true" />
                        </IconButton>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {entries.data.length >= ENTRIES_LIMIT && (
            <p className="mt-2 px-1 text-[0.8125rem] text-ink-3">
              Se muestran los {ENTRIES_LIMIT} registros más recientes. El reporte de la empresa los incluye todos.
            </p>
          )}
        </div>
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
