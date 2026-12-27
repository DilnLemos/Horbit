import { CircleAlert } from 'lucide-react';
import { useId, useState, type ComponentProps, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { ErrorNotice } from './ErrorNotice';

interface FieldProps {
  label: string;
  error?: string;
  hint?: ReactNode;
  /** Chip junto a la etiqueta (fuera del `<label>`, para no alterar el nombre accesible). */
  badge?: ReactNode;
  className?: string;
  /** Recibe los atributos de accesibilidad para conectar el control con su etiqueta y error. */
  children: (control: { id: string; 'aria-invalid': boolean; 'aria-describedby'?: string }) => ReactNode;
}

/** Etiqueta visible + control + ayuda o error enlazados por aria-describedby. */
export function Field({ label, error, hint, badge, className = '', children }: FieldProps) {
  const id = useId();
  const describedBy = [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(' ');
  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={id} className="text-[0.8125rem] font-medium text-ink">
          {label}
        </label>
        {badge}
      </div>
      {children({ id, 'aria-invalid': !!error, 'aria-describedby': describedBy || undefined })}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-[0.8125rem] text-ink-3">
          {hint}
        </p>
      )}
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </div>
  );
}

/** Mensaje de error de campo: icono + texto en peligro; aparece sin sacudida. */
export function FieldError({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <p
      id={id}
      role="alert"
      className="flex items-start gap-1.5 text-[0.8125rem] font-medium text-danger motion-safe:animate-[drop-in_160ms_var(--ease-out-expo)]"
    >
      <CircleAlert className="mt-px size-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

export function Input({ className = '', ...props }: ComponentProps<'input'>) {
  return <input className={`field ${className}`} {...props} />;
}

/** Flecha de los selectores nativos (los selectores pierden la suya con appearance-none). */
export const CHEVRON =
  "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%230D0D12' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round'><path d='m6 9 6 6 6-6'/></svg>\")";

export function Select({ className = '', children, style, ...props }: ComponentProps<'select'>) {
  return (
    <select
      className={`field appearance-none bg-[length:18px] bg-[right_0.875rem_center] bg-no-repeat pr-10 ${className}`}
      style={{ backgroundImage: CHEVRON, ...style }}
      {...props}
    >
      {children}
    </select>
  );
}

/** `<select>` de la casa con un icono delante; donde el navegador lo admite, también en la lista. */
export function IconSelect({
  icon,
  wrapperClassName = '',
  className = '',
  ...props
}: ComponentProps<'select'> & { icon: ReactNode; wrapperClassName?: string }) {
  return (
    <span className={`relative block ${wrapperClassName}`}>
      <span className="pointer-events-none absolute top-1/2 left-4 flex -translate-y-1/2" aria-hidden="true">
        {icon}
      </span>
      <Select className={`rich-select pl-11 ${className}`} {...props} />
    </span>
  );
}

export function Textarea({ className = '', ...props }: ComponentProps<'textarea'>) {
  return <textarea className={`field min-h-24 resize-y ${className}`} {...props} />;
}

export function Checkbox({ label, hint, ...props }: ComponentProps<'input'> & { label: string; hint?: string }) {
  const id = useId();
  return (
    <label
      className={`touch-target cursor-pointer gap-2.5 text-ink select-none ${hint ? 'flex items-start' : 'inline-flex items-center'}`}
    >
      <input
        type="checkbox"
        className={`size-[18px] shrink-0 rounded accent-ink ${hint ? 'mt-0.5' : ''}`}
        aria-labelledby={hint ? `${id}-label` : undefined}
        aria-describedby={hint ? `${id}-hint` : undefined}
        {...props}
      />
      {hint ? (
        <span>
          <span id={`${id}-label`} className="block font-medium">
            {label}
          </span>
          <span id={`${id}-hint`} className="mt-0.5 block text-[0.8125rem] text-ink-2">
            {hint}
          </span>
        </span>
      ) : (
        label
      )}
    </label>
  );
}

/** Mensaje de error general de un formulario (errores sin campo asociado); en móvil, además, notificación. */
export function FormError({ message, className = '' }: { message?: string | null; className?: string }) {
  // `undefined` hasta el primer error. La notificación va dentro del diálogo (fuera quedaría
  // inerte) y sigue montada sin mensaje para animar su salida.
  const [dialog, setDialog] = useState<HTMLDialogElement | null>();
  const notice = <ErrorNotice message={message} />;
  return (
    <>
      {message && (
        <div
          ref={(el) => {
            if (el) setDialog(el.closest('dialog'));
          }}
          role="alert"
          className={`flex items-start gap-2 rounded-[var(--radius-field)] border-[1.5px] border-danger/50 bg-danger-soft px-3.5 py-3 text-[0.875rem] font-medium text-danger ${className}`}
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" strokeWidth={2} aria-hidden="true" />
          {message}
        </div>
      )}
      {dialog !== undefined && (dialog ? createPortal(notice, dialog) : notice)}
    </>
  );
}
