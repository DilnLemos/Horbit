import { createContext, useCallback, useContext, useMemo, useState, type SubmitEvent, type ReactNode } from 'react';

import { ApiError, errorMessage } from '../../api/client';
import { useCompanies, useDiscardTimer, useStartTimer, useStopTimer, useTimer } from '../../api/hooks';
import type { TimeEntry } from '../../api/types';
import { badTimeMessage, isTime } from '../../lib/clock';
import { formatDateLong, formatTime } from '../../lib/format';
import { localDate, localTime, toInstant } from '../../lib/zoned';
import { usePrefs } from '../../session';
import { Button, ButtonLink } from '../../ui/Button';
import { ConfirmDialog, Dialog } from '../../ui/Dialog';
import { DateField } from '../../ui/DateField';
import { Field, FormError, Input, Textarea } from '../../ui/Field';
import { Segmented } from '../../ui/misc';
import { TimeField } from '../../ui/TimeField';
import { useToast } from '../../ui/Toast';
import { CompanySelect } from '../companies/CompanySelect';
import { ActivityPicker } from '../tasks/ActivityPicker';
import { useElapsed } from './useElapsed';

interface StartPreset {
  taskId?: string;
  companyId?: string;
}

interface TimerApi {
  running: TimeEntry | null;
  /** Desfase del reloj local frente al del servidor; lo usa useTimerElapsed. */
  skewMs: number;
  loading: boolean;
  openStart: (preset?: StartPreset) => void;
  stop: () => void;
  /** Como `stop`, pero el error lo muestra quien llama (sin toast). */
  stopWith: (onError: (error: unknown) => void) => void;
  stopping: boolean;
  /** Cuándo toca el aviso de cronómetro encendido (lo calcula el backend). */
  reminderAt: string | null;
  refetch: () => Promise<unknown>;
  requestDiscard: () => void;
}

const TimerContext = createContext<TimerApi | null>(null);

export function useTimerControls(): TimerApi {
  const ctx = useContext(TimerContext);
  if (!ctx) throw new Error('useTimerControls fuera de TimerProvider');
  return ctx;
}

/**
 * Segundos del cronómetro en marcha. El tic de cada segundo vive en el componente que lo
 * muestra, no en el contexto: así no se re-renderiza cada consumidor (dashboard, listas…).
 */
export function useTimerElapsed(): number {
  const { running, skewMs } = useTimerControls();
  return useElapsed(running?.started_at, skewMs);
}

/** Cronómetro global: un único estado (del servidor) compartido por la barra lateral y el móvil. */
export function TimerProvider({ children }: { children: ReactNode }) {
  const timer = useTimer();
  const running = timer.data?.entry ?? null;
  const skewMs = timer.data?.skew_ms ?? 0;
  const stopMutation = useStopTimer();
  const discardMutation = useDiscardTimer();
  const startMutation = useStartTimer();
  const toast = useToast();

  const [startPreset, setStartPreset] = useState<StartPreset | null>(null);
  const [correcting, setCorrecting] = useState(false);
  const [discarding, setDiscarding] = useState(false);

  const { refetch } = timer;
  const reminderAt = timer.data?.reminder_at ?? null;

  const stopWith = useCallback(
    (onError: (error: unknown) => void) => {
      stopMutation.mutate(
        {},
        {
          onSuccess: () => toast('Registro guardado.'),
          onError: (error) => {
            if (error instanceof ApiError && error.code === 'entry_too_long') setCorrecting(true);
            else if (error instanceof ApiError && error.code === 'no_running_timer') void refetch();
            else onError(error);
          },
        },
      );
    },
    [stopMutation, refetch, toast],
  );
  const stop = useCallback(() => stopWith((error) => toast(errorMessage(error), 'error')), [stopWith, toast]);

  const value = useMemo<TimerApi>(
    () => ({
      running,
      skewMs,
      loading: timer.isPending,
      // Desde una actividad concreta se inicia en un clic; si no, se pregunta qué cronometrar.
      openStart: (preset = {}) =>
        preset.taskId
          ? startMutation.mutate(
              { task_id: preset.taskId },
              {
                onSuccess: () => toast('Cronómetro en marcha.'),
                onError: (error) => toast(errorMessage(error), 'error'),
              },
            )
          : setStartPreset(preset),
      stop,
      stopWith,
      stopping: stopMutation.isPending,
      reminderAt,
      refetch,
      requestDiscard: () => setDiscarding(true),
    }),
    [
      running,
      skewMs,
      timer.isPending,
      stop,
      stopWith,
      stopMutation.isPending,
      reminderAt,
      refetch,
      startMutation,
      toast,
    ],
  );

  return (
    <TimerContext.Provider value={value}>
      {children}
      {startPreset && <StartTimerDialog preset={startPreset} onClose={() => setStartPreset(null)} />}
      {correcting && running && <CorrectEndDialog entry={running} onClose={() => setCorrecting(false)} />}
      <ConfirmDialog
        open={discarding}
        onClose={() => setDiscarding(false)}
        title="¿Descartar el cronómetro?"
        message="El tiempo que lleva en marcha no se guardará."
        confirmLabel="Descartar"
        loading={discardMutation.isPending}
        error={discardMutation.error ? errorMessage(discardMutation.error) : null}
        onConfirm={() =>
          discardMutation.mutate(undefined, {
            onSuccess: () => {
              setDiscarding(false);
              setCorrecting(false);
              toast('Cronómetro descartado.');
            },
          })
        }
      />
    </TimerContext.Provider>
  );
}

function StartTimerDialog({ preset, onClose }: { preset: StartPreset; onClose: () => void }) {
  const companies = useCompanies('active');
  const start = useStartTimer();
  const toast = useToast();

  const [mode, setMode] = useState<'existing' | 'new'>(preset.companyId ? 'new' : 'existing');
  const [taskId, setTaskId] = useState(preset.taskId ?? '');
  const [companyId, setCompanyId] = useState(preset.companyId ?? '');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [fieldError, setFieldError] = useState<Record<string, string>>({});

  const hasActivities = !!companies.data?.some((c) => c.stats.open_tasks_count > 0);
  const hasCompanies = (companies.data?.length ?? 0) > 0;
  // Sin empresas cargadas, la actividad existente es la que dice el error y deja reintentar.
  const effectiveMode = !companies.data ? 'existing' : !hasActivities && !preset.taskId ? 'new' : mode;

  function submit(event: SubmitEvent) {
    event.preventDefault();
    const errors: Record<string, string> = {};
    if (effectiveMode === 'existing' && !taskId) errors.task_id = 'Elige la actividad que vas a cronometrar.';
    if (effectiveMode === 'new' && !companyId) errors.company_id = 'Elige la empresa.';
    if (effectiveMode === 'new' && !title.trim()) errors.title = 'Escribe en qué vas a trabajar.';
    setFieldError(errors);
    if (Object.keys(errors).length > 0) return;
    const body =
      effectiveMode === 'existing'
        ? { task_id: taskId, notes: notes.trim() || undefined }
        : { company_id: companyId, title: title.trim(), notes: notes.trim() || undefined };
    start.mutate(body, {
      onSuccess: () => {
        toast('Cronómetro en marcha.');
        onClose();
      },
      onError: (error) => {
        if (error instanceof ApiError) {
          const next: Record<string, string> = {};
          for (const d of error.details) if (d.field) next[d.field] = d.message;
          setFieldError(next);
        }
      },
    });
  }

  const generalError =
    start.error && !(start.error instanceof ApiError && start.error.details.some((d) => d.field))
      ? errorMessage(start.error)
      : null;

  return (
    <Dialog
      open
      onClose={onClose}
      title="Iniciar cronómetro"
      size="sm"
      footer={
        hasCompanies ? (
          <>
            <Button variant="secondary" onClick={onClose}>
              Cancelar
            </Button>
            <Button variant="primary" type="submit" form="start-timer-form" loading={start.isPending}>
              Iniciar
            </Button>
          </>
        ) : undefined
      }
    >
      {/* Al reintentar vuelve a `pending`: el formulario se queda para no perder el foco. */}
      {companies.isPending && !companies.isFetched ? (
        <p className="text-ink-2">Cargando…</p>
      ) : companies.data && !hasCompanies ? (
        <div className="flex flex-col items-start gap-4">
          <p className="text-ink-2">Para cronometrar necesitas al menos una empresa a la que facturar.</p>
          <ButtonLink to="/app/companies?new=1" variant="primary" onClick={onClose}>
            Crear empresa
          </ButtonLink>
        </div>
      ) : (
        <form id="start-timer-form" onSubmit={submit} className="flex flex-col gap-4" noValidate>
          {hasActivities && (
            <Segmented
              className="w-full! border-transparent! bg-sunken! *:grow"
              label="Qué cronometrar"
              value={effectiveMode}
              onChange={setMode}
              options={[
                { value: 'existing', label: 'Actividad existente' },
                { value: 'new', label: 'Nueva actividad' },
              ]}
            />
          )}
          {effectiveMode === 'existing' ? (
            <ActivityPicker
              companyId={companyId}
              taskId={taskId}
              onChange={(company, task) => {
                setCompanyId(company);
                setTaskId(task);
              }}
              statuses={['pending', 'in_progress']}
              errors={{ task: fieldError.task_id }}
            />
          ) : (
            <>
              <Field label="Empresa" error={fieldError.company_id}>
                {(a) => (
                  <CompanySelect
                    {...a}
                    companies={companies.data ?? []}
                    value={companyId}
                    onChange={(next) => {
                      // La actividad elegida en el otro modo es de la empresa anterior.
                      if (next !== companyId) setTaskId('');
                      setCompanyId(next);
                    }}
                  />
                )}
              </Field>
              <Field label="Actividad" error={fieldError.title}>
                {(a) => (
                  <Input
                    {...a}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    maxLength={200}
                    placeholder="Ej.: Diseño de la página de inicio"
                  />
                )}
              </Field>
            </>
          )}
          <Field label="Nota (opcional)" error={fieldError.notes}>
            {(a) => (
              <Textarea {...a} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={2000} rows={2} />
            )}
          </Field>
          <FormError message={generalError} />
        </form>
      )}
    </Dialog>
  );
}

/** El cronómetro lleva más de 24 h: el backend exige indicar la hora real de fin. */
function CorrectEndDialog({ entry, onClose }: { entry: TimeEntry; onClose: () => void }) {
  const { tz, timeFormat } = usePrefs();
  const stop = useStopTimer();
  const toast = useToast();
  const { requestDiscard } = useTimerControls();
  // Propuesta: 8 h después del inicio, con fecha y hora tomadas del mismo instante (si el
  // cronómetro empezó por la tarde, la propuesta cae al día siguiente, nunca antes del inicio).
  const proposed = new Date(Date.parse(entry.started_at) + 8 * 3600_000).toISOString();
  const [date, setDate] = useState(localDate(proposed, tz));
  const [time, setTime] = useState(localTime(proposed, tz));
  const [missing, setMissing] = useState<{ date?: string; time?: string }>({});

  function submit(event: SubmitEvent) {
    event.preventDefault();
    const errors = {
      date: date ? undefined : 'Indica la fecha.',
      time: isTime(time) ? undefined : time ? badTimeMessage(timeFormat) : 'Indica la hora de fin.',
    };
    setMissing(errors);
    if (errors.date || errors.time) return;
    stop.mutate(
      { ended_at: toInstant(date, time, tz).toISOString() },
      {
        onSuccess: () => {
          toast('Registro guardado con la hora corregida.');
          onClose();
        },
      },
    );
  }

  const error = stop.error instanceof ApiError ? (stop.error.fieldMessage('ended_at') ?? stop.error.message) : null;

  return (
    <Dialog
      open
      onClose={onClose}
      title="¿A qué hora terminaste?"
      size="sm"
      description={
        <>
          El cronómetro de «{entry.task.title}» empezó el{' '}
          {formatDateLong(localDate(entry.started_at, tz)).toLowerCase()} a las{' '}
          {formatTime(entry.started_at, tz, timeFormat)} y lleva más de 24 horas en marcha.
        </>
      }
      footer={
        <>
          <Button variant="danger" onClick={requestDiscard} className="mr-auto">
            Descartar
          </Button>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" form="correct-end-form" loading={stop.isPending}>
            Guardar registro
          </Button>
        </>
      }
    >
      <form id="correct-end-form" onSubmit={submit} className="grid grid-cols-2 gap-4" noValidate>
        <Field label="Fecha de fin" error={missing.date} className="max-sm:col-span-2">
          {(a) => <DateField {...a} value={date} onChange={setDate} />}
        </Field>
        <Field label="Hora de fin" error={missing.time} className="max-sm:col-span-2">
          {(a) => <TimeField {...a} title="Hora de fin" value={time} onChange={setTime} />}
        </Field>
        {error && (
          <p role="alert" className="col-span-2 text-[0.875rem] text-danger">
            {error}
          </p>
        )}
      </form>
    </Dialog>
  );
}
