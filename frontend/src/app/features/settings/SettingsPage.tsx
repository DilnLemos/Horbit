import { zodResolver } from '@hookform/resolvers/zod';
import { Check, Clock3, FileText, LockKeyhole, LogOut, UserRound } from 'lucide-react';
import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';
import { useForm, type UseFormRegisterReturn } from 'react-hook-form';
import { z } from 'zod';

import { useChangePassword, useLogout, useUpdateProfile } from '../../api/hooks';
import { CURRENCIES, type CalendarView, type Currency, type TimeFormat } from '../../api/types';
import { applyApiErrors, useDocumentTitle } from '../../lib/forms';
import { moneyToInput, parseMoneyInput } from '../../lib/money';
import { useUser } from '../../session';
import { Button } from '../../ui/Button';
import { Field, FormError, Input, Select } from '../../ui/Field';
import { PageHeader } from '../../ui/misc';
import { useToast } from '../../ui/Toast';

const SECTIONS = [
  { id: 'perfil', label: 'Perfil', icon: UserRound },
  { id: 'cobro', label: 'Cobro', icon: FileText },
  { id: 'tiempo', label: 'Tiempo y calendario', icon: Clock3 },
  { id: 'contrasena', label: 'Contraseña', icon: LockKeyhole },
  { id: 'sesion', label: 'Sesión', icon: LogOut },
] as const;

export default function SettingsPage() {
  useDocumentTitle('Configuración');
  const logout = useLogout();
  const active = useActiveSection(SECTIONS.map((x) => x.id));
  return (
    <div className="flex flex-col gap-8">
      <PageHeader title="Configuración" subtitle="Tu perfil, cómo cobras y cómo ves el tiempo." />
      <div className="grid gap-6 lg:grid-cols-[13rem_minmax(0,1fr)] xl:grid-cols-[14rem_minmax(0,1fr)]">
        <nav aria-label="Secciones de configuración" className="max-lg:hidden">
          <ul className="sticky top-6 flex flex-col gap-1">
            {SECTIONS.map(({ id, label, icon: Icon }) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  aria-current={active === id ? 'location' : undefined}
                  className={`flex h-10 items-center gap-3 rounded-full border-[1.5px] px-4 text-[0.875rem] transition-colors duration-120 ${
                    active === id
                      ? 'border-ink bg-surface font-medium text-ink'
                      : 'border-transparent text-ink-2 hover:text-ink'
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
          <PasswordForm />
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
  children,
}: {
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={`${id}-title`}
      className="scroll-mt-6 rounded-[var(--radius-space)] bg-surface p-5 sm:p-7"
    >
      <h2 id={`${id}-title`} className="text-[1.375rem] leading-tight font-semibold tracking-[-0.01em]">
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

function timezones(current: string): string[] {
  const list = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [];
  return list.includes(current) ? list : [current, ...list];
}

function ProfileForm() {
  const user = useUser();
  const update = useUpdateProfile();
  const toast = useToast();
  const [formError, setFormError] = useState<string | null>(null);
  const zones = useMemo(() => timezones(user.timezone), [user.timezone]);
  const { register, handleSubmit, setError, formState, reset } = useForm<ProfileValues>({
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
          <Field label="Correo" hint="Es tu usuario para entrar; no se puede cambiar aquí." className="sm:col-span-2">
            {(a) => <Input {...a} value={user.email} readOnly disabled />}
          </Field>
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
              <Select {...a} {...register('timezone')}>
                {zones.map((z) => (
                  <option key={z} value={z}>
                    {z.replace(/_/g, ' ')}
                  </option>
                ))}
              </Select>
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
        <FormError message={formError} />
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

const passwordSchema = z
  .object({
    current_password: z.string().min(1, 'Escribe tu contraseña actual.'),
    new_password: z.string().min(8, 'Usa al menos 8 caracteres.').max(128, 'Máximo 128 caracteres.'),
    confirm: z.string(),
  })
  .refine((v) => v.new_password === v.confirm, { path: ['confirm'], message: 'Las contraseñas no coinciden.' });
type PasswordValues = z.infer<typeof passwordSchema>;

function PasswordForm() {
  const user = useUser();
  const change = useChangePassword();
  const toast = useToast();
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, setError, formState, reset } = useForm<PasswordValues>({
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
  return (
    <Section id="contrasena" title="Contraseña" description="Mínimo 8 caracteres. Cambiarla cierra tus otras sesiones.">
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="grid gap-4 sm:grid-cols-2">
        {/* Para que los gestores de contraseñas sepan de qué cuenta es la nueva contraseña. */}
        <input type="email" name="username" autoComplete="username" value={user.email} readOnly hidden />
        <Field label="Contraseña actual" error={e.current_password?.message} className="sm:col-span-2">
          {(a) => <Input {...a} type="password" autoComplete="current-password" {...register('current_password')} />}
        </Field>
        <Field label="Nueva contraseña" error={e.new_password?.message} hint="Mínimo 8 caracteres.">
          {(a) => <Input {...a} type="password" autoComplete="new-password" {...register('new_password')} />}
        </Field>
        <Field label="Repite la nueva contraseña" error={e.confirm?.message}>
          {(a) => <Input {...a} type="password" autoComplete="new-password" {...register('confirm')} />}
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
