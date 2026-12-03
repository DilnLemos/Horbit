import type { ComponentProps, ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router';

/**
 * Botón píldora (SLUSH). Principal = tinta sobre papel / blanco sobre espacio (`.space` invierte
 * `action`). Ningún color de marca hace de botón. Pulsado: escala 0,97.
 */
export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'solar';
export type ButtonSize = 'sm' | 'md';

const base =
  'group/btn touch-target inline-flex items-center justify-center gap-2 rounded-full font-semibold leading-none whitespace-nowrap select-none ' +
  'transition-[background-color,border-color,color,transform] duration-[120ms,120ms,120ms,160ms] ease-[ease,ease,ease,var(--ease-out-expo)] ' +
  'active:scale-[0.97] disabled:pointer-events-none disabled:opacity-45 motion-reduce:active:scale-100';

const variants: Record<ButtonVariant, string> = {
  primary: 'bg-action text-on-action hover:bg-action-hover',
  secondary: 'border-[1.5px] border-edge bg-surface text-ink hover:bg-sunken',
  ghost: 'text-ink hover:bg-sunken',
  danger: 'border-[1.5px] border-danger bg-surface text-danger hover:bg-danger-soft',
  solar: 'bg-solar text-ink hover:bg-[#ff7240]',
};

const sizes: Record<ButtonSize, string> = {
  sm: 'h-9 px-4 text-[0.8125rem]',
  md: 'h-11 px-5 text-[0.875rem]',
};

export function buttonClass(variant: ButtonVariant = 'secondary', size: ButtonSize = 'md', extra = ''): string {
  return `${base} ${variants[variant]} ${sizes[size]} ${extra}`;
}

/** El icono del botón principal se desplaza 2 px al pasar el puntero. */
const iconNudge =
  'inline-flex transition-transform duration-160 ease-[var(--ease-out-expo)] [@media(hover:hover)]:group-hover/btn:translate-x-0.5';

interface ButtonProps extends ComponentProps<'button'> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  icon?: ReactNode;
}

export function Button({
  variant = 'secondary',
  size = 'md',
  loading = false,
  icon,
  className = '',
  children,
  disabled,
  type = 'button',
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClass(variant, size, className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? <Spinner /> : icon ? <span className={iconNudge}>{icon}</span> : null}
      {children}
    </button>
  );
}

export function ButtonLink({
  variant = 'secondary',
  size = 'md',
  className = '',
  ...rest
}: LinkProps & { variant?: ButtonVariant; size?: ButtonSize }) {
  return <Link className={buttonClass(variant, size, className)} {...rest} />;
}

export function IconButton({
  label,
  className = '',
  children,
  type = 'button',
  outlined = false,
  large = false,
  ...rest
}: ComponentProps<'button'> & {
  label: string;
  outlined?: boolean;
  /** 44 px también con ratón (p. ej. «Cerrar» de los diálogos); por defecto 36 px y 44 px en táctil. */
  large?: boolean;
}) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={`touch-target inline-flex ${large ? 'size-11' : 'size-9'} shrink-0 items-center justify-center rounded-full text-ink transition-[background-color,transform] duration-[120ms,160ms] hover:bg-sunken active:scale-[0.94] disabled:opacity-40 motion-reduce:active:scale-100 ${
        outlined ? 'border-[1.5px] border-edge bg-surface' : ''
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

/** Spinner orbital: un satélite Solar recorre el anillo. Aparece tras 400 ms para no parpadear. */
export function Spinner({ className = 'size-4' }: { className?: string }) {
  return (
    <svg
      className={`${className} animate-[fade-in_1ms_400ms_both] motion-safe:[&>g]:origin-center motion-safe:[&>g]:animate-[spin_900ms_linear_infinite]`}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeOpacity="0.3" strokeWidth="2" />
      <g>
        <circle cx="12" cy="3.5" r="2.6" fill="var(--color-solar)" />
      </g>
    </svg>
  );
}
