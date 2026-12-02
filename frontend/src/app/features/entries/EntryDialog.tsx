import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { ApiError } from '../../api/client';
import { useQuote, useSaveEntry, useTasks } from '../../api/hooks';
import type { TimeEntry } from '../../api/types';
import { formatDuration, formatMoney } from '../../lib/format';
import { applyApiErrors } from '../../lib/forms';
import { wallInterval } from '../../lib/interval';
import { moneyToInput, parseMoneyInput } from '../../lib/money';
import { useDebounced } from '../../lib/useDebounced';
import { localDate, localTime, todayIn } from '../../lib/zoned';
import { usePrefs } from '../../session';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Checkbox, Field, FormError, Input, Textarea } from '../../ui/Field';
import { useToast } from '../../ui/Toast';
import { TaskSelect } from '../tasks/TaskSelect';

const schema = z.object({
  task_id: z.string().min(1, 'Elige la actividad.'),
  date: z.string().min(1, 'Indica la fecha.'),
  start: z.string().min(1, 'Indica la hora de inicio.'),
  end: z.string().min(1, 'Indica la hora de fin.'),
  notes: z.string().max(2000, 'Máximo 2000 caracteres.'),
  billable: z.boolean(),
  rate: z
    .string()
    .refine((v) => v.trim() === '' || parseMoneyInput(v) !== null, 'Escribe una tarifa válida, p. ej. 50.000.'),
});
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
  const tasks = useTasks({ limit: 200 });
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

  const interval = wallInterval(values.date ?? '', values.start ?? '', values.end ?? '', tz);
  const rate = values.rate?.trim() ? parseMoneyInput(values.rate) : null;
  const quoteBody = useDebounced(
    values.task_id && interval
      ? {
          task_id: values.task_id,
          started_at: interval.started_at,
          ended_at: interval.ended_at,
          ...(rate ? { hourly_rate: rate } : {}),
        }
      : null,
  );
  const quote = useQuote(quoteBody);

  function onSubmit(v: Values) {
    setFormError(null);
    const iv = wallInterval(v.date, v.start, v.end, tz);
    if (!iv) return;
    const body = {
      task_id: v.task_id,
      started_at: iv.started_at,
      ended_at: iv.ended_at,
      notes: v.notes.trim() || null,
      billable: v.billable,
      ...(v.rate.trim() ? { hourly_rate: parseMoneyInput(v.rate)! } : {}),
    };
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
          <Button variant="ghost" onClick={onClose}>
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
          {(a) => <TaskSelect {...a} {...register('task_id')} tasks={selectable} />}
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
  if (error) return <p className="rounded-lg border border-danger/35 px-4 py-3 text-[0.875rem] text-danger">{error}</p>;
  if (duration === undefined) {
    return (
      <p className="rounded-lg border border-dashed border-line-strong px-4 py-3 text-[0.875rem] text-ink-3">
        Completa actividad, fecha y horas para ver la duración y el importe.
      </p>
    );
  }
  return (
    <dl
      className={`grid grid-cols-3 rounded-lg border border-line bg-surface px-4 py-3 transition-opacity duration-120 ${loading ? 'opacity-60' : ''}`}
    >
      <div>
        <dt className="label-caps text-ink-3">Duración</dt>
        <dd className="mt-1 font-semibold tnum">{formatDuration(duration)}</dd>
      </div>
      <div>
        <dt className="label-caps text-ink-3">Tarifa</dt>
        <dd className="mt-1 tnum text-ink-2">{rate}</dd>
      </div>
      <div className="text-right">
        <dt className="label-caps text-brass">Importe</dt>
        <dd className={`mt-1 font-semibold tnum ${billable ? 'text-brass-light' : 'text-ink-3 line-through'}`}>
          {amount}
        </dd>
      </div>
    </dl>
  );
}
