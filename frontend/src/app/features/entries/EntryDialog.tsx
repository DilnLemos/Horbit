import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo, useState } from 'react';
import { Controller, useController, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { ApiError } from '../../api/client';
import { useQuote, useSaveEntry, useTasks, type EntryInput } from '../../api/hooks';
import { TASK_STATUSES, type Task, type TaskStatus, type TimeEntry } from '../../api/types';
import { isTime, timeSchema } from '../../lib/clock';
import { formatDuration, formatMoney } from '../../lib/format';
import { applyApiErrors } from '../../lib/forms';
import { SAME_TIME_MESSAGE, wallInterval } from '../../lib/interval';
import { moneyToInput, parseMoneyInput } from '../../lib/money';
import { useDebounced } from '../../lib/useDebounced';
import { localDate, localTime, todayIn } from '../../lib/zoned';
import { usePrefs } from '../../session';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { DateField } from '../../ui/DateField';
import { Checkbox, Field, FormError, Input, Textarea } from '../../ui/Field';
import { TimeField } from '../../ui/TimeField';
import { useToast } from '../../ui/Toast';
import { ActivityPicker, taskFilters } from '../tasks/ActivityPicker';
import { Durations, NowButton } from './TimeShortcuts';

const schema = (format: '24h' | '12h') =>
  z
    .object({
      company_id: z.string(),
      task_id: z.string().min(1, 'Elige la actividad.'),
      date: z.string().min(1, 'Indica la fecha.'),
      start: timeSchema('Indica la hora de inicio.', format),
      end: timeSchema('Indica la hora de fin.', format),
      notes: z.string().max(2000, 'Máximo 2000 caracteres.'),
      billable: z.boolean(),
      rate: z
        .string()
        .refine((v) => v.trim() === '' || parseMoneyInput(v) !== null, 'Escribe una tarifa válida, p. ej. 50.000.'),
    })
    .refine((v) => !isTime(v.start) || v.start !== v.end, { path: ['end'], message: SAME_TIME_MESSAGE });
type Values = z.infer<ReturnType<typeof schema>>;

/** Todas menos las canceladas admiten horas. */
const STATUSES: TaskStatus[] = TASK_STATUSES.filter((s) => s !== 'cancelled');

export interface EntryDefaults {
  task?: Task;
  date?: string;
  start?: string;
  end?: string;
}

/** Registrar o editar horas a mano, con vista previa del importe calculada por el backend. */
export function EntryDialog({
  entry,
  defaults = {},
  onClose,
}: {
  entry?: TimeEntry;
  defaults?: EntryDefaults;
  onClose: () => void;
}) {
  const { tz, timeFormat } = usePrefs();
  const save = useSaveEntry();
  const toast = useToast();
  const [formError, setFormError] = useState<string | null>(null);

  const initial: Values = entry
    ? {
        company_id: entry.company.id,
        task_id: entry.task.id,
        date: localDate(entry.started_at, tz),
        start: localTime(entry.started_at, tz),
        end: entry.ended_at ? localTime(entry.ended_at, tz) : '',
        notes: entry.notes ?? '',
        billable: entry.billable,
        rate: moneyToInput(entry.hourly_rate),
      }
    : {
        company_id: defaults.task?.company.id ?? '',
        task_id: defaults.task?.id ?? '',
        date: defaults.date ?? todayIn(tz),
        start: defaults.start ?? '',
        end: defaults.end ?? '',
        notes: '',
        billable: true,
        rate: '',
      };

  const form = useForm<Values>({ resolver: zodResolver(schema(timeFormat)), defaultValues: initial });
  const { register, handleSubmit, setError, setFocus, setValue, control, formState } = form;
  const values = useWatch({ control });

  const companyField = useController({ control, name: 'company_id' }).field;
  const taskField = useController({ control, name: 'task_id' }).field;
  const companyId = values.company_id ?? '';
  const tasks = useTasks(taskFilters(companyId, STATUSES), !!companyId);
  const selectedTask =
    tasks.data?.items.find((t) => t.id === values.task_id) ??
    (defaults.task?.id === values.task_id ? defaults.task : undefined);
  const current = entry
    ? { company: entry.company, task: entry.task }
    : defaults.task && { company: defaults.task.company, task: defaults.task };

  /** Cambia un campo y, si ya se intentó guardar, vuelve a validar. */
  const set = (name: keyof Values, value: string) =>
    setValue(name, value, { shouldDirty: true, shouldValidate: formState.isSubmitted });

  // Al editar sin tocar las horas se conservan los instantes exactos del registro (un registro de
  // cronómetro tiene segundos; los campos de hora solo muestran minutos).
  const timesChanged =
    !entry || values.date !== initial.date || values.start !== initial.start || values.end !== initial.end;
  const typed = wallInterval(values.date ?? '', values.start ?? '', values.end ?? '', tz);
  const interval =
    !timesChanged && entry?.ended_at
      ? { started_at: entry.started_at, ended_at: entry.ended_at, crossesMidnight: typed?.crossesMidnight ?? false }
      : typed;
  const rate = values.rate?.trim() ? parseMoneyInput(values.rate) : null;
  // Se debouncea una clave estable (cadenas), no un objeto nuevo en cada render.
  const startedAt = interval?.started_at;
  const endedAt = interval?.ended_at;
  const quoteInput = useMemo(
    () =>
      values.task_id && startedAt && endedAt
        ? {
            task_id: values.task_id,
            started_at: startedAt,
            ended_at: endedAt,
            ...(rate ? { hourly_rate: rate } : {}),
          }
        : null,
    [values.task_id, startedAt, endedAt, rate],
  );
  const quote = useQuote(useDebounced(quoteInput));

  function onSubmit(v: Values) {
    setFormError(null);
    const iv = wallInterval(v.date, v.start, v.end, tz);
    if (!iv) return;
    const notes = v.notes.trim() || null;
    const newRate = v.rate.trim() ? parseMoneyInput(v.rate)! : null;
    let body: EntryInput;
    if (!entry) {
      body = {
        task_id: v.task_id,
        started_at: iv.started_at,
        ended_at: iv.ended_at,
        notes,
        billable: v.billable,
        ...(newRate ? { hourly_rate: newRate } : {}),
      };
    } else {
      // Al editar solo viajan los campos que cambiaron: guardar una nota no debe recortar los
      // segundos del registro ni reescribir su tarifa.
      body = {};
      if (v.task_id !== initial.task_id) body.task_id = v.task_id;
      if (v.date !== initial.date || v.start !== initial.start || v.end !== initial.end) {
        body.started_at = iv.started_at;
        body.ended_at = iv.ended_at;
      }
      if (notes !== (entry.notes ?? null)) body.notes = notes;
      if (v.billable !== entry.billable) body.billable = v.billable;
      if (newRate && newRate !== parseMoneyInput(initial.rate)) body.hourly_rate = newRate;
    }
    save.mutate(
      { id: entry?.id, body },
      {
        onSuccess: () => {
          toast(entry ? 'Registro actualizado.' : 'Horas registradas.');
          onClose();
        },
        onError: (error) =>
          setFormError(applyApiErrors(error, setError, { started_at: 'start', ended_at: 'end', hourly_rate: 'rate' })),
      },
    );
  }

  const e = formState.errors;
  return (
    <Dialog
      open
      onClose={onClose}
      title={entry ? 'Editar registro' : 'Registrar horas'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" form="entry-form" loading={save.isPending}>
            {entry ? 'Guardar cambios' : 'Registrar'}
          </Button>
        </>
      }
    >
      <form
        id="entry-form"
        onSubmit={handleSubmit(onSubmit)}
        className="grid grid-cols-2 gap-4 sm:grid-cols-6"
        noValidate
      >
        <div className="col-span-2 sm:col-span-6">
          <ActivityPicker
            companyId={companyId}
            taskId={values.task_id ?? ''}
            onChange={(company, task) => {
              set('company_id', company);
              set('task_id', task);
            }}
            statuses={STATUSES}
            current={current}
            errors={{ task: e.task_id?.message }}
            companyRef={companyField.ref}
            taskRef={taskField.ref}
          />
        </div>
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
            badge={
              !entry && <NowButton field={name === 'start' ? 'inicio' : 'fin'} onPick={(time) => set(name, time)} />
            }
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
        {!entry && (
          <div className="col-span-2 sm:col-span-6">
            <Durations
              date={values.date ?? ''}
              start={values.start ?? ''}
              end={values.end ?? ''}
              onPick={(end) => set('end', end)}
              onMissingStart={() => setFocus('start')}
            />
          </div>
        )}
        <Field
          label="Tarifa por hora (opcional)"
          error={e.rate?.message}
          className="col-span-2 sm:col-span-3"
          hint={
            selectedTask
              ? `Si la dejas vacía: ${formatMoney(selectedTask.effective_hourly_rate, selectedTask.company.currency)}`
              : undefined
          }
        >
          {(a) => (
            <Input
              {...a}
              inputMode="decimal"
              autoComplete="off"
              placeholder="Tarifa de la actividad"
              {...register('rate')}
            />
          )}
        </Field>
        <div className="col-span-2 flex items-end pb-2.5 sm:col-span-3">
          <Checkbox label="Facturable" {...register('billable')} />
        </div>
        <Field label="Nota (opcional)" error={e.notes?.message} className="col-span-2 sm:col-span-6">
          {(a) => <Textarea {...a} rows={2} {...register('notes')} />}
        </Field>

        <div className="col-span-2 sm:col-span-6" aria-live="polite">
          <QuotePreview
            loading={quote.isFetching}
            error={quote.error instanceof ApiError ? quote.error.message : null}
            duration={quote.data?.duration_seconds}
            amount={quote.data ? formatMoney(quote.data.amount, quote.data.currency) : undefined}
            rate={quote.data ? formatMoney(quote.data.hourly_rate, quote.data.currency) : undefined}
            billable={values.billable ?? true}
          />
        </div>
        <div className="col-span-2 sm:col-span-6">
          <FormError message={formError} />
        </div>
      </form>
    </Dialog>
  );
}

function QuotePreview({
  loading,
  error,
  duration,
  amount,
  rate,
  billable,
}: {
  loading: boolean;
  error: string | null;
  duration?: number;
  amount?: string;
  rate?: string;
  billable: boolean;
}) {
  if (error) return <p className="rounded-[16px] bg-danger-soft px-4 py-3 text-[0.875rem] text-danger">{error}</p>;
  if (duration === undefined) {
    return (
      <p className="rounded-[16px] border-[1.5px] border-dashed border-line-strong px-4 py-3 text-[0.875rem] text-ink-2">
        Completa actividad, fecha y horas para ver la duración y el importe.
      </p>
    );
  }
  return (
    <dl
      className={`grid grid-cols-3 overflow-hidden rounded-[16px] bg-ground transition-opacity duration-120 ${loading ? 'opacity-60' : ''}`}
    >
      <div className="px-4 py-3">
        <dt className="text-[0.75rem] font-medium text-ink-2">Duración</dt>
        <dd className="mt-1 text-[1.0625rem] font-semibold tnum">{formatDuration(duration)}</dd>
      </div>
      <div className="px-4 py-3">
        <dt className="text-[0.75rem] font-medium text-ink-2">Tarifa</dt>
        <dd className="mt-1 tnum text-ink-2">{rate}</dd>
      </div>
      <div className="space bg-[#0d0d12] px-4 py-3 text-right">
        <dt className="text-[0.75rem] font-medium text-ink-2">Importe</dt>
        <dd className={`mt-1 text-[1.0625rem] font-semibold tnum ${billable ? '' : 'text-ink-3 line-through'}`}>
          {amount}
        </dd>
      </div>
    </dl>
  );
}
