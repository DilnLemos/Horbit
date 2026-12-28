import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';

import { useCompanies, useSaveTask, type TaskInput } from '../../api/hooks';
import { TASK_PRIORITIES, TASK_STATUSES, type Task, type TaskPriority } from '../../api/types';
import { isTime, timeSchema } from '../../lib/clock';
import { formatMoney } from '../../lib/format';
import { applyApiErrors } from '../../lib/forms';
import { SAME_TIME_MESSAGE, wallInterval } from '../../lib/interval';
import { moneyToInput, parseMoneyInput } from '../../lib/money';
import { todayIn } from '../../lib/zoned';
import { usePrefs } from '../../session';
import { Button, ButtonLink } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { DateField } from '../../ui/DateField';
import { Checkbox, Field, FormError, Input, Textarea } from '../../ui/Field';
import { Select } from '../../ui/Select';
import { TimeField } from '../../ui/TimeField';
import { useToast } from '../../ui/Toast';
import { CompanySelect } from '../companies/CompanySelect';
import { Durations, NowButton } from '../entries/TimeShortcuts';
import { PRIORITY_OPTIONS, STATUS_OPTIONS } from './options';

const schema = (format: '24h' | '12h') =>
  z
    .object({
      company_id: z.string().min(1, 'Elige la empresa.'),
      title: z.string().trim().min(1, 'Escribe el nombre de la actividad.').max(200, 'Máximo 200 caracteres.'),
      description: z.string().max(5000, 'Máximo 5000 caracteres.'),
      status: z.enum(TASK_STATUSES as [string, ...string[]]),
      priority: z.enum(TASK_PRIORITIES as [string, ...string[]]),
      rate: z
        .string()
        .refine((v) => v.trim() === '' || parseMoneyInput(v) !== null, 'Escribe una tarifa válida, p. ej. 50.000.'),
      due_date: z.string(),
      apply_rate: z.boolean(),
      log_now: z.boolean(),
      log_date: z.string(),
      log_start: z.string(),
      log_end: z.string(),
    })
    .superRefine((v, ctx) => {
      if (!v.log_now) return;
      if (!v.log_date) ctx.addIssue({ code: 'custom', path: ['log_date'], message: 'Indica la fecha.' });
      for (const [path, value, missing] of [
        ['log_start', v.log_start, 'Indica la hora de inicio.'],
        ['log_end', v.log_end, 'Indica la hora de fin.'],
      ] as const) {
        const checked = timeSchema(missing, format).safeParse(value);
        if (!checked.success) ctx.addIssue({ code: 'custom', path: [path], message: checked.error.issues[0]!.message });
      }
      if (isTime(v.log_start) && v.log_start === v.log_end)
        ctx.addIssue({ code: 'custom', path: ['log_end'], message: SAME_TIME_MESSAGE });
    });
type Values = z.infer<ReturnType<typeof schema>>;

/** Crear o editar una actividad; al crearla se pueden registrar ya las horas trabajadas. */
export function TaskDialog({
  task,
  defaultCompanyId,
  onClose,
  onSaved,
}: {
  task?: Task;
  defaultCompanyId?: string;
  onClose: () => void;
  /** Tras guardar, en lugar de onClose: el llamador cierra el diálogo y decide qué mostrar. */
  onSaved?: (task: Task) => void;
}) {
  const { tz, timeFormat } = usePrefs();
  const companies = useCompanies('active');
  const save = useSaveTask();
  const toast = useToast();
  const [formError, setFormError] = useState<string | null>(null);

  const form = useForm<Values>({
    resolver: zodResolver(schema(timeFormat)),
    defaultValues: {
      company_id: task?.company.id ?? defaultCompanyId ?? '',
      title: task?.title ?? '',
      description: task?.description ?? '',
      status: task?.status ?? 'pending',
      priority: task?.priority ?? 'medium',
      rate: moneyToInput(task?.hourly_rate),
      due_date: task?.due_date ?? '',
      apply_rate: false,
      log_now: false,
      log_date: todayIn(tz),
      log_start: '',
      log_end: '',
    },
  });
  const { register, handleSubmit, setError, setFocus, setValue, control, formState } = form;
  const values = useWatch({ control });
  const company = companies.data?.find((c) => c.id === values.company_id);
  const rateChanged = !!task && parseMoneyInput(values.rate ?? '') !== parseMoneyInput(moneyToInput(task.hourly_rate));

  function onSubmit(v: Values) {
    setFormError(null);
    const body: TaskInput = {
      company_id: v.company_id,
      title: v.title.trim(),
      description: v.description.trim() || null,
      status: v.status as Task['status'],
      hourly_rate: v.rate.trim() ? parseMoneyInput(v.rate)! : null,
      due_date: v.due_date || null,
    };
    // Solo si cambia: el backend anterior al despliegue rechaza los campos que no conoce.
    if (v.priority !== (task?.priority ?? 'medium')) body.priority = v.priority as TaskPriority;
    if (task && rateChanged) body.apply_rate_to_entries = v.apply_rate;
    if (!task && v.log_now) {
      const iv = wallInterval(v.log_date, v.log_start, v.log_end, tz);
      if (iv) body.initial_entry = { started_at: iv.started_at, ended_at: iv.ended_at };
    }
    save.mutate(
      { id: task?.id, body },
      {
        onSuccess: (saved) => {
          toast(task ? 'Actividad actualizada.' : 'Actividad creada.');
          // Quien pasa onSaved decide qué sigue (p. ej. abrir el detalle). Cerrar aparte sería una
          // segunda navegación sobre la URL anterior que deshace la primera.
          if (onSaved) onSaved(saved);
          else onClose();
        },
        onError: (error) =>
          setFormError(
            applyApiErrors(error, setError, {
              hourly_rate: 'rate',
              'initial_entry.started_at': 'log_start',
              'initial_entry.ended_at': 'log_end',
              started_at: 'log_start',
              ended_at: 'log_end',
            }),
          ),
      },
    );
  }

  const set = (name: 'log_start' | 'log_end', value: string) =>
    setValue(name, value, { shouldDirty: true, shouldValidate: formState.isSubmitted });

  const e = formState.errors;
  const interval = wallInterval(values.log_date ?? '', values.log_start ?? '', values.log_end ?? '', tz);

  if (companies.data?.length === 0 && !task) {
    return (
      <Dialog open onClose={onClose} title="Nueva actividad" size="sm">
        <div className="flex flex-col items-start gap-4">
          <p className="text-ink-2">
            Cada actividad pertenece a una empresa. Crea primero la empresa a la que le vas a facturar.
          </p>
          <ButtonLink to="/app/companies?new=1" variant="primary" onClick={onClose}>
            Crear empresa
          </ButtonLink>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog
      open
      onClose={onClose}
      title={task ? 'Editar actividad' : 'Nueva actividad'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" form="task-form" loading={save.isPending}>
            {task ? 'Guardar cambios' : 'Crear actividad'}
          </Button>
        </>
      }
    >
      <form
        id="task-form"
        onSubmit={handleSubmit(onSubmit)}
        className="grid grid-cols-1 gap-4 sm:grid-cols-2"
        noValidate
      >
        <Field label="Actividad" error={e.title?.message} className="sm:col-span-2">
          {(a) => <Input {...a} {...register('title')} maxLength={200} placeholder="Ej.: Rediseño del checkout" />}
        </Field>
        <Field label="Empresa" error={e.company_id?.message} className="sm:col-span-2">
          {(a) => (
            <Controller
              control={control}
              name="company_id"
              render={({ field }) => (
                <CompanySelect
                  {...a}
                  ref={field.ref}
                  companies={[
                    ...(task && task.company.status === 'archived' ? [task.company] : []),
                    ...(companies.data ?? []),
                  ]}
                  value={field.value}
                  onChange={field.onChange}
                />
              )}
            />
          )}
        </Field>
        <Field label="Estado" error={e.status?.message} className={task && !task.priority ? 'sm:col-span-2' : ''}>
          {(a) => (
            <Controller
              control={control}
              name="status"
              render={({ field }) => (
                <Select {...a} ref={field.ref} options={STATUS_OPTIONS} value={field.value} onChange={field.onChange} />
              )}
            />
          )}
        </Field>
        {/* Sin `priority` en la respuesta, el backend es anterior y no la admite. */}
        {(!task || task.priority) && (
          <Field label="Prioridad" error={e.priority?.message}>
            {(a) => (
              <Controller
                control={control}
                name="priority"
                render={({ field }) => (
                  <Select
                    {...a}
                    ref={field.ref}
                    options={PRIORITY_OPTIONS}
                    value={field.value}
                    onChange={field.onChange}
                  />
                )}
              />
            )}
          </Field>
        )}
        <Field
          label="Descripción (opcional)"
          error={e.description?.message}
          className="sm:col-span-2"
          hint="Aparece en el reporte de horas."
        >
          {(a) => <Textarea {...a} rows={3} {...register('description')} />}
        </Field>
        <Field
          label="Tarifa por hora (opcional)"
          error={e.rate?.message}
          hint={
            company
              ? `Vacía = tarifa de la empresa (${formatMoney(company.default_hourly_rate, company.currency)})`
              : undefined
          }
        >
          {(a) => <Input {...a} inputMode="decimal" autoComplete="off" {...register('rate')} />}
        </Field>
        <Field label="Fecha límite (opcional)" error={e.due_date?.message}>
          {(a) => (
            <Controller
              control={control}
              name="due_date"
              render={({ field }) => (
                <DateField
                  {...a}
                  ref={field.ref}
                  value={field.value}
                  onChange={field.onChange}
                  placeholder="Sin fecha"
                  clearable
                />
              )}
            />
          )}
        </Field>

        {task && rateChanged && (
          <div className="rounded-[16px] bg-ground px-4 py-3.5 sm:col-span-2">
            <Checkbox label="Aplicar la nueva tarifa también a las horas ya registradas" {...register('apply_rate')} />
            <p className="mt-1.5 pl-6.5 text-[0.8125rem] text-ink-3">
              Si no lo marcas, las horas existentes conservan la tarifa con la que se registraron.
            </p>
          </div>
        )}

        {!task && (
          <fieldset className="rounded-[16px] border-[1.5px] border-line px-4 pt-3 pb-4 sm:col-span-2">
            <legend className="px-1">
              <Checkbox label="Registrar ya las horas trabajadas" {...register('log_now')} />
            </legend>
            {values.log_now && (
              <div className="mt-2 grid grid-cols-2 gap-3 sm:grid-cols-3">
                <Field label="Fecha" error={e.log_date?.message} className="max-sm:col-span-2">
                  {(a) => (
                    <Controller
                      control={control}
                      name="log_date"
                      render={({ field }) => (
                        <DateField {...a} ref={field.ref} value={field.value} onChange={field.onChange} />
                      )}
                    />
                  )}
                </Field>
                {(['log_start', 'log_end'] as const).map((name) => {
                  const start = name === 'log_start';
                  return (
                    <Field
                      key={name}
                      label={start ? 'Inicio' : 'Fin'}
                      error={e[name]?.message}
                      hint={!start && interval?.crossesMidnight ? 'Termina el día siguiente.' : undefined}
                      badge={<NowButton field={start ? 'inicio' : 'fin'} onPick={(time) => set(name, time)} />}
                    >
                      {(a) => (
                        <Controller
                          control={control}
                          name={name}
                          render={({ field }) => (
                            <TimeField
                              {...a}
                              ref={field.ref}
                              title={start ? 'Hora de inicio' : 'Hora de fin'}
                              value={field.value}
                              onChange={field.onChange}
                            />
                          )}
                        />
                      )}
                    </Field>
                  );
                })}
                <div className="col-span-2 sm:col-span-3">
                  <Durations
                    date={values.log_date ?? ''}
                    start={values.log_start ?? ''}
                    end={values.log_end ?? ''}
                    onPick={(end) => set('log_end', end)}
                    onMissingStart={() => setFocus('log_start')}
                  />
                </div>
              </div>
            )}
          </fieldset>
        )}
        <div className="sm:col-span-2">
          <FormError message={formError} />
        </div>
      </form>
    </Dialog>
  );
}
