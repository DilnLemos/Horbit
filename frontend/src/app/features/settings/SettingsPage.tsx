import { zodResolver } from '@hookform/resolvers/zod';
import {
  Bell,
  Check,
  Clock3,
  Download,
  FileText,
  LockKeyhole,
  LogOut,
  Trash2,
  TriangleAlert,
  UserRound,
} from 'lucide-react';
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Controller, useForm, type UseFormRegisterReturn } from 'react-hook-form';
import { z } from 'zod';

import { ApiError, errorMessage } from '../../api/client';
import { useChangePassword, useDeleteAccount, useExportData, useLogout, useUpdateProfile } from '../../api/hooks';
import { CURRENCIES, type CalendarView, type Currency, type TimeFormat } from '../../api/types';
import { applyApiErrors, useDocumentTitle } from '../../lib/forms';
import { moneyToInput, parseMoneyInput } from '../../lib/money';
import { newPasswordSchema } from '../../lib/password';
import { useUser } from '../../session';
import { Button } from '../../ui/Button';
import { ConfirmDialog } from '../../ui/Dialog';
import { Field, FieldError, FormError, Input } from '../../ui/Field';
import { Select, type Option } from '../../ui/Select';
import { TimeField } from '../../ui/TimeField';
import { offsetMinutes } from '../../lib/zoned';
import { PasswordChecklist, PasswordInput } from '../../ui/PasswordInput';
import { PageHeader } from '../../ui/misc';
import { useToast } from '../../ui/Toast';
import { EmailStatusChip, ResendVerificationButton } from '../shell/EmailVerification';
import { remindersSchema, toReminderPreferences, toReminderValues, type ReminderValues } from './reminders';

const SECTIONS = [
  { id: 'perfil', label: 'Perfil', icon: UserRound },
  { id: 'cobro', label: 'Cobro', icon: FileText },
  { id: 'tiempo', label: 'Tiempo y calendario', icon: Clock3 },
  { id: 'recordatorios', label: 'Recordatorios', icon: Bell },
  { id: 'contrasena', label: 'Contraseña', icon: LockKeyhole },
  { id: 'datos', label: 'Tus datos', icon: Download },
  { id: 'sesion', label: 'Sesión', icon: LogOut },
  { id: 'peligro', label: 'Zona de peligro', icon: TriangleAlert },
] as const;

export default function SettingsPage() {
  useDocumentTitle('Configuración');
  const logout = useLogout();
  // Mientras Render despliega, el backend puede no enviar aún los recordatorios.
  const hasReminders = useUser().preferences.timer_reminder_minutes !== undefined;
  const sections = SECTIONS.filter((x) => x.id !== 'recordatorios' || hasReminders);
  const active = useActiveSection(sections.map((x) => x.id));
  // Los correos enlazan a `#recordatorios`: la página se pinta después de que el navegador lo busque.
  useEffect(() => {
    const id = window.location.hash.slice(1);
    if (id) document.getElementById(id)?.scrollIntoView();
  }, []);
  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Configuración" subtitle="Tu perfil, cómo cobras y cómo ves el tiempo." />
      <div className="grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)] xl:grid-cols-[14rem_minmax(0,1fr)]">
        <nav aria-label="Secciones de configuración" className="max-lg:hidden">
          <ul className="sticky top-6 flex flex-col gap-1">
            {sections.map(({ id, label, icon: Icon }) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  aria-current={active === id ? 'location' : undefined}
                  className={`flex h-10 items-center gap-3 rounded-full border-[1.5px] px-4 text-[0.875rem] transition-colors duration-120 ${
                    active === id
                      ? `${id === 'peligro' ? 'border-danger text-danger' : 'border-ink text-ink'} bg-surface font-medium`
                      : `border-transparent ${id === 'peligro' ? 'text-danger' : 'text-ink-2 hover:text-ink'}`
                  }`}
                >
                  <Icon className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <div className="flex min-w-0 flex-col gap-5">
          <ProfileForm />
          {hasReminders && <RemindersForm />}
          <PasswordForm />
          <DataSection />
          <Section id="sesion" title="Sesión">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <p className="text-[0.9375rem] text-ink-2">
                Cierra la sesión en este navegador. Tus datos quedan guardados.
              </p>
              <Button
                variant="danger"
                onClick={() => logout.mutate()}
                loading={logout.isPending}
                icon={<LogOut className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />}
              >
                Cerrar sesión
              </Button>
            </div>
          </Section>
          <DangerZone />
        </div>
      </div>
    </div>
  );
}

/** Sección visible en pantalla, para marcarla en el índice lateral. */
function useActiveSection(ids: readonly string[]): string {
  const [active, setActive] = useState(ids[0]);
  useEffect(() => {
    const visible = new Map<string, number>();
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) visible.set(e.target.id, e.isIntersecting ? e.intersectionRatio : 0);
        const best = ids.find((id) => (visible.get(id) ?? 0) > 0);
        if (best) setActive(best);
      },
      { rootMargin: '-10% 0px -55% 0px', threshold: [0, 0.01] },
    );
    ids.forEach((id) => {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    });
    return () => io.disconnect();
  }, [ids.join()]);
  return active;
}

function Section({
  id,
  title,
  description,
  tone = 'default',
  children,
}: {
  id: string;
  title: string;
  description?: string;
  /** `danger`: acciones irreversibles; borde y título en el color de peligro. */
  tone?: 'default' | 'danger';
  children: ReactNode;
}) {
  const danger = tone === 'danger';
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className={`scroll-mt-6 rounded-[var(--radius-space)] bg-surface p-5 sm:p-7 ${danger ? 'border-[1.5px] border-danger/60' : ''}`}
    >
      <h2
        id={`${id}-title`}
        className={`flex items-center gap-2.5 text-[1.375rem] leading-tight font-semibold tracking-[-0.01em] ${danger ? 'text-danger' : ''}`}
      >
        {danger && <TriangleAlert className="size-[22px] shrink-0" strokeWidth={1.75} aria-hidden="true" />}
        {title}
      </h2>
      {description && <p className="mt-1 text-[0.8125rem] text-ink-2">{description}</p>}
      <div className="mt-6 min-w-0">{children}</div>
    </section>
  );
}

/** Opciones excluyentes como pastillas (radios nativos: flechas del teclado incluidas). */
function Choice({
  legend,
  options,
  error,
  hint,
  ...input
}: {
  legend: string;
  options: { value: string; label: string }[];
  error?: string;
  hint?: string;
} & UseFormRegisterReturn) {
  const hintId = useId();
  return (
    <fieldset aria-describedby={hint || error ? hintId : undefined}>
      <legend className="mb-2 text-[0.8125rem] font-medium">{legend}</legend>
      <div className="inline-flex rounded-full border-[1.5px] border-ink bg-surface p-1">
        {options.map((o) => (
          <label key={o.value} className="relative">
            <input type="radio" value={o.value} {...input} className="peer sr-only" />
            <span className="flex h-9 cursor-pointer items-center rounded-full px-4 text-[0.8125rem] font-medium text-ink-2 transition-colors duration-160 peer-checked:bg-action peer-checked:text-on-action peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-solar hover:text-ink peer-checked:hover:text-on-action">
              {o.label}
            </span>
          </label>
        ))}
      </div>
      {(error || hint) && (
        <p id={hintId} className={`mt-2 text-[0.75rem] ${error ? 'text-danger' : 'text-ink-2'}`}>
          {error ?? hint}
        </p>
      )}
    </fieldset>
  );
}

const profileSchema = z.object({
  full_name: z.string().trim().min(1, 'Escribe tu nombre.').max(120, 'Máximo 120 caracteres.'),
  document_id: z.string().max(40, 'Máximo 40 caracteres.'),
  rate: z.string().refine((v) => parseMoneyInput(v) !== null, 'Escribe una tarifa válida, p. ej. 50.000.'),
  currency: z.enum(CURRENCIES as [Currency, ...Currency[]]),
  timezone: z.string().min(1, 'Elige tu zona horaria.'),
  time_format: z.enum(['24h', '12h']),
  week_starts_on: z.enum(['monday', 'sunday']),
  calendar_view: z.enum(['month', 'week', 'day']),
});
type ProfileValues = z.infer<typeof profileSchema>;

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

const REGIONS: Record<string, string> = {
  America: 'América',
  Antarctica: 'Antártida',
  Arctic: 'Ártico',
  Indian: 'Índico',
  Europe: 'Europa',
  Africa: 'África',
  Pacific: 'Pacífico',
  Atlantic: 'Atlántico',
};

/** Ciudad, región y desfase de hoy; el valor guardado sigue siendo el identificador IANA. */
function zoneOption(zone: string): Option {
  const parts = zone.replace(/_/g, ' ').split('/');
  const city = parts.at(-1)!;
  const region = parts.length > 1 ? (REGIONS[parts[0]!] ?? parts[0]!) : '';
  const minutes = offsetMinutes(new Date(), zone);
  const [h, m] = [Math.trunc(Math.abs(minutes) / 60), Math.abs(minutes) % 60];
  const gmt = `GMT${minutes < 0 ? '−' : '+'}${h}${m ? `:${String(m).padStart(2, '0')}` : ''}`;
  return {
    value: zone,
    label: city,
    keywords: `${zone} ${zone.replace(/_/g, ' ')} ${region}`,
    hint: gmt,
    text: (
      <span className="block">
        {city}
        <span className="block text-[0.8125rem] font-normal text-ink-2">{region}</span>
      </span>
    ),
  };
}

function timezones(current: string): string[] {
  const list = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];
  return list.includes(current) ? list : [current, ...list];
}

function ProfileForm() {
  const user = useUser();
  const update = useUpdateProfile();
  const toast = useToast();
  const [formError, setFormError] = useState<string | null>(null);
  const zoneOptions = useMemo(() => timezones(user.timezone).map(zoneOption), [user.timezone]);
  const { register, handleSubmit, setError, control, formState, reset, watch } = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      full_name: user.full_name,
      document_id: user.document_id ?? '',
      rate: moneyToInput(user.default_hourly_rate),
      currency: user.currency,
      timezone: user.timezone,
      time_format: user.preferences.time_format,
      week_starts_on: user.preferences.week_starts_on,
      calendar_view: user.preferences.calendar_view,
    },
  });

  function onSubmit(v: ProfileValues) {
    setFormError(null);
    update.mutate(
      {
        full_name: v.full_name.trim(),
        document_id: v.document_id.trim() || null,
        default_hourly_rate: parseMoneyInput(v.rate)!,
        currency: v.currency,
        timezone: v.timezone,
        preferences: {
          time_format: v.time_format as TimeFormat,
          week_starts_on: v.week_starts_on,
          calendar_view: v.calendar_view as CalendarView,
        },
      },
      {
        onSuccess: (saved) => {
          toast('Cambios guardados.');
          reset({ ...v, full_name: saved.full_name });
        },
        onError: (error) =>
          setFormError(
            applyApiErrors(error, setError, {
              default_hourly_rate: 'rate',
              'preferences.time_format': 'time_format',
              'preferences.week_starts_on': 'week_starts_on',
              'preferences.calendar_view': 'calendar_view',
            }),
          ),
      },
    );
  }

  const e = formState.errors;
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-5">
      <Section id="perfil" title="Perfil" description="Así apareces como prestador en tus cuentas de cobro.">
        <div className="mb-6 flex items-center gap-4">
          <span
            className="grid size-14 shrink-0 place-items-center rounded-full bg-[#c5a6ff] text-[1.125rem] font-semibold text-[#0d0d12]"
            aria-hidden="true"
          >
            {initials(user.full_name)}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[1.0625rem] font-semibold">{user.full_name}</p>
            <p className="text-[0.75rem] text-ink-2">
              {user.currency} · {user.timezone.replace(/_/g, ' ')} · semana desde el{' '}
              {user.preferences.week_starts_on === 'monday' ? 'lunes' : 'domingo'}
            </p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre completo" error={e.full_name?.message} hint="Aparece en la cuenta de cobro.">
            {(a) => <Input {...a} {...register('full_name')} autoComplete="name" maxLength={120} />}
          </Field>
          <Field
            label="Documento de identidad (opcional)"
            error={e.document_id?.message}
            hint="Aparece junto a tu nombre como prestador."
          >
            {(a) => <Input {...a} {...register('document_id')} maxLength={40} />}
          </Field>
          <Field
            label="Correo"
            badge={<EmailStatusChip />}
            hint="Es tu usuario para entrar; no se puede cambiar aquí."
            className="sm:col-span-2"
          >
            {(a) => <Input {...a} value={user.email} readOnly disabled />}
          </Field>
          {user.email_verified_at === null && (
            <div className="sm:col-span-2">
              <ResendVerificationButton announce={false} />
            </div>
          )}
        </div>
      </Section>

      <Section id="cobro" title="Cobro" description="Valores por defecto para empresas nuevas.">
        <div className="grid items-start gap-4 sm:grid-cols-2">
          <Field label="Tarifa por hora" error={e.rate?.message} hint="Se propone al crear una empresa.">
            {(a) => <Input {...a} {...register('rate')} inputMode="decimal" autoComplete="off" />}
          </Field>
          <Choice
            legend="Moneda"
            hint="Cada empresa puede tener la suya."
            error={e.currency?.message}
            options={CURRENCIES.map((c) => ({ value: c, label: c }))}
            {...register('currency')}
          />
        </div>
      </Section>

      <Section id="tiempo" title="Tiempo y calendario">
        <div className="flex flex-col gap-6">
          <Field
            label="Zona horaria"
            error={e.timezone?.message}
            hint="Las horas se guardan en UTC y se muestran en tu zona."
          >
            {(a) => (
              <Controller
                control={control}
                name="timezone"
                render={({ field }) => (
                  <Select
                    {...a}
                    ref={field.ref}
                    value={field.value}
                    onChange={field.onChange}
                    options={zoneOptions}
                    search
                    searchLabel="Buscar ciudad o región"
                    sheet
                  />
                )}
              />
            )}
          </Field>
          <div className="flex flex-wrap gap-x-8 gap-y-5">
            <Choice
              legend="Formato de hora"
              error={e.time_format?.message}
              options={[
                { value: '24h', label: '24 h' },
                { value: '12h', label: '12 h' },
              ]}
              {...register('time_format')}
            />
            <Choice
              legend="La semana empieza el"
              error={e.week_starts_on?.message}
              options={[
                { value: 'monday', label: 'Lunes' },
                { value: 'sunday', label: 'Domingo' },
              ]}
              {...register('week_starts_on')}
            />
            <Choice
              legend="Vista inicial del calendario"
              error={e.calendar_view?.message}
              options={[
                { value: 'month', label: 'Mes' },
                { value: 'week', label: 'Semana' },
                { value: 'day', label: 'Día' },
              ]}
              {...register('calendar_view')}
            />
          </div>
        </div>
        <FormError message={formError} className="max-sm:mt-5" />
        <div className="mt-7 flex flex-wrap items-center justify-end gap-3 border-t border-line pt-5">
          <p
            className="flex items-center gap-2 text-[0.8125rem] font-medium text-warning max-sm:w-full sm:mr-auto"
            aria-live="polite"
          >
            {formState.isDirty && (
              <>
                <span className="size-2 rounded-full bg-warning" aria-hidden="true" /> Tienes cambios sin guardar
              </>
            )}
          </p>
          <Button variant="ghost" onClick={() => reset()} disabled={!formState.isDirty || update.isPending}>
            Descartar
          </Button>
          <Button
            variant="primary"
            type="submit"
            loading={update.isPending}
            disabled={!formState.isDirty}
            icon={<Check className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />}
          >
            Guardar cambios
          </Button>
        </div>
      </Section>
    </form>
  );
}

const ON_OFF = (on: string, off: string) => [
  { value: 'on', label: on },
  { value: 'off', label: off },
];

/** Recordatorios (AC-SET-13 y 14): formulario propio para que un error aquí no bloquee el perfil. */
function RemindersForm() {
  const user = useUser();
  const update = useUpdateProfile();
  const toast = useToast();
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, setError, control, formState, reset, watch } = useForm<ReminderValues>({
    resolver: zodResolver(remindersSchema),
    defaultValues: toReminderValues(user.preferences),
  });
  const thresholdId = useId();

  function onSubmit(v: ReminderValues) {
    setFormError(null);
    update.mutate(
      { preferences: toReminderPreferences(v) },
      {
        onSuccess: () => {
          toast('Recordatorios guardados.');
          reset(v);
        },
        onError: (error) =>
          setFormError(
            applyApiErrors(error, setError, {
              'preferences.timer_reminder_minutes': 'hours',
              'preferences.blocks_reminder_time': 'time',
            }),
          ),
      },
    );
  }

  const e = formState.errors;
  const threshold = {
    type: 'number',
    min: 0,
    inputMode: 'numeric',
    'aria-invalid': !!e.hours,
    'aria-describedby': `${thresholdId}-note`,
  } as const;
  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <Section id="recordatorios" title="Recordatorios">
        <div className="flex flex-col gap-6">
          {user.email_verified_at === null && (
            <div className="flex flex-col items-start gap-3 rounded-[var(--radius-field)] bg-warning-soft px-3.5 py-3">
              <p className="text-[0.875rem] font-medium">
                Los correos de recordatorio no te llegarán hasta que confirmes tu correo.
              </p>
              <ResendVerificationButton announce={false} />
            </div>
          )}
          <Choice
            legend="Aviso de cronómetro encendido"
            options={ON_OFF('Activado', 'Desactivado')}
            {...register('timer')}
          />
          {watch('timer') === 'on' && (
            <>
              <fieldset>
                <legend className="sr-only">Avisarme cuando el cronómetro lleve</legend>
                <div className="grid max-w-sm grid-cols-2 gap-4">
                  <label className="flex flex-col gap-2 text-[0.8125rem] font-medium">
                    Horas en marcha
                    <Input {...threshold} {...register('hours')} />
                  </label>
                  <label className="flex flex-col gap-2 text-[0.8125rem] font-medium">
                    Minutos
                    <Input {...threshold} {...register('minutes')} />
                  </label>
                </div>
                <div id={`${thresholdId}-note`} className="mt-2">
                  {e.hours ? (
                    <FieldError>{e.hours.message}</FieldError>
                  ) : (
                    <p className="text-[0.8125rem] text-ink-2">
                      Entre 30 min y 23 h. Si no respondes en 10 minutos, te escribimos un correo.
                    </p>
                  )}
                </div>
              </fieldset>
              <Choice legend="Campana del aviso" options={ON_OFF('Con sonido', 'Silenciada')} {...register('chime')} />
            </>
          )}
          <Choice
            legend="Correo diario de bloques sin registrar"
            options={ON_OFF('Activado', 'Desactivado')}
            {...register('blocks')}
          />
          {watch('blocks') === 'on' && (
            <Field
              label="Hora del correo"
              error={e.time?.message}
              hint="En tu zona horaria. Solo sale si hay bloques terminados sin registrar."
              className="max-w-[12rem]"
            >
              {(a) => (
                <Controller
                  control={control}
                  name="time"
                  render={({ field }) => (
                    <TimeField
                      {...a}
                      ref={field.ref}
                      title="Hora del correo"
                      value={field.value}
                      onChange={field.onChange}
                    />
                  )}
                />
              )}
            </Field>
          )}
        </div>
        <FormError message={formError} className="max-sm:mt-5" />
        <div className="mt-7 flex justify-end border-t border-line pt-5">
          <Button
            variant="primary"
            type="submit"
            loading={update.isPending}
            disabled={!formState.isDirty}
            icon={<Check className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />}
          >
            Guardar cambios
          </Button>
        </div>
      </Section>
    </form>
  );
}

const passwordSchema = z
  .object({
    current_password: z.string().min(1, 'Escribe tu contraseña actual.'),
    new_password: newPasswordSchema,
    confirm: z.string(),
  })
  .refine((v) => v.new_password === v.confirm, { path: ['confirm'], message: 'Las contraseñas no coinciden.' });
type PasswordValues = z.infer<typeof passwordSchema>;

function PasswordForm() {
  const user = useUser();
  const change = useChangePassword();
  const toast = useToast();
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, setError, formState, reset, watch } = useForm<PasswordValues>({
    resolver: zodResolver(passwordSchema),
    defaultValues: { current_password: '', new_password: '', confirm: '' },
  });

  function onSubmit(v: PasswordValues) {
    setFormError(null);
    change.mutate(
      { current_password: v.current_password, new_password: v.new_password },
      {
        onSuccess: () => {
          toast('Contraseña actualizada.');
          reset();
        },
        onError: (error) => setFormError(applyApiErrors(error, setError)),
      },
    );
  }

  const e = formState.errors;
  const newPassword = watch('new_password');
  const rulesId = useId();
  return (
    <Section id="contrasena" title="Contraseña" description="Cambiarla cierra tus otras sesiones.">
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4 sm:grid-cols-2">
        {/* Para que los gestores de contraseñas sepan de qué cuenta es la nueva contraseña. */}
        <input type="email" name="username" autoComplete="username" value={user.email} readOnly hidden />
        <Field label="Contraseña actual" error={e.current_password?.message} className="sm:col-span-2">
          {(a) => <PasswordInput {...a} autoComplete="current-password" {...register('current_password')} />}
        </Field>
        <Field label="Nueva contraseña" error={e.new_password?.message}>
          {(a) => (
            <>
              <PasswordInput
                {...a}
                aria-describedby={[a['aria-describedby'], rulesId].filter(Boolean).join(' ')}
                autoComplete="new-password"
                {...register('new_password')}
              />
              <PasswordChecklist id={rulesId} value={newPassword} showErrors={!!e.new_password} />
            </>
          )}
        </Field>
        <Field label="Repite la nueva contraseña" error={e.confirm?.message}>
          {(a) => <PasswordInput {...a} autoComplete="new-password" {...register('confirm')} />}
        </Field>
        <div className="flex flex-col items-end gap-3 sm:col-span-2">
          <FormError message={formError} />
          <Button
            type="submit"
            loading={change.isPending}
            icon={<LockKeyhole className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />}
          >
            Cambiar contraseña
          </Button>
        </div>
      </form>
    </Section>
  );
}

/** Exportación de los datos del usuario (L-09): un ZIP con un CSV por tabla. */
function DataSection() {
  const exportData = useExportData();
  const toast = useToast();
  return (
    <Section
      id="datos"
      title="Tus datos"
      description="Una copia de todo lo que guardas en Horbit, cuando la necesites."
    >
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="max-w-[52ch] text-[0.9375rem] text-ink-2">
            Descarga un ZIP con tu perfil, empresas, actividades, registros de tiempo y bloques planificados en archivos
            CSV. Se abren en Excel, Google Sheets o Numbers.
          </p>
          <Button
            onClick={() => exportData.mutate(undefined, { onSuccess: () => toast('Tus datos se descargaron.') })}
            loading={exportData.isPending}
            icon={<Download className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />}
          >
            Descargar mis datos
          </Button>
        </div>
        <FormError message={exportData.error ? errorMessage(exportData.error) : null} />
      </div>
    </Section>
  );
}

/**
 * Eliminar la cuenta (L-09, derecho de supresión). Exige escribir el correo y la contraseña
 * actual; el servidor borra todo en una transacción y la página vuelve a la portada.
 */
function DangerZone() {
  const user = useUser();
  const remove = useDeleteAccount();
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState('');
  const [passwordError, setPasswordError] = useState<string>();
  const [error, setError] = useState<string | null>(null);
  const passwordInput = useRef<HTMLInputElement>(null);

  function close() {
    if (remove.isPending) return;
    setOpen(false);
    setPassword('');
    setPasswordError(undefined);
    setError(null);
    remove.reset();
  }

  function focusPassword() {
    passwordInput.current?.focus();
    passwordInput.current?.select();
  }

  function confirm() {
    setError(null);
    if (!password) {
      setPasswordError('Escribe tu contraseña para continuar.');
      focusPassword();
      return;
    }
    setPasswordError(undefined);
    remove.mutate(password, {
      onError: (err) => {
        if (err instanceof ApiError && err.code === 'invalid_current_password') {
          setPasswordError(err.fieldMessage('password') ?? err.message);
          focusPassword();
        } else if (err instanceof ApiError && err.status === 429) {
          setError('Demasiados intentos con una contraseña incorrecta. Espera unos minutos e inténtalo de nuevo.');
        } else {
          setError(errorMessage(err));
        }
      },
    });
  }

  return (
    <>
      <Section id="peligro" title="Zona de peligro" tone="danger" description="Acciones que no se pueden deshacer.">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="max-w-[52ch] text-[0.9375rem] text-ink-2">
            <h3 className="text-[1rem] font-semibold text-ink">Eliminar cuenta</h3>
            <p className="mt-1">
              Borra para siempre tu cuenta y todo lo que guardaste: empresas, actividades, registros de tiempo y bloques
              planificados. Si quieres conservarlos,{' '}
              <a href="#datos" className="font-medium text-ink underline underline-offset-4 hover:text-ink-2">
                descarga tus datos
              </a>{' '}
              antes.
            </p>
          </div>
          <Button
            variant="danger"
            onClick={() => setOpen(true)}
            icon={<Trash2 className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />}
          >
            Eliminar cuenta
          </Button>
        </div>
      </Section>
      <ConfirmDialog
        open={open}
        onClose={close}
        onConfirm={confirm}
        title="¿Eliminar tu cuenta?"
        confirmLabel="Eliminar cuenta"
        loading={remove.isPending}
        typeToConfirm={user.email}
        error={error}
        message={
          // El formulario solo da contexto a los gestores de contraseñas y el foco inicial; Enter no
          // elimina nada: la acción exige escribir el correo y pulsar el botón.
          <form onSubmit={(e) => e.preventDefault()} noValidate className="flex flex-col gap-4">
            <p>
              Se borrarán para siempre tu perfil, tus empresas, actividades, registros de tiempo y bloques planificados,
              y se cerrarán todas tus sesiones.{' '}
              <strong className="font-semibold text-danger">No se puede deshacer.</strong>
            </p>
            <Field label="Tu contraseña actual" error={passwordError}>
              {(a) => (
                <Input
                  {...a}
                  ref={passwordInput}
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => {
                    setPassword(e.target.value);
                    if (passwordError) setPasswordError(undefined);
                  }}
                />
              )}
            </Field>
            <input type="email" name="username" autoComplete="username" value={user.email} readOnly hidden />
          </form>
        }
      />
    </>
  );
}
