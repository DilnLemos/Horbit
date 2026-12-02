import { useId, type ComponentProps, type ReactNode } from 'react';

interface FieldProps {
  label: string;
  error?: string;
  hint?: ReactNode;
  className?: string;
  /** Recibe los atributos de accesibilidad para conectar el control con su etiqueta y error. */
  children: (control: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string }) => ReactNode;
}

/** Etiqueta visible + control + ayuda o error enlazados por aria-describedby. */
export function Field({ label, error, hint, className = '', children }: FieldProps) {
  const id = useId();
  const describedBy = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(' ');
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-[0.8125rem] font-medium text-ink-2">
        {label}
      </label>
      {children({ id, 'aria-invalid': !!error, 'aria-describedby': describedBy || undefined })}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-[0.8125rem] text-ink-3">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-[0.8125rem] text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

export function Input({ className = '', ...props }: ComponentProps<'input'>) {
  return <input className={`field tnum ${className}`} {...props} />;
}

/** Flecha de los selectores nativos (los selectores pierden la suya con appearance-none). */
export const CHEVRON =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23AEB6CC' stroke-width='2.5'><path d='m6 9 6 6 6-6'/></svg>\")";

export function Select({ className = '', children, style, ...props }: ComponentProps<'select'>) {
  return (
    <select
      className={`field appearance-none bg-[length:16px] bg-[right_0.65rem_center] bg-no-repeat pr-9 ${className}`}
      style={{ backgroundImage: CHEVRON, ...style }}
      {...props}
    >
      {children}
    </select>
  );
}

export function Textarea({ className = '', ...props }: ComponentProps<'textarea'>) {
  return <textarea className={`field min-h-20 resize-y ${className}`} {...props} />;
}

export function Checkbox({ label, ...props }: ComponentProps<'input'> & { label: string }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-2.5 text-ink-2 select-none">
      <input type="checkbox" className="size-4 rounded border-line-strong accent-brass" {...props} />
      {label}
    </label>
  );
}

/** Mensaje de error general de un formulario (errores sin campo asociado). */
export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="rounded-lg border border-danger/40 bg-danger/10 px-3 py-2.5 text-[0.875rem] text-[#ffb4b2]"
    >
      {message}
    </div>
  );
}
