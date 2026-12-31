import { X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';

import { Button, IconButton } from './Button';

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  /** En móvil encoge el título con el ancho, para que no parta en dos líneas. */
  fitTitle?: boolean;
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
  /** Recibe el foco al cerrar si quien abrió ya no existe (p. ej. una entrada de «Más»). */
  returnFocus?: RefObject<HTMLElement | null>;
  /** Apaga «Cerrar» mientras hay algo en curso; Esc y el fondo los frena `onClose`. */
  closeDisabled?: boolean;
}

/**
 * Red de seguridad de la salida: algo más que la animación más larga (220 ms). Si `animationend`
 * no llega (pestaña oculta, animaciones desactivadas), el diálogo se cierra igualmente.
 */
const EXIT_FALLBACK_MS = 320;

function restoreFocus(opener: Element | null, fallback?: RefObject<HTMLElement | null>) {
  if (opener instanceof HTMLElement && opener.isConnected) opener.focus();
  if (document.activeElement === document.body) fallback?.current?.focus();
}

const widths = { sm: 'sm:max-w-[600px]', md: 'sm:max-w-[680px]', lg: 'sm:max-w-[900px]' };

/**
 * Diálogo modal sobre `<dialog>` nativo: atrapa el foco, cierra con Esc y devuelve el foco
 * al elemento que lo abrió. En móvil sube como hoja inferior.
 *
 * Al pasar `open` a false el diálogo sigue montado (con `data-closing`, inerte y con el último
 * contenido) mientras corre la salida; al terminar (`animationend` o el temporizador de reserva)
 * se cierra de verdad y se devuelve el foco. Volver a abrirlo durante la salida la cancela.
 */
export function Dialog({
  open,
  onClose,
  title,
  fitTitle = false,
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
  returnFocus,
  closeDisabled,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const opener = useRef<Element | null>(null);
  // Solo cierra un clic que empieza y termina en el fondo: soltar sobre el fondo una selección
  // de texto iniciada dentro de un campo no debe descartar el formulario.
  const pressedBackdrop = useRef(false);
  const titleId = useId();
  const descriptionId = useId();
  // `mounted` sigue en true durante la salida; `closing` es ese tramo.
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  const closing = mounted && !open;
  // Último contenido renderizado abierto: la salida lo conserva aunque el padre ya lo haya vaciado.
  const lastContent = useRef<ReactNode>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !open) return;
    // El foco empieza en el primer campo del formulario, no en el botón de cerrar.
    const initial = () =>
      el.querySelector<HTMLElement>(
        '[data-autofocus], form input:not([type=hidden]):not([disabled]), form [role=combobox], form textarea',
      );
    if (!el.open) {
      opener.current = document.activeElement;
      el.showModal();
      initial()?.focus();
    } else if (!el.contains(document.activeElement)) {
      // Reabierto durante la salida: el `inert` de la salida le quitó el foco (queda en <body>).
      (initial() ?? el.querySelector<HTMLElement>('button:not([disabled]), [href], input, textarea'))?.focus();
    }
  }, [open]);

  useEffect(() => {
    const el = ref.current;
    if (!el || !closing) return;
    const finish = () => {
      if (el.open) el.close();
      setMounted(false);
      restoreFocus(opener.current, returnFocus);
    };
    const onEnd = (e: AnimationEvent) => {
      // Solo la salida del propio diálogo: ni el fondo (::backdrop) ni animaciones de su contenido.
      if (e.target === el && !e.pseudoElement) finish();
    };
    el.addEventListener('animationend', onEnd);
    const timer = window.setTimeout(finish, EXIT_FALLBACK_MS);
    return () => {
      el.removeEventListener('animationend', onEnd);
      window.clearTimeout(timer);
    };
  }, [closing, returnFocus]);

  // Si se desmonta con el diálogo abierto, lo cierra y devuelve el foco.
  useEffect(() => {
    const el = ref.current;
    return () => {
      if (el?.open) {
        el.close();
        restoreFocus(opener.current);
      }
    };
  }, []);

  const panel = variant === 'panel';
  const shape = panel
    ? 'm-0 ml-auto h-dvh max-h-dvh w-full max-w-none sm:my-3 sm:mr-3 sm:h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-1.5rem)] sm:max-w-[540px] sm:rounded-[var(--radius-sheet)] max-sm:rounded-none'
    : `mx-auto mb-0 mt-auto w-full max-w-none max-h-[calc(100dvh-1rem)] rounded-t-[var(--radius-space)] sm:m-auto sm:w-[calc(100%-2rem)] sm:rounded-[var(--radius-space)] ${widths[size]}`;

  const content = open ? (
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
            <IconButton label="Cerrar" onClick={onClose} large>
              <X className="size-5" strokeWidth={1.75} aria-hidden="true" />
            </IconButton>,
          )
        ) : (
          <header className={`flex items-start gap-3 ${hero ? 'px-7 pt-5' : 'px-7 pt-7'} pb-4`}>
            <div className="min-w-0 flex-1">
              {eyebrow && <div className="mb-4">{eyebrow}</div>}
              <h2
                id={titleId}
                className={`display ${panel ? 'text-[2.5rem]' : 'text-[2.25rem]'} ${fitTitle ? 'max-sm:text-[min(2.25rem,8.6vw)]' : ''} break-words`}
              >
                {title}
              </h2>
              {description && (
                <div id={descriptionId} className="mt-2 text-[0.9375rem] text-ink-2">
                  {description}
                </div>
              )}
            </div>
            <div className="-mt-2 -mr-3 flex shrink-0 items-center gap-1">
              {headerActions}
              <IconButton label="Cerrar" onClick={onClose} disabled={closeDisabled} large>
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
  ) : (
    lastContent.current
  );
  if (open) lastContent.current = content;

  return (
    <dialog
      ref={ref}
      data-variant={variant}
      data-closing={closing || undefined}
      inert={closing}
      aria-labelledby={titleId}
      aria-describedby={description && !header ? descriptionId : undefined}
      onCancel={(e) => {
        e.preventDefault();
        if (open) onClose();
      }}
      onPointerDown={(e) => {
        pressedBackdrop.current = e.target === ref.current;
      }}
      onClick={(e) => {
        if (open && e.target === ref.current && pressedBackdrop.current) onClose(); // clic en el fondo
        pressedBackdrop.current = false;
      }}
      className={`overflow-hidden p-0 text-ink shadow-float ${tone === 'space' ? 'space border border-line bg-surface' : 'border-[1.5px] border-ink bg-surface'} ${shape}`}
    >
      {mounted && content}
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
