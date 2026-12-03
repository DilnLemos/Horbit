import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { ApiError } from '../../api/client';
import { useQuote, useSaveEntry, useTasks, type EntryInput } from '../../api/hooks';
import type { TimeEntry } from '../../api/types';
import { formatDuration, formatMoney } from '../../lib/format';
import { applyApiErrors } from '../../lib/forms';
import { SAME_TIME_MESSAGE, wallInterval } from '../../lib/interval';
import { moneyToInput, parseMoneyInput } from '../../lib/money';
import { useDebounced } from '../../lib/useDebounced';
import { localDate, localTime, todayIn } from '../../lib/zoned';
import { usePrefs } from '../../session';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Checkbox, Field, FormError, Input, Textarea } from '../../ui/Field';
import { useToast } from '../../ui/Toast';
import { TASK_SELECT_LIMIT, TaskSelect } from '../tasks/TaskSelect';

const schema = z
  .object({
    task_id: z.string().min(1, 'Elige la actividad.'),
    date: z.string().min(1, 'Indica la fecha.'),
    start: z.string().min(1, 'Indica la hora de inicio.'),
    end: z.string().min(1, 'Indica la hora de fin.'),
    notes: z.string().max(2000, 'Máximo 2000 caracteres.'),
    billable: z.boolean(),
    rate: z
      .string()
      .refine((v) => v.trim() === '' || parseMoneyInput(v) !== null, 'Escribe una tarifa válida, p. ej. 50.000.'),
  })
  .refine((v) => !v.start || v.start !== v.end, { path: ['end'], message: SAME_TIME_MESSAGE });
type Values = z.infer<typeof schema>;

export interface EntryDefaults {
  taskId?: string;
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
  const { tz } = usePrefs();
  const tasks = useTasks({ limit: TASK_SELECT_LIMIT });
  const save = useSaveEntry();
  const toast = useToast();
  const [formError, setFormError] = useState<string | null>(null);

  const initial: Values = entry
    ? {
        task_id: entry.task.id,
        date: localDate(entry.started_at, tz),
        start: localTime(entry.started_at, tz),
        end: entry.ended_at ? localTime(entry.ended_at, tz) : '',
        notes: entry.notes ?? '',
        billable: entry.billable,
        rate: moneyToInput(entry.hourly_rate),
      }
    : {
        task_id: defaults.taskId ?? '',
        date: defaults.date ?? todayIn(tz),
        start: defaults.start ?? '',
        end: defaults.end ?? '',
        notes: '',
        billable: true,
        rate: '',
      };

  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: initial });
  const { register, handleSubmit, setError, control, formState } = form;
  const values = useWatch({ control });

  const selectable = useMemo(
    () =>
      (tasks.data?.items ?? []).filter(
        (t) =>
          t.id === entry?.task.id ||
          t.id === defaults.taskId ||
          (t.company.status === 'active' && t.status !== 'cancelled'),
      ),
    [tasks.data, entry, defaults.taskId],
  );
  const selectedTask = selectable.find((t) => t.id === values.task_id);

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
        className="grid grid-cols-1 gap-4 sm:grid-cols-6"
        noValidate
      >
        <Field label="Actividad" error={e.task_id?.message} className="sm:col-span-6">
          {(a) => (
            <TaskSelect
              {...a}
              {...register('task_id')}
              tasks={selectable}
              truncated={(tasks.data?.total ?? 0) > (tasks.data?.items.length ?? 0)}
            />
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
        <Field
          label="Tarifa por hora (opcional)"
          error={e.rate?.message}
          className="sm:col-span-3"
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
        <div className="flex items-end pb-2.5 sm:col-span-3">
          <Checkbox label="Facturable" {...register('billable')} />
        </div>
        <Field label="Nota (opcional)" error={e.notes?.message} className="sm:col-span-6">
          {(a) => <Textarea {...a} rows={2} {...register('notes')} />}
        </Field>

        <div className="sm:col-span-6" aria-live="polite">
          <QuotePreview
            loading={quote.isFetching}
            error={quote.error instanceof ApiError ? quote.error.message : null}
            duration={quote.data?.duration_seconds}
            amount={quote.data ? formatMoney(quote.data.amount, quote.data.currency) : undefined}
            rate={quote.data ? formatMoney(quote.data.hourly_rate, quote.data.currency) : undefined}
            billable={values.billable ?? true}
          />
        </div>
        <div className="sm:col-span-6">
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
