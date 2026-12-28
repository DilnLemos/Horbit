import { Check, CircleDashed } from 'lucide-react';
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';

import { useCompanies, useRecentTasks, useTasks } from '../../api/hooks';
import type { CompanyRef, Task, TaskRef, TaskStatus } from '../../api/types';
import { formatDayMonth, plural, PRIORITY_LABELS, STATUS_LABELS } from '../../lib/format';
import { Field } from '../../ui/Field';
import { PhaseGlyph, Planet } from '../../ui/misc';
import { Select, type Option } from '../../ui/Select';
import { CompanySelect } from '../companies/CompanySelect';

/** Máximo de actividades que se piden por empresa (el tope de la API). */
export const TASK_SELECT_LIMIT = 500;

export const taskFilters = (companyId: string, statuses: TaskStatus[]) => ({
  company_id: companyId,
  status: statuses,
  limit: TASK_SELECT_LIMIT,
});

interface Known {
  company: CompanyRef;
  task: TaskRef | null;
}

interface Props {
  companyId: string;
  taskId: string;
  onChange: (companyId: string, taskId: string) => void;
  /** Estados que esta pantalla ofrece. */
  statuses: TaskStatus[];
  /** Valor ya guardado: se muestra aunque no se ofrezca. */
  current?: Known;
  /** `true`: se puede dejar sin nada; `'task'`: la empresa es obligatoria y la actividad no. */
  optional?: boolean | 'task';
  /** Texto de «sin actividad». */
  noTaskLabel?: string;
  errors: { company?: string; task?: string };
  companyRef?: Ref<HTMLButtonElement>;
  taskRef?: Ref<HTMLButtonElement>;
}

function summary(task: TaskRef & Partial<Pick<Task, 'priority' | 'due_date'>>): string {
  const parts: string[] = [STATUS_LABELS[task.status]];
  const closed = task.status === 'delivered' || task.status === 'cancelled';
  if (!closed && task.priority) parts.push(`Prioridad ${PRIORITY_LABELS[task.priority].toLowerCase()}`);
  if (task.due_date !== undefined) {
    if (task.due_date) parts.push(`${closed ? '' : 'Límite '}${formatDayMonth(task.due_date)}`);
    else if (!closed) parts.push('Sin fecha');
  }
  return parts.join(' · ');
}

const GROUPS: Partial<Record<TaskStatus, string>> = { delivered: 'Entregadas', cancelled: 'Canceladas' };

function LoadError({ what, onRetry }: { what: string; onRetry: () => void }) {
  return (
    <p role="alert" className="flex flex-wrap items-center gap-x-3 text-[0.8125rem] text-danger">
      <span>No pudimos cargar {what}.</span>
      <button type="button" onClick={onRetry} className="touch-target cursor-pointer font-medium text-ink underline">
        Reintentar
      </button>
    </p>
  );
}

/** Primero la empresa y después sus actividades, con las 3 recientes encima (AC-TIME-16). */
export function ActivityPicker({
  companyId,
  taskId,
  onChange,
  statuses,
  current,
  optional,
  noTaskLabel = 'Sin actividad',
  errors,
  companyRef,
  taskRef,
}: Props) {
  const companies = useCompanies('active');
  const tasks = useTasks(taskFilters(companyId, statuses), !!companyId);
  const recents = useRecentTasks(statuses);
  const [picked, setPicked] = useState<Known>();
  const [openNext, setOpenNext] = useState(false);
  const activity = useRef<HTMLButtonElement>(null);
  useImperativeHandle(taskRef, () => activity.current!);
  const companyControl = useRef<HTMLButtonElement>(null);
  useImperativeHandle(companyRef, () => companyControl.current!);

  // La actividad es obligatoria: tras elegir la empresa, su lista se abre sola.
  useEffect(() => {
    if (!openNext) return;
    setOpenNext(false);
    activity.current?.click();
  }, [openNext]);

  const known = [current, picked].filter((k): k is Known => !!k);
  const list = [...(companies.data ?? [])];
  // Lo guardado manda sobre la lista (nombre o archivado al día); la tarifa sale de la lista.
  for (const { company } of known) {
    const at = list.findIndex((c) => c.id === company.id);
    if (at < 0) list.push(company as (typeof list)[0]);
    else list[at] = { ...list[at]!, ...company };
  }
  const company = list.find((c) => c.id === companyId);

  // De una empresa archivada solo se conserva lo guardado.
  const archived = company?.status === 'archived';
  const failed = !!companyId && !archived && tasks.isError && !tasks.data;
  // Los datos anteriores son de otra empresa: nunca se muestran.
  const loading = !!companyId && !archived && !failed && (!tasks.data || tasks.isPlaceholderData);
  const fetched: (TaskRef & Partial<Task>)[] = companyId && !archived && !loading ? (tasks.data?.items ?? []) : [];
  const items = [...fetched];
  for (const k of known)
    if (k.task && k.company.id === companyId && (k === current || k.task.id === taskId))
      if (!items.some((t) => t.id === k.task!.id)) items.unshift(k.task);

  const options: Option[] = items.map((t) => ({
    value: t.id,
    label: t.title,
    group: GROUPS[t.status],
    icon: <PhaseGlyph status={t.status} />,
    text: (
      <span className="block">
        <span className="block wrap-anywhere">{t.title}</span>
        <span className="block text-[0.8125rem] font-normal text-ink-2">{summary(t)}</span>
      </span>
    ),
  }));
  if (optional) {
    options.unshift({
      value: '',
      label: noTaskLabel,
      icon: <CircleDashed className="size-4" aria-hidden="true" />,
    });
  }
  const total = loading || archived ? 0 : (tasks.data?.total ?? 0);
  const truncated = !loading && !archived && total > (tasks.data?.items.length ?? 0);
  const empty = !loading && !failed && !!companyId && items.length === 0;

  function chooseCompany(next: string) {
    if (next === companyId) return;
    onChange(next, '');
    if (!optional && next) setOpenNext(true);
  }

  return (
    <div className="flex flex-col gap-4">
      {recents.length > 0 && (
        <div role="group" aria-label="Recientes" className="flex flex-col gap-2">
          <span className="text-[0.8125rem] font-medium" aria-hidden="true">
            Recientes
          </span>
          <div className="grid gap-2 sm:grid-cols-3">
            {recents.map((recent) => {
              const on = recent.task.id === taskId;
              return (
                <button
                  key={recent.task.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() => {
                    setPicked(recent);
                    onChange(recent.company.id, recent.task.id);
                  }}
                  className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-[14px] border-[1.5px] px-3 py-2 text-left text-[0.8125rem] leading-snug transition-colors duration-120 ${
                    on ? 'border-ink bg-sunken' : 'border-line hover:border-ink'
                  }`}
                >
                  <Planet color={recent.company.color} className="size-5" />
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 font-medium">{recent.task.title}</span>
                    <span className="block truncate text-ink-2">{recent.company.name}</span>
                  </span>
                  {on && <Check className="size-4 shrink-0" strokeWidth={2.25} aria-hidden="true" />}
                </button>
              );
            })}
          </div>
        </div>
      )}
      {/* Al convertir un bloque el diálogo es estrecho: una debajo de otra. */}
      <div className={`grid gap-4 ${optional === 'task' ? '' : 'sm:grid-cols-[minmax(0,3fr)_minmax(0,5fr)]'}`}>
        <Field label={optional === true ? 'Empresa (opcional)' : 'Empresa'} error={errors.company}>
          {(a) => (
            <CompanySelect
              {...a}
              ref={companyControl}
              rates
              companies={list}
              emptyOption={optional === true ? { value: '', label: 'Sin empresa' } : undefined}
              value={companyId}
              onChange={chooseCompany}
              loading={!companies.data && !companies.isError}
              disabled={companies.isError && list.length === 0}
              emptyText="Aún no tienes empresas."
            />
          )}
        </Field>
        <Field label={optional ? 'Actividad (opcional)' : 'Actividad'} error={errors.task}>
          {(a) => (
            <Select
              {...a}
              ref={activity}
              value={taskId}
              onChange={(next) => {
                // Lo elegido sigue a la vista aunque una recarga deje de ofrecerlo.
                const task = items.find((t) => t.id === next);
                if (task && company) setPicked({ company, task });
                onChange(companyId, next);
              }}
              options={companyId ? options : []}
              disabled={!companyId || failed}
              placeholder={companyId ? (optional ? noTaskLabel : 'Elige una actividad') : 'Elige primero la empresa'}
              loading={loading}
              search
              searchLabel={company ? `Buscar en ${company.name}` : 'Buscar'}
              sheet
              width={368}
              title={
                company && (
                  <div className="flex items-center gap-3 px-1.5 pt-0.5">
                    <Planet color={company.color} className="size-8" />
                    <div className="min-w-0">
                      <p className="display truncate py-0.5 text-[1.625rem] leading-tight">{company.name}</p>
                      <p className="text-[0.8125rem] text-ink-2">
                        {failed
                          ? null
                          : loading
                            ? 'Buscando actividades'
                            : items.length === 0
                              ? 'Sin actividades'
                              : plural(Math.max(total, items.length), 'actividad', 'actividades')}
                      </p>
                    </div>
                  </div>
                )
              }
              emptyText={
                <>
                  <span className="block text-[0.9375rem] font-semibold text-ink">No hay actividades para elegir</span>
                  Crea una en Actividades o elige otra empresa.
                </>
              }
              note={
                truncated ? (
                  `Se muestran las primeras ${TASK_SELECT_LIMIT} actividades de esta empresa.`
                ) : empty && optional ? (
                  <>Crea una en Actividades o elige otra empresa.</>
                ) : undefined
              }
            />
          )}
        </Field>
      </div>
      {companies.isError && !companies.data && (
        <LoadError
          what="las empresas"
          onRetry={() => {
            companyControl.current?.focus();
            void companies.refetch();
          }}
        />
      )}
      {failed && (
        <LoadError
          what="las actividades"
          onRetry={() => {
            activity.current?.focus();
            void tasks.refetch();
          }}
        />
      )}
    </div>
  );
}
