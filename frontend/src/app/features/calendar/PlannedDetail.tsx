import { CircleCheck, Pencil, Play, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { errorMessage } from '../../api/client';
import { useCompanies, useConvertPlanned, useDeletePlanned, useTasks } from '../../api/hooks';
import type { PlannedEvent } from '../../api/types';
import { formatDateLong, formatTimeRange } from '../../lib/format';
import { localDate } from '../../lib/zoned';
import { usePrefs } from '../../session';
import { Button } from '../../ui/Button';
import { ConfirmDialog, Dialog } from '../../ui/Dialog';
import { Field, FormError, Select } from '../../ui/Field';
import { CompanyName } from '../../ui/misc';
import { useToast } from '../../ui/Toast';
import { TASK_SELECT_LIMIT, TaskSelect } from '../tasks/TaskSelect';
import { useTimerControls } from '../timer/TimerProvider';
import { PlannedDialog } from './PlannedDialog';

/**
 * Ficha de un bloque planificado. Convertirlo crea un registro real con su horario
 * (si ya terminó) o inicia el cronómetro ahora.
 */
export function PlannedDetail({ event, onClose }: { event: PlannedEvent; onClose: () => void }) {
  const { tz, timeFormat } = usePrefs();
  const convert = useConvertPlanned();
  const del = useDeletePlanned();
  const companies = useCompanies('active');
  const tasks = useTasks({ status: ['pending', 'in_progress'], limit: TASK_SELECT_LIMIT }, !event.task);
  const { running } = useTimerControls();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [taskId, setTaskId] = useState('');
  const [companyId, setCompanyId] = useState('');

  const converted = !!event.converted_entry_id;
  const ended = Date.parse(event.ends_at) <= Date.now();
  // Sin actividad ni empresa, hay que decir dónde se registran las horas.
  const needsTarget = !event.task && !event.company;
  const target = taskId ? { task_id: taskId } : companyId ? { company_id: companyId } : {};
  const targetMissing = needsTarget && !taskId && !companyId;
  const day = localDate(event.starts_at, tz);

  function run(mode: 'log' | 'start_timer') {
    convert.mutate(
      { id: event.id, body: { mode, ...target } },
      {
        onSuccess: () => {
          toast(mode === 'log' ? 'Bloque registrado como trabajado.' : 'Cronómetro en marcha.');
          onClose();
        },
      },
    );
  }

  return (
    <>
      <Dialog
        open
        onClose={onClose}
        title={event.title}
        size="sm"
        description={`${formatDateLong(day)} · ${formatTimeRange(event.starts_at, event.ends_at, tz, timeFormat)}`}
      >
        <div className="flex flex-col gap-4">
          <dl className="grid gap-2 text-[0.9375rem]">
            <div className="flex gap-2">
              <dt className="w-24 shrink-0 text-ink-3">Empresa</dt>
              <dd className="min-w-0">{event.company ? <CompanyName company={event.company} /> : 'Sin empresa'}</dd>
            </div>
            <div className="flex gap-2">
              <dt className="w-24 shrink-0 text-ink-3">Actividad</dt>
              <dd className="min-w-0 truncate">{event.task?.title ?? 'Se creará con el título del bloque'}</dd>
            </div>
            {event.notes && (
              <div className="flex gap-2">
                <dt className="w-24 shrink-0 text-ink-3">Nota</dt>
                <dd className="whitespace-pre-line text-ink-2">{event.notes}</dd>
              </div>
            )}
          </dl>

          {converted ? (
            <p className="flex items-center gap-2 rounded-lg border border-success/35 bg-success/10 px-3 py-2.5 text-[0.875rem] text-success">
              <CircleCheck className="size-4" aria-hidden="true" /> Ya se convirtió en un registro de tiempo.
            </p>
          ) : (
            <div className="flex flex-col gap-3 rounded-lg border border-line bg-surface p-4">
              <p className="label-caps text-ink-2">Convertir en trabajo real</p>
              {needsTarget && (
                <div className="grid gap-3">
                  <Field label="Actividad">
                    {(a) => (
                      <TaskSelect
                        {...a}
                        tasks={tasks.data?.items ?? []}
                        truncated={(tasks.data?.total ?? 0) > (tasks.data?.items.length ?? 0)}
                        value={taskId}
                        onChange={(e) => {
                          setTaskId(e.target.value);
                          if (e.target.value) setCompanyId('');
                        }}
                        placeholder="Elige una actividad…"
                      />
                    )}
                  </Field>
                  {!taskId && (
                    <Field label="…o crea una nueva en la empresa" hint="Se llamará como el bloque.">
                      {(a) => (
                        <Select {...a} value={companyId} onChange={(e) => setCompanyId(e.target.value)}>
                          <option value="">Elige una empresa</option>
                          {companies.data?.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name}
                            </option>
                          ))}
                        </Select>
                      )}
                    </Field>
                  )}
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!ended || targetMissing}
                  loading={convert.isPending && convert.variables?.body.mode === 'log'}
                  onClick={() => run('log')}
                  icon={<CircleCheck className="size-3.5" aria-hidden="true" />}
                >
                  Registrar como hecho
                </Button>
                <Button
                  size="sm"
                  disabled={!!running || targetMissing}
                  loading={convert.isPending && convert.variables?.body.mode === 'start_timer'}
                  onClick={() => run('start_timer')}
                  icon={<Play className="size-3.5" aria-hidden="true" />}
                >
                  Iniciar cronómetro
                </Button>
              </div>
              {!ended && (
                <p className="text-[0.8125rem] text-ink-3">Podrás registrarlo como hecho cuando termine el bloque.</p>
              )}
              {running && <p className="text-[0.8125rem] text-ink-3">Ya hay un cronómetro en marcha.</p>}
              <FormError message={convert.error ? errorMessage(convert.error) : null} />
            </div>
          )}

          <div className="flex gap-2 border-t border-line pt-4">
            <Button
              size="sm"
              variant="ghost"
              icon={<Pencil className="size-3.5" aria-hidden="true" />}
              onClick={() => setEditing(true)}
            >
              Editar
            </Button>
            <Button
              size="sm"
              variant="ghost"
              icon={<Trash2 className="size-3.5" aria-hidden="true" />}
              onClick={() => setDeleting(true)}
            >
              Eliminar
            </Button>
          </div>
        </div>
      </Dialog>
      {editing && <PlannedDialog event={event} onClose={() => setEditing(false)} />}
      <ConfirmDialog
        open={deleting}
        onClose={() => setDeleting(false)}
        title="¿Eliminar el bloque planificado?"
        message={
          converted
            ? 'El registro de tiempo que se creó a partir de él se conserva.'
            : 'No afecta a tus horas registradas.'
        }
        confirmLabel="Eliminar"
        loading={del.isPending}
        error={del.error ? errorMessage(del.error) : null}
        onConfirm={() =>
          del.mutate(event.id, {
            onSuccess: () => {
              toast('Bloque eliminado.');
              setDeleting(false);
              onClose();
            },
          })
        }
      />
    </>
  );
}
