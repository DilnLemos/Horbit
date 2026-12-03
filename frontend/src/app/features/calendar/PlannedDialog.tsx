import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { useCompanies, useSavePlanned, useTasks, type PlannedInput } from '../../api/hooks';
import type { PlannedEvent } from '../../api/types';
import { applyApiErrors } from '../../lib/forms';
import { SAME_TIME_MESSAGE, wallInterval } from '../../lib/interval';
import { localDate, localTime, todayIn } from '../../lib/zoned';
import { usePrefs } from '../../session';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Field, FormError, Input, Select, Textarea } from '../../ui/Field';
import { useToast } from '../../ui/Toast';
import { TASK_SELECT_LIMIT, TaskSelect } from '../tasks/TaskSelect';

const schema = z
  .object({
    title: z.string().trim().min(1, 'Escribe qué vas a hacer.').max(200, 'Máximo 200 caracteres.'),
    date: z.string().min(1, 'Indica la fecha.'),
    start: z.string().min(1, 'Indica la hora de inicio.'),
    end: z.string().min(1, 'Indica la hora de fin.'),
    company_id: z.string(),
    task_id: z.string(),
    notes: z.string().max(2000, 'Máximo 2000 caracteres.'),
  })
  .refine((v) => !v.start || v.start !== v.end, { path: ['end'], message: SAME_TIME_MESSAGE });
type Values = z.infer<typeof schema>;

export interface PlannedDefaults {
  date?: string;
  start?: string;
  end?: string;
}

/** Planificar (o editar) un bloque de trabajo en el calendario. */
export function PlannedDialog({
  event,
  defaults = {},
  onClose,
}: {
  event?: PlannedEvent;
  defaults?: PlannedDefaults;
  onClose: () => void;
}) {
  const { tz } = usePrefs();
  const companies = useCompanies('active');
  const tasks = useTasks({ status: ['pending', 'in_progress'], limit: TASK_SELECT_LIMIT });
  const save = useSavePlanned();
  const toast = useToast();
  const [formError, setFormError] = useState<string | null>(null);

  const { register, handleSubmit, setError, control, formState, setValue } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: event
      ? {
          title: event.title,
          date: localDate(event.starts_at, tz),
          start: localTime(event.starts_at, tz),
          end: localTime(event.ends_at, tz),
          company_id: event.company?.id ?? '',
          task_id: event.task?.id ?? '',
          notes: event.notes ?? '',
        }
      : {
          title: '',
          date: defaults.date ?? todayIn(tz),
          start: defaults.start ?? '09:00',
          end: defaults.end ?? '10:00',
          company_id: '',
          task_id: '',
          notes: '',
        },
  });
  const values = useWatch({ control });
  const companyTasks = (tasks.data?.items ?? []).filter(
    (t) => !values.company_id || t.company.id === values.company_id,
  );
  const interval = wallInterval(values.date ?? '', values.start ?? '', values.end ?? '', tz);

  function onSubmit(v: Values) {
    setFormError(null);
    const iv = wallInterval(v.date, v.start, v.end, tz);
    if (!iv) return;
    const body: PlannedInput = {
      title: v.title.trim(),
      starts_at: iv.started_at,
      ends_at: iv.ended_at,
      notes: v.notes.trim() || null,
      company_id: v.company_id || null,
      task_id: v.task_id || null,
    };
    save.mutate(
      { id: event?.id, body },
      {
        onSuccess: () => {
          toast(event ? 'Bloque actualizado.' : 'Bloque planificado.');
          onClose();
        },
        onError: (error) => setFormError(applyApiErrors(error, setError, { starts_at: 'start', ends_at: 'end' })),
      },
    );
  }

  const e = formState.errors;
  return (
    <Dialog
      open
      onClose={onClose}
      title={event ? 'Editar bloque planificado' : 'Planificar bloque'}
      description="Lo planificado no suma horas ni dinero hasta que lo conviertes en un registro."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" form="planned-form" loading={save.isPending}>
            {event ? 'Guardar cambios' : 'Planificar'}
          </Button>
        </>
      }
    >
      <form
        id="planned-form"
        onSubmit={handleSubmit(onSubmit)}
        className="grid grid-cols-1 gap-4 sm:grid-cols-6"
        noValidate
      >
        <Field label="Qué vas a hacer" error={e.title?.message} className="sm:col-span-6">
          {(a) => (
            <Input {...a} {...register('title')} maxLength={200} placeholder="Ej.: Maquetar el formulario de pago" />
          )}
        </Field>
        <Field label="Fecha" error={e.date?.message} className="sm:col-span-2">
          {(a) => <Input {...a} type="date" {...register('date')} />}
        </Field>
        <Field label="Inicio" error={e.start?.message} className="sm:col-span-2">
          {(a) => <Input {...a} type="time" {...register('start')} />}
        </Field>
        <Field
          label="Fin"
          error={e.end?.message}
          className="sm:col-span-2"
          hint={interval?.crossesMidnight ? 'Termina el día siguiente.' : undefined}
        >
          {(a) => <Input {...a} type="time" {...register('end')} />}
        </Field>
        <Field label="Empresa (opcional)" error={e.company_id?.message} className="sm:col-span-3">
          {(a) => (
            <Select
              {...a}
              {...register('company_id', {
                onChange: () => setValue('task_id', ''),
              })}
            >
              <option value="">Sin empresa</option>
              {companies.data?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="Actividad (opcional)" error={e.task_id?.message} className="sm:col-span-3">
          {(a) => (
            <TaskSelect
              {...a}
              {...register('task_id')}
              tasks={companyTasks}
              placeholder="Sin actividad"
              truncated={(tasks.data?.total ?? 0) > (tasks.data?.items.length ?? 0)}
            />
          )}
        </Field>
        <Field label="Nota (opcional)" error={e.notes?.message} className="sm:col-span-6">
          {(a) => <Textarea {...a} rows={2} {...register('notes')} />}
        </Field>
        <div className="sm:col-span-6">
          <FormError message={formError} />
        </div>
      </form>
    </Dialog>
  );
}
