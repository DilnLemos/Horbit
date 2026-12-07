import { useState, type ChangeEvent, type SubmitEvent, type ReactNode } from 'react';
import { z } from 'zod';

import { api, ApiError, errorMessage } from '../../app/api/client';
import { passwordMissingMessage } from '../../app/lib/password';
import { PasswordChecklist, PasswordInput } from '../../app/ui/PasswordInput';

export type AuthMode = 'login' | 'register' | 'forgot' | 'reset';

/** Solo se permite volver a rutas internas de la app (evita redirecciones abiertas). */
export function safeNext(raw: string | null): string {
  // Solo rutas de la app: «/app», «/app/…» o «/app?…»; nada de «/application», «//host»,
  // barras invertidas ni segmentos «..» que salgan de /app al normalizarse.
  const inApp = !!raw && (raw === '/app' || raw.startsWith('/app/') || raw.startsWith('/app?'));
  if (inApp && !raw.includes('\\') && !/(^|\/)\.\.(\/|\?|#|$)/.test(raw.split('?')[0])) return raw;
  return '/app/dashboard';
}

interface FieldDef {
  name: string;
  label: string;
  type: string;
  autoComplete: string;
  hint?: string;
  /** Contraseña nueva: muestra la lista de requisitos en vivo. */
  checklist?: boolean;
}

const MISMATCH = 'Las contraseñas no coinciden.';
const CONFIRM_FIELD: FieldDef = {
  name: 'confirm_password',
  label: 'Repite la contraseña',
  type: 'password',
  autoComplete: 'new-password',
};

const FIELDS: Record<AuthMode, FieldDef[]> = {
  login: [
    { name: 'email', label: 'Correo', type: 'email', autoComplete: 'email' },
    { name: 'password', label: 'Contraseña', type: 'password', autoComplete: 'current-password' },
  ],
  register: [
    {
      name: 'full_name',
      label: 'Nombre completo',
      type: 'text',
      autoComplete: 'name',
      hint: 'Aparecerá en tus cuentas de cobro.',
    },
    { name: 'email', label: 'Correo', type: 'email', autoComplete: 'email' },
    {
      name: 'password',
      label: 'Contraseña',
      type: 'password',
      autoComplete: 'new-password',
      checklist: true,
    },
    CONFIRM_FIELD,
  ],
  forgot: [{ name: 'email', label: 'Correo', type: 'email', autoComplete: 'email' }],
  reset: [
    {
      name: 'password',
      label: 'Nueva contraseña',
      type: 'password',
      autoComplete: 'new-password',
      checklist: true,
    },
    CONFIRM_FIELD,
  ],
};

const SUBMIT: Record<AuthMode, string> = {
  login: 'Iniciar sesión',
  register: 'Crear cuenta',
  forgot: 'Enviar instrucciones',
  reset: 'Guardar contraseña',
};

export const TERMS_REQUIRED = 'Debes aceptar la política de tratamiento de datos y los términos para crear tu cuenta.';
const termsSchema = z.literal(true, { error: TERMS_REQUIRED });

function validate(mode: AuthMode, values: Record<string, string>): Record<string, string> {
  const errors: Record<string, string> = {};
  if ('full_name' in values && !values.full_name.trim()) errors.full_name = 'Escribe tu nombre.';
  if ('email' in values && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim()))
    errors.email = 'Escribe un correo válido.';
  if ('password' in values) {
    if (!values.password) errors.password = 'Escribe la contraseña.';
    else if (mode !== 'login') {
      const missing = passwordMissingMessage(values.password);
      if (missing) errors.password = missing;
    }
  }
  if ('confirm_password' in values) {
    if (!values.confirm_password) errors.confirm_password = 'Repite la contraseña.';
    else if (values.confirm_password !== values.password) errors.confirm_password = MISMATCH;
  }
  return errors;
}

export default function AuthForm({ mode }: { mode: AuthMode }) {
  const fields = FIELDS[mode];
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((f) => [f.name, ''])),
  );
  const [acceptTerms, setAcceptTerms] = useState(false);
  const [confirmBlurred, setConfirmBlurred] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState<ReactNode>(null);
  const [pending, setPending] = useState(false);
  const [token] = useState(() => (mode === 'reset' ? new URLSearchParams(window.location.search).get('token') : null));

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    const found = validate(mode, values);
    if (mode === 'register' && !termsSchema.safeParse(acceptTerms).success) found.accept_terms = TERMS_REQUIRED;
    setErrors(found);
    setFormError(null);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(first === 'accept_terms' ? 'auth-accept-terms' : `auth-${first}`)?.focus();
      return;
    }
    setPending(true);
    try {
      const next = safeNext(new URLSearchParams(window.location.search).get('next'));
      if (mode === 'login') {
        await api('/auth/login', {
          method: 'POST',
          body: { email: values.email.trim(), password: values.password },
          quietUnauthorized: true,
        });
        window.location.assign(next);
        return;
      }
      if (mode === 'register') {
        await api('/auth/register', {
          method: 'POST',
          body: {
            email: values.email.trim(),
            password: values.password,
            full_name: values.full_name.trim(),
            accept_terms: true,
          },
        });
        window.location.assign('/app/dashboard');
        return;
      }
      if (mode === 'forgot') {
        const res = await api<{ message: string }>('/auth/password/forgot', {
          method: 'POST',
          body: { email: values.email.trim() },
        });
        setDone(res.message);
      }
      if (mode === 'reset') {
        await api('/auth/password/reset', { method: 'POST', body: { token, password: values.password } });
        setDone(
          <>
            Tu contraseña se actualizó.{' '}
            <a href="/login" className="font-semibold text-ink underline underline-offset-4">
              Inicia sesión
            </a>
            .
          </>,
        );
      }
    } catch (error) {
      const known = (field?: string | null) =>
        !!field && (field in values || (mode === 'register' && field === 'accept_terms'));
      if (error instanceof ApiError && error.details.some((d) => known(d.field))) {
        const next: Record<string, string> = {};
        for (const d of error.details) if (d.field && known(d.field)) next[d.field] = d.message;
        setErrors(next);
      } else {
        setFormError(errorMessage(error));
      }
    } finally {
      setPending(false);
    }
  }

  if (mode === 'reset' && !token) {
    return (
      <p role="alert" className="rounded-[16px] bg-danger-soft px-4 py-3.5 text-[0.9375rem] text-danger">
        El enlace no es válido.{' '}
        <a href="/forgot-password" className="font-semibold text-ink underline underline-offset-4">
          Solicita uno nuevo
        </a>
        .
      </p>
    );
  }

  if (done) {
    return (
      <p role="status" className="rounded-[16px] bg-success-soft px-4 py-3.5 text-[0.9375rem] text-ink">
        {done}
      </p>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {fields.map((f) => {
        let error: string | undefined = errors[f.name];
        if (f.name === 'confirm_password') {
          const typed = values.confirm_password;
          if (typed && typed === values.password) error = undefined;
          else if (!error && confirmBlurred && typed) error = MISMATCH;
        }
        const describedBy = [
          error ? `auth-${f.name}-error` : null,
          f.hint && !error ? `auth-${f.name}-hint` : null,
          f.checklist ? `auth-${f.name}-rules` : null,
        ]
          .filter(Boolean)
          .join(' ');
        const inputProps = {
          id: `auth-${f.name}`,
          name: f.name,
          autoComplete: f.autoComplete,
          value: values[f.name],
          onChange: (e: ChangeEvent<HTMLInputElement>) => setValues((v) => ({ ...v, [f.name]: e.target.value })),
          'aria-invalid': !!error,
          'aria-describedby': describedBy || undefined,
          required: true,
        };
        return (
          <div key={f.name} className="flex flex-col gap-2">
            <label htmlFor={`auth-${f.name}`} className="text-[0.8125rem] font-medium text-ink">
              {f.label}
            </label>
            {f.type === 'password' ? (
              <PasswordInput
                {...inputProps}
                onBlur={f.name === 'confirm_password' ? () => setConfirmBlurred(true) : undefined}
              />
            ) : (
              <input {...inputProps} type={f.type} className="field" maxLength={254} />
            )}
            {f.checklist && (
              <PasswordChecklist id={`auth-${f.name}-rules`} value={values[f.name]} showErrors={!!errors[f.name]} />
            )}
            {f.hint && !error && (
              <p id={`auth-${f.name}-hint`} className="text-[0.75rem] text-ink-2">
                {f.hint}
              </p>
            )}
            {error && (
              <p
                id={`auth-${f.name}-error`}
                className="flex items-start gap-1.5 text-[0.75rem] text-danger motion-safe:animate-[drop-in_200ms_var(--ease-out-expo)]"
              >
                <svg className="mt-px size-3.5 shrink-0" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" />
                  <path d="M12 8v4M12 16h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
                {error}
              </p>
            )}
          </div>
        );
      })}
      {mode === 'register' && (
        <div className="flex flex-col gap-2">
          <div className="flex min-h-11 items-start gap-3">
            <input
              id="auth-accept-terms"
              name="accept_terms"
              type="checkbox"
              checked={acceptTerms}
              onChange={(e) => setAcceptTerms(e.target.checked)}
              aria-invalid={!!errors.accept_terms}
              aria-describedby={errors.accept_terms ? 'auth-accept-terms-error' : undefined}
              className="mt-0.5 size-6 shrink-0 cursor-pointer"
              required
            />
            <label htmlFor="auth-accept-terms" className="text-[0.875rem] leading-relaxed text-ink">
              Acepto la{' '}
              <a href="/privacidad" className="font-semibold underline underline-offset-4">
                Política de tratamiento de datos
              </a>{' '}
              y los{' '}
              <a href="/terminos" className="font-semibold underline underline-offset-4">
                Términos de uso
              </a>
            </label>
          </div>
          {errors.accept_terms && (
            <p
              id="auth-accept-terms-error"
              className="flex items-start gap-1.5 text-[0.75rem] text-danger motion-safe:animate-[drop-in_200ms_var(--ease-out-expo)]"
            >
              <svg className="mt-px size-3.5 shrink-0" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="2" />
                <path d="M12 8v4M12 16h.01" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
              {errors.accept_terms}
            </p>
          )}
        </div>
      )}
      {mode === 'login' && (
        <a
          href="/forgot-password"
          className="touch-target inline-flex items-center self-center rounded-full px-2 py-1 text-[0.8125rem] font-medium text-ink underline underline-offset-4 transition-colors duration-120 hover:text-ink-2"
        >
          ¿Olvidaste tu contraseña?
        </a>
      )}
      {formError && (
        <p role="alert" className="rounded-[16px] bg-danger-soft px-4 py-3 text-[0.875rem] text-danger">
          {formError}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        aria-busy={pending || undefined}
        className="group mt-1 inline-flex h-[52px] items-center justify-center gap-2.5 rounded-full bg-action px-6 text-[0.9375rem] font-semibold text-on-action transition-[background-color,transform] duration-160 ease-[var(--ease-out-expo)] hover:bg-action-hover active:scale-[0.97] disabled:opacity-60"
      >
        {pending ? (
          <svg className="size-[18px] motion-safe:animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeOpacity="0.3" strokeWidth="2" />
            <circle cx="12" cy="3.5" r="2.6" fill="#FF5A1F" />
          </svg>
        ) : (
          <svg
            className="size-[18px] transition-transform duration-160 ease-[var(--ease-out-expo)] group-hover:translate-x-0.5"
            viewBox="0 0 24 24"
            fill="none"
            aria-hidden="true"
          >
            <path
              d="M5 12h14M13 6l6 6-6 6"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        )}
        {SUBMIT[mode]}
      </button>
    </form>
  );
}
