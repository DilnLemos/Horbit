import { X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

import { Button, IconButton } from './Button';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  /** `center`: diálogo centrado (hoja inferior en móvil). `panel`: panel lateral para fichas. */
  variant?: 'center' | 'panel';
  /** Algo sobre el título (p. ej. el selector de estado de una actividad). */
  eyebrow?: ReactNode;
  /** Acciones de icono junto a «Cerrar». */
  headerActions?: ReactNode;
  /** Contenido a sangre bajo la cabecera (p. ej. la portada espacial de una empresa). */
  hero?: ReactNode;
  /** `space`: hoja oscura (cronómetro). */
  tone?: 'paper' | 'space';
  /** Cabecera propia; recibe el id del título (aria-labelledby) y el botón de cerrar. */
  header?: (titleId: string, close: ReactNode) => ReactNode;
  /** Columna a sangre a la izquierda (encima en móvil), p. ej. la vista previa de un PDF. */
  aside?: ReactNode;
}

const widths = { sm: 'sm:max-w-[600px]', md: 'sm:max-w-[680px]', lg: 'sm:max-w-[900px]' };

/**
 * Diálogo modal sobre `<dialog>` nativo: atrapa el foco, cierra con Esc y devuelve el foco
 * al elemento que lo abrió. En móvil sube como hoja inferior.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  variant = 'center',
  eyebrow,
  headerActions,
  hero,
  tone = 'paper',
  header,
  aside,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<Element | null>(null);
  // Solo cierra un clic que empieza y termina en el fondo: soltar sobre el fondo una selección
  // de texto iniciada dentro de un campo no debe descartar el formulario.
  const pressedBackdrop = useRef(false);
  const titleId = useId();

  useEffect(() => {
    const el = ref.current;
    if (!el || !open) return;
    if (!el.open) {
      opener.current = document.activeElement;
      el.showModal();
      // El foco empieza en el primer campo del formulario, no en el botón de cerrar.
      el.querySelector<HTMLElement>(
        '[data-autofocus], form input:not([type=hidden]):not([disabled]), form select, form textarea',
      )?.focus();
    }
    // Al cerrarse (o desmontarse) devuelve el foco a quien lo abrió.
    return () => {
      if (el.open) el.close();
      if (opener.current instanceof HTMLElement && opener.current.isConnected) opener.current.focus();
    };
  }, [open]);

  const panel = variant === 'panel';
  const shape = panel
    ? 'm-0 ml-auto h-dvh max-h-dvh w-full max-w-none sm:my-3 sm:mr-3 sm:h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-1.5rem)] sm:max-w-[540px] sm:rounded-[var(--radius-sheet)] max-sm:rounded-none'
    : `mx-auto mb-0 mt-auto w-full max-w-none max-h-[calc(100dvh-1rem)] rounded-t-[var(--radius-space)] sm:m-auto sm:w-[calc(100%-2rem)] sm:rounded-[var(--radius-space)] ${widths[size]} max-sm:motion-safe:animate-[rise-in_500ms_var(--ease-drawer)]`;

  return (
    <dialog
      ref={ref}
      data-variant={variant}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onPointerDown={(e) => {
        pressedBackdrop.current = e.target === ref.current;
      }}
      onClick={(e) => {
        if (e.target === ref.current && pressedBackdrop.current) onClose(); // clic en el fondo
        pressedBackdrop.current = false;
      }}
      className={`overflow-hidden p-0 text-ink shadow-float ${tone === 'space' ? 'space border border-line bg-surface' : 'border-[1.5px] border-ink bg-surface'} ${shape}`}
    >
      {open && (
        <div
          className={
            aside
              ? 'flex max-h-[calc(100dvh-1rem)] flex-col overflow-y-auto sm:grid sm:grid-cols-[minmax(0,380px)_minmax(0,1fr)] sm:overflow-hidden'
              : 'contents'
          }
        >
          {aside && <div className="bg-ground max-sm:hidden sm:overflow-y-auto">{aside}</div>}
          <div
            className={`flex flex-col ${panel ? 'h-full' : aside ? 'sm:max-h-[calc(100dvh-1rem)]' : 'max-h-[calc(100dvh-1rem)]'}`}
          >
            {hero}
            {header ? (
              header(
                titleId,
                <IconButton label="Cerrar" onClick={onClose}>
                  <X className="size-5" strokeWidth={1.75} aria-hidden="true" />
                </IconButton>,
              )
            ) : (
              <header className={`flex items-start gap-3 ${hero ? 'px-7 pt-5' : 'px-7 pt-7'} pb-4`}>
                <div className="min-w-0 flex-1">
                  {eyebrow && <div className="mb-4">{eyebrow}</div>}
                  <h2 id={titleId} className={`display ${panel ? 'text-[2.5rem]' : 'text-[2.25rem]'} break-words`}>
                    {title}
                  </h2>
                  {description && <div className="mt-2 text-[0.9375rem] text-ink-2">{description}</div>}
                </div>
                <div className="-mt-1 -mr-2 flex shrink-0 items-center gap-1">
                  {headerActions}
                  <IconButton label="Cerrar" onClick={onClose}>
                    <X className="size-5" strokeWidth={1.75} aria-hidden="true" />
                  </IconButton>
                </div>
              </header>
            )}
            <div className={`min-h-0 flex-1 px-7 pt-1 pb-7 ${aside ? 'sm:overflow-y-auto' : 'overflow-y-auto'}`}>
              {children}
            </div>
            {footer && (
              <footer className="flex flex-wrap items-center justify-end gap-2.5 border-t border-line px-7 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
                {footer}
              </footer>
            )}
          </div>
        </div>
      )}
    </dialog>
  );
}

interface ConfirmProps {
  open: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  message: ReactNode;
  confirmLabel: string;
  loading?: boolean;
  /** Si se indica, el usuario debe escribir este texto exacto para confirmar. */
  typeToConfirm?: string;
  error?: string | null;
}

export function ConfirmDialog({
  open,
  onClose,
  onConfirm,
  title,
  message,
  confirmLabel,
  loading,
  typeToConfirm,
  error,
}: ConfirmProps) {
  const [typed, setTyped] = useState('');
  useEffect(() => {
    if (!open) setTyped('');
  }, [open]);
  const blocked = typeToConfirm !== undefined && typed !== typeToConfirm;
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="danger" onClick={onConfirm} loading={loading} disabled={blocked}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 text-[0.9375rem] text-ink-2">
        {message}
        {typeToConfirm !== undefined && (
          <label className="flex flex-col gap-2 text-[0.8125rem] font-medium text-ink">
            Escribe «{typeToConfirm}» para confirmar
            <input className="field" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          </label>
        )}
        {error && (
          <p role="alert" className="text-[0.875rem] font-medium text-danger">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}
