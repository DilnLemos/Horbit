import { Check, Circle, Eye, EyeOff } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ComponentProps, type Ref } from 'react';

import { PASSWORD_MAX, PASSWORD_RULES } from '../lib/password';

type PasswordInputProps = Omit<ComponentProps<'input'>, 'type'>;

function assignRef<T>(ref: Ref<T> | undefined, node: T | null) {
  if (typeof ref === 'function') ref(node);
  else if (ref) (ref as { current: T | null }).current = node;
}

/**
 * Campo de contraseña con botón mostrar/ocultar dentro del campo.
 * Acepta las mismas props que un `<input>` (incluida `ref`, compatible con react-hook-form).
 * Se vuelve a ocultar al enviar el formulario.
 */
export function PasswordInput({ className = '', ref, id, maxLength = PASSWORD_MAX, ...props }: PasswordInputProps) {
  const [visible, setVisible] = useState(false);
  const inner = useRef<HTMLInputElement | null>(null);
  const fallbackId = useId();
  const inputId = id ?? fallbackId;

  useEffect(() => {
    const form = inner.current?.form;
    if (!form) return;
    const hide = () => setVisible(false);
    form.addEventListener('submit', hide);
    return () => form.removeEventListener('submit', hide);
  }, []);

  return (
    <div className="relative">
      <input
        {...props}
        id={inputId}
        ref={(node) => {
          inner.current = node;
          assignRef(ref, node);
        }}
        type={visible ? 'text' : 'password'}
        maxLength={maxLength}
        className={`field pr-12 ${className}`}
      />
      <button
        type="button"
        aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        aria-controls={inputId}
        // Con el ratón o el dedo el foco y el cursor se quedan en el campo.
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => setVisible((v) => !v)}
        className="absolute inset-y-0 right-0.5 inline-flex w-11 items-center justify-center rounded-[var(--radius-field)] text-ink-2 transition-colors duration-120 hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-ink"
      >
        {visible ? (
          <EyeOff className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
        ) : (
          <Eye className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
        )}
      </button>
    </div>
  );
}

/**
 * Lista de requisitos de la contraseña nueva. Se actualiza al teclear, sin región en vivo
 * (el estado se lee al recorrer la lista o desde `aria-describedby` del campo).
 * Con `showErrors` los pendientes pasan a peligro (tras un envío fallido).
 */
export function PasswordChecklist({
  id,
  value,
  showErrors = false,
  className = '',
}: {
  id: string;
  value: string;
  showErrors?: boolean;
  className?: string;
}) {
  return (
    <ul id={id} aria-label="Requisitos de la contraseña" className={`flex flex-col gap-1 ${className}`}>
      {PASSWORD_RULES.map((rule) => {
        const met = rule.test(value);
        const tone = met ? 'text-success' : showErrors ? 'text-danger' : 'text-ink-3';
        return (
          <li
            key={rule.id}
            data-met={met}
            className={`flex items-center gap-2 text-[0.8125rem] motion-safe:transition-colors motion-safe:duration-160 ${tone}`}
          >
            {met ? (
              <Check className="size-3.5 shrink-0" strokeWidth={2.5} aria-hidden="true" />
            ) : (
              <Circle className="size-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
            )}
            <span>
              {rule.label}
              <span className="sr-only">: {met ? 'cumplido' : 'pendiente'}</span>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
