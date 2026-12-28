import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useController, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { useSavePlanned, type PlannedInput } from '../../api/hooks';
import type { PlannedEvent, TaskStatus } from '../../api/types';
import { isTime, timeSchema } from '../../lib/clock';
import { applyApiErrors } from '../../lib/forms';
import { SAME_TIME_MESSAGE, wallInterval } from '../../lib/interval';
import { localDate, localTime, todayIn } from '../../lib/zoned';
import { usePrefs } from '../../session';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { DateField } from '../../ui/DateField';
import { Field, FormError, Input, Textarea } from '../../ui/Field';
import { TimeField } from '../../ui/TimeField';
import { useToast } from '../../ui/Toast';
import { ActivityPicker } from '../tasks/ActivityPicker';

const schema = (format: '24h' | '12h') =>
  z
    .object({
      title: z.string().trim().min(1, 'Escribe qué vas a hacer.').max(200, 'Máximo 200 caracteres.'),
      date: z.string().min(1, 'Indica la fecha.'),
      start: timeSchema('Indica la hora de inicio.', format),
      end: timeSchema('Indica la hora de fin.', format),
      company_id: z.string(),
      task_id: z.string(),
      notes: z.string().max(2000, 'Máximo 2000 caracteres.'),
    })
    .refine((v) => !isTime(v.start) || v.start !== v.end, { path: ['end'], message: SAME_TIME_MESSAGE });
type Values = z.infer<ReturnType<typeof schema>>;

const STATUSES: TaskStatus[] = ['pending', 'in_progress'];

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
  const { tz, timeFormat } = usePrefs();
  const save = useSavePlanned();
  const toast = useToast();
  const [formError, setFormError] = useState<string | null>(null);

  const { register, handleSubmit, setError, control, formState, setValue } = useForm<Values>({
    resolver: zodResolver(schema(timeFormat)),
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
  const companyField = useController({ control, name: 'company_id' }).field;
  const taskField = useController({ control, name: 'task_id' }).field;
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
        className="grid grid-cols-2 gap-4 sm:grid-cols-6"
        noValidate
      >
        <Field label="Qué vas a hacer" error={e.title?.message} className="col-span-2 sm:col-span-6">
          {(a) => (
            <Input {...a} {...register('title')} maxLength={200} placeholder="Ej.: Maquetar el formulario de pago" />
          )}
        </Field>
        <Field label="Fecha" error={e.date?.message} className="col-span-2">
          {(a) => (
            <Controller
              control={control}
              name="date"
              render={({ field }) => <DateField {...a} ref={field.ref} value={field.value} onChange={field.onChange} />}
            />
          )}
        </Field>
        {(['start', 'end'] as const).map((name) => (
          <Field
            key={name}
            label={name === 'start' ? 'Inicio' : 'Fin'}
            error={e[name]?.message}
            className="sm:col-span-2"
            hint={name === 'end' && interval?.crossesMidnight ? 'Termina el día siguiente.' : undefined}
          >
            {(a) => (
              <Controller
                control={control}
                name={name}
                render={({ field }) => (
                  <TimeField
                    {...a}
                    ref={field.ref}
                    title={name === 'start' ? 'Hora de inicio' : 'Hora de fin'}
                    value={field.value}
                    onChange={field.onChange}
                  />
                )}
              />
            )}
          </Field>
        ))}
        <div className="col-span-2 sm:col-span-6">
          <ActivityPicker
            optional
            companyId={values.company_id ?? ''}
            taskId={values.task_id ?? ''}
            onChange={(company, task) => {
              setValue('company_id', company, { shouldDirty: true });
              setValue('task_id', task, { shouldDirty: true });
            }}
            statuses={STATUSES}
            current={event?.company ? { company: event.company, task: event.task } : undefined}
            errors={{ company: e.company_id?.message, task: e.task_id?.message }}
            companyRef={companyField.ref}
            taskRef={taskField.ref}
          />
        </div>
        <Field label="Nota (opcional)" error={e.notes?.message} className="col-span-2 sm:col-span-6">
          {(a) => <Textarea {...a} rows={2} {...register('notes')} />}
        </Field>
        <div className="col-span-2 sm:col-span-6">
          <FormError message={formError} />
        </div>
      </form>
    </Dialog>
  );
}
