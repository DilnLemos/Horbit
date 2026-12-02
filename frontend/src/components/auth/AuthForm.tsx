import { useState, type SubmitEvent, type ReactNode } from 'react';

import { api, ApiError, errorMessage } from '../../app/api/client';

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
}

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
      hint: 'Mínimo 8 caracteres.',
    },
  ],
  forgot: [{ name: 'email', label: 'Correo', type: 'email', autoComplete: 'email' }],
  reset: [
    {
      name: 'password',
      label: 'Nueva contraseña',
      type: 'password',
      autoComplete: 'new-password',
      hint: 'Mínimo 8 caracteres.',
    },
  ],
};

const SUBMIT: Record<AuthMode, string> = {
  login: 'Iniciar sesión',
  register: 'Crear cuenta',
  forgot: 'Enviar instrucciones',
  reset: 'Guardar contraseña',
};

function validate(mode: AuthMode, values: Record<string, string>): Record<string, string> {
  const errors: Record<string, string> = {};
  if ('full_name' in values && !values.full_name.trim()) errors.full_name = 'Escribe tu nombre.';
  if ('email' in values && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.email.trim()))
    errors.email = 'Escribe un correo válido.';
  if ('password' in values) {
    if (!values.password) errors.password = 'Escribe la contraseña.';
    else if (mode !== 'login' && values.password.length < 8) errors.password = 'Usa al menos 8 caracteres.';
  }
  return errors;
}

export default function AuthForm({ mode }: { mode: AuthMode }) {
  const fields = FIELDS[mode];
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(fields.map((f) => [f.name, ''])),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState<ReactNode>(null);
  const [pending, setPending] = useState(false);
  const [token] = useState(() => (mode === 'reset' ? new URLSearchParams(window.location.search).get('token') : null));

  async function submit(event: SubmitEvent) {
    event.preventDefault();
    const found = validate(mode, values);
    setErrors(found);
    setFormError(null);
    const first = Object.keys(found)[0];
    if (first) {
      document.getElementById(`auth-${first}`)?.focus();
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
          body: { email: values.email.trim(), password: values.password, full_name: values.full_name.trim() },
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
            <a href="/login" className="font-semibold text-ink underline">
              Inicia sesión
            </a>
            .
          </>,
        );
      }
    } catch (error) {
      if (error instanceof ApiError && error.details.some((d) => d.field && d.field in values)) {
        const next: Record<string, string> = {};
        for (const d of error.details) if (d.field && d.field in values) next[d.field] = d.message;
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
      <p
        role="alert"
        className="rounded-lg border border-danger/40 bg-danger/10 px-4 py-3 text-[0.9375rem] text-[#ffb4b2]"
      >
        El enlace no es válido.{' '}
        <a href="/forgot-password" className="font-semibold text-ink underline">
          Solicita uno nuevo
        </a>
        .
      </p>
    );
  }

  if (done) {
    return (
      <p
        role="status"
        className="rounded-lg border border-success/40 bg-success/10 px-4 py-3 text-[0.9375rem] text-ink"
      >
        {done}
      </p>
    );
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      {fields.map((f) => {
        const error = errors[f.name];
        const describedBy = [error ? `auth-${f.name}-error` : null, f.hint && !error ? `auth-${f.name}-hint` : null]
          .filter(Boolean)
          .join(' ');
        return (
          <div key={f.name} className="flex flex-col gap-1.5">
            <label htmlFor={`auth-${f.name}`} className="text-[0.8125rem] font-medium text-ink-2">
              {f.label}
            </label>
            <input
              id={`auth-${f.name}`}
              name={f.name}
              type={f.type}
              autoComplete={f.autoComplete}
              value={values[f.name]}
              onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
              aria-invalid={!!error}
              aria-describedby={describedBy || undefined}
              className="field h-11"
              maxLength={f.type === 'password' ? 128 : 254}
              required
            />
            {f.hint && !error && (
              <p id={`auth-${f.name}-hint`} className="text-[0.8125rem] text-ink-3">
                {f.hint}
              </p>
            )}
            {error && (
              <p id={`auth-${f.name}-error`} className="text-[0.8125rem] text-danger">
                {error}
              </p>
            )}
          </div>
        );
      })}
      {mode === 'login' && (
        <a
          href="/forgot-password"
          className="-mt-1 self-end text-[0.8125rem] text-ink-2 underline-offset-4 hover:text-ink hover:underline"
        >
          ¿Olvidaste tu contraseña?
        </a>
      )}
      {formError && (
        <p
          role="alert"
          className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2.5 text-[0.875rem] text-[#ffb4b2]"
        >
          {formError}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        aria-busy={pending || undefined}
        className="mt-1 inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-brass px-4 font-semibold text-on-brass transition-[background-color,transform] duration-120 ease-out-expo hover:bg-brass-light active:scale-[0.98] disabled:opacity-60"
      >
        {pending && (
          <svg className="size-4 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
            <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
          </svg>
        )}
        {SUBMIT[mode]}
      </button>
    </form>
  );
}
