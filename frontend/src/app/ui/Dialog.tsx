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
}

const widths = { sm: 'max-w-md', md: 'max-w-xl', lg: 'max-w-3xl' };

/**
 * Diálogo modal sobre `<dialog>` nativo: atrapa el foco, cierra con Esc y devuelve el foco
 * al elemento que lo abrió.
 */
export function Dialog({ open, onClose, title, description, children, footer, size = 'md' }: DialogProps) {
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

  return (
    <dialog
      ref={ref}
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
      className={`m-auto w-[calc(100%-2rem)] ${widths[size]} max-h-[calc(100dvh-2rem)] rounded-xl border border-line-strong bg-raised p-0 text-ink shadow-float`}
    >
      {open && (
        <div className="flex max-h-[calc(100dvh-2rem)] flex-col">
          <header className="flex items-start gap-4 border-b border-line px-6 pt-5 pb-4">
            <div className="min-w-0 flex-1">
              <h2 id={titleId} className="text-lg font-semibold">
                {title}
              </h2>
              {description && <div className="mt-1 text-[0.875rem] text-ink-2">{description}</div>}
            </div>
            <IconButton label="Cerrar" onClick={onClose} className="-mr-2">
              <X className="size-4" aria-hidden="true" />
            </IconButton>
          </header>
          <div className="overflow-y-auto px-6 py-5">{children}</div>
          {footer && (
            <footer className="flex flex-wrap justify-end gap-2 border-t border-line px-6 py-4">{footer}</footer>
          )}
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
          <Button variant="ghost" onClick={onClose}>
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
          <label className="flex flex-col gap-1.5 text-[0.8125rem] font-medium">
            Escribe «{typeToConfirm}» para confirmar
            <input className="field" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          </label>
        )}
        {error && (
          <p role="alert" className="text-[0.875rem] text-danger">
            {error}
          </p>
        )}
      </div>
    </Dialog>
  );
}
