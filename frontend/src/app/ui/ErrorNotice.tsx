import { CircleAlert, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';

const VISIBLE_MS = 7000;
/** Cubre la salida (200 ms) y retiene un segundo toque para que no caiga en lo que hay debajo. */
const EXIT_MS = 300;

/** Retira la notificación vigente: solo hay una a la vez entre todos los formularios. */
let closeCurrent: (() => void) | undefined;

/** Notificación de error en móvil. Cada paso de «sin mensaje» a «con mensaje» crea una nueva. */
export function ErrorNotice({ message }: { message?: string | null }) {
  const [notice, setNotice] = useState<{ id: number; message: string } | null>(null);
  const [previous, setPrevious] = useState<string | null>(null);
  const current = message || null;
  if (current !== previous) {
    setPrevious(current);
    if (current) setNotice({ id: (notice?.id ?? 0) + 1, message: current });
  }
  return notice && <Notice key={notice.id} message={notice.message} retracted={!current} />;
}

function Notice({ message, retracted }: { message: string; retracted: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const focusOrigin = useRef<Element | null>(null);
  const [closed, setClosed] = useState(false);
  const [gone, setGone] = useState(false);
  const [pointed, setPointed] = useState(false);
  const [focused, setFocused] = useState(false);
  const leaving = closed || retracted;

  useLayoutEffect(() => {
    const el = ref.current;
    const close = () => setClosed(true);
    closeCurrent?.();
    closeCurrent = close;
    // Capa superior: se ve y se toca sobre un diálogo modal. Sin soporte queda como elemento fijo.
    // El atributo solo se pone si se puede abrir: sin abrirlo, `popover` oculta el elemento.
    if (el?.showPopover) {
      el.popover = 'manual';
      el.showPopover();
    }
    return () => {
      if (closeCurrent === close) closeCurrent = undefined;
      el?.hidePopover?.();
    };
  }, []);

  useEffect(() => {
    if (leaving || pointed || focused) return;
    const timer = window.setTimeout(() => setClosed(true), VISIBLE_MS);
    return () => window.clearTimeout(timer);
  }, [leaving, pointed, focused]);

  useEffect(() => {
    if (!leaving) return;
    const timer = window.setTimeout(() => setGone(true), EXIT_MS);
    return () => window.clearTimeout(timer);
  }, [leaving]);

  if (gone) return null;

  return (
    <div
      ref={ref}
      className="fixed inset-x-2 top-[max(8px,env(safe-area-inset-top))] bottom-auto z-50 mx-auto h-auto w-auto max-w-md overflow-visible border-0 bg-transparent p-0 sm:hidden"
      onPointerEnter={() => setPointed(true)}
      onPointerLeave={() => setPointed(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      // Tocar el texto o la X no mueve el foco fuera del campo donde se estaba escribiendo.
      onMouseDown={(e) => e.preventDefault()}
    >
      <div
        inert={leaving}
        className={`space flex min-h-13 items-center rounded-[22px] border border-line-strong bg-space-850 pr-1 pl-3.5 text-ink shadow-float [--toast-from:calc(-100%_-_max(8px,env(safe-area-inset-top)))] ${leaving ? 'toast-out' : 'toast-in'}`}
      >
        <CircleAlert className="mr-2.5 size-[18px] shrink-0 text-danger" aria-hidden="true" />
        {/* Sin role="alert": el panel del formulario ya anuncia el mensaje. */}
        <p className="min-w-0 flex-1 py-2.5 text-[0.875rem] leading-[1.375] font-medium break-words">{message}</p>
        <button
          type="button"
          aria-label="Cerrar aviso"
          className="grid size-11 shrink-0 place-items-center rounded-full text-ink-2 -outline-offset-2 transition-colors duration-120 hover:bg-sunken hover:text-ink"
          onFocus={(e) => {
            focusOrigin.current = e.relatedTarget;
          }}
          onClick={(e) => {
            const origin = focusOrigin.current;
            if (document.activeElement === e.currentTarget && origin instanceof HTMLElement) origin.focus();
            setClosed(true);
          }}
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
