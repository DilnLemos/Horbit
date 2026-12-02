import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo, useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';

import { useChangePassword, useLogout, useUpdateProfile } from '../../api/hooks';
import { CURRENCIES, type CalendarView, type Currency, type TimeFormat } from '../../api/types';
import { CURRENCY_LABELS } from '../../lib/format';
import { applyApiErrors, useDocumentTitle } from '../../lib/forms';
import { moneyToInput, parseMoneyInput } from '../../lib/money';
import { useUser } from '../../session';
import { Button } from '../../ui/Button';
import { Field, FormError, Input, Select } from '../../ui/Field';
import { PageHeader } from '../../ui/misc';
import { useToast } from '../../ui/Toast';

export default function SettingsPage() {
  useDocumentTitle('Configuración');
  const logout = useLogout();
  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <PageHeader title="Configuración" subtitle="Tus datos, tu forma de cobrar y cómo ves el tiempo." />
      <ProfileForm />
      <PasswordForm />
      <Section title="Sesión" description="Cierra la sesión en este navegador.">
        <Button onClick={() => logout.mutate()} loading={logout.isPending}>
          Cerrar sesión
        </Button>
      </Section>
    </div>
  );
}

function Section({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  const id = `section-${title.toLowerCase().replace(/\s+/g, '-')}`;
  return (
    <section aria-labelledby={id} className="grid gap-5 border-t border-line pt-6 md:grid-cols-[14rem_1fr]">
      <div>
        <h2 id={id} className="font-semibold">
          {title}
        </h2>
        {description && <p className="mt-1 text-[0.875rem] text-ink-3">{description}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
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
    <form onSubmit={handleSubmit(onSubmit)} noValidate className="flex flex-col gap-8">
      <Section title="Perfil" description="Aparece en tus cuentas de cobro.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre completo" error={e.full_name?.message} className="sm:col-span-2">
            {(a) => <Input {...a} {...register('full_name')} autoComplete="name" maxLength={120} />}
          </Field>
          <Field
            label="Documento de identidad (opcional)"
            error={e.document_id?.message}
            hint="Cédula o NIT con el que cobras."
          >
            {(a) => <Input {...a} {...register('document_id')} maxLength={40} />}
          </Field>
          <Field label="Correo" hint="El correo de acceso no se puede cambiar.">
            {(a) => <Input {...a} value={user.email} readOnly disabled />}
          </Field>
        </div>
      </Section>

      <Section title="Cobro" description="Valores por defecto para empresas nuevas.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tarifa por hora" error={e.rate?.message}>
            {(a) => <Input {...a} {...register('rate')} inputMode="decimal" autoComplete="off" />}
          </Field>
          <Field label="Moneda" error={e.currency?.message} hint="No cambia la moneda de las empresas existentes.">
            {(a) => (
              <Select {...a} {...register('currency')}>
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {CURRENCY_LABELS[c]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
      </Section>

      <Section title="Tiempo y calendario" description="Con tu zona horaria se decide a qué día pertenece cada hora.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Zona horaria" error={e.timezone?.message} className="sm:col-span-2">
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
          <Field label="Formato de hora" error={e.time_format?.message}>
            {(a) => (
              <Select {...a} {...register('time_format')}>
                <option value="24h">24 horas (14:30)</option>
                <option value="12h">12 horas (2:30 p. m.)</option>
              </Select>
            )}
          </Field>
          <Field label="La semana empieza el" error={e.week_starts_on?.message}>
            {(a) => (
              <Select {...a} {...register('week_starts_on')}>
                <option value="monday">Lunes</option>
                <option value="sunday">Domingo</option>
              </Select>
            )}
          </Field>
          <Field label="Vista inicial del calendario" error={e.calendar_view?.message}>
            {(a) => (
              <Select {...a} {...register('calendar_view')}>
                <option value="month">Mes</option>
                <option value="week">Semana</option>
                <option value="day">Día</option>
              </Select>
            )}
          </Field>
        </div>
        <div className="mt-5 flex flex-col items-start gap-3">
          <FormError message={formError} />
          <Button variant="primary" type="submit" loading={update.isPending} disabled={!formState.isDirty}>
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
    <Section title="Contraseña" description="Cambiarla cierra tus otras sesiones.">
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
        <div className="flex flex-col items-start gap-3 sm:col-span-2">
          <FormError message={formError} />
          <Button type="submit" loading={change.isPending}>
            Cambiar contraseña
          </Button>
        </div>
      </form>
    </Section>
  );
}
