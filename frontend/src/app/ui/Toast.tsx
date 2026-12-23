import { CircleAlert, CircleCheck, X } from 'lucide-react';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

type Tone = 'success' | 'error';
interface Toast {
  id: number;
  tone: Tone;
  message: string;
  /** Segunda línea opcional (p. ej. a quién afectó la acción). */
  detail?: string;
}

const ToastContext = createContext<(message: string, tone?: Tone, detail?: string) => void>(() => {});

const DockContext = createContext<HTMLElement | null>(null);

/** Nodo bajo los toasts para avisos que no caducan (p. ej. el del cronómetro). */
export function useToastDock(): HTMLElement | null {
  return useContext(DockContext);
}

export function useToast() {
  return useContext(ToastContext);
}

let nextId = 1;

/** Avisos: píldoras de tinta que suben desde abajo (400 ms) y salen por donde entraron. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [dock, setDock] = useState<HTMLDivElement | null>(null);

  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const push = useCallback(
    (message: string, tone: Tone = 'success', detail?: string) => {
      const id = nextId++;
      setToasts((t) => [...t.slice(-2), { id, tone, message, detail }]);
      // Los errores se quedan hasta que se cierran (WCAG 2.2.1): pueden traer algo que leer con calma.
      if (tone === 'success') window.setTimeout(() => dismiss(id), 4000);
    },
    [dismiss],
  );
  const value = useMemo(() => push, [push]);

  return (
    <ToastContext.Provider value={value}>
      <DockContext.Provider value={dock}>{children}</DockContext.Provider>
      <div className="pointer-events-none fixed inset-x-4 bottom-28 z-50 flex flex-col items-center gap-2 lg:inset-x-auto lg:right-8 lg:bottom-8 lg:items-end">
        {/* Regiones vivas siempre montadas (un lector solo anuncia cambios dentro de una región
            que ya existía); cada aviso se anuncia una vez, en la región de su tono. */}
        <div role="status" className="flex w-full flex-col items-center gap-2 lg:items-end">
          {toasts.filter((t) => t.tone === 'success').map(renderToast)}
        </div>
        <div role="alert" className="flex w-full flex-col items-center gap-2 lg:items-end">
          {toasts.filter((t) => t.tone === 'error').map(renderToast)}
        </div>
        <div ref={setDock} className="flex w-full flex-col items-center empty:hidden lg:items-end" />
      </div>
    </ToastContext.Provider>
  );

  function renderToast(t: Toast) {
    return (
      <div
        key={t.id}
        className={`space pointer-events-auto flex w-full max-w-sm items-center gap-3 bg-space-850 py-2.5 pr-2.5 pl-4 shadow-float toast-in ${t.detail ? 'rounded-[22px]' : 'rounded-full'}`}
      >
        {t.tone === 'success' ? (
          <CircleCheck className="size-[18px] shrink-0 text-success" aria-hidden="true" />
        ) : (
          <CircleAlert className="size-[18px] shrink-0 text-danger" aria-hidden="true" />
        )}
        {t.detail ? (
          <p className="flex min-w-0 flex-1 flex-col text-[0.875rem] font-medium">
            {t.message}
            <span className="text-[0.8125rem] font-normal text-ink-2">{t.detail}</span>
          </p>
        ) : (
          <p className="flex-1 text-[0.875rem] font-medium">{t.message}</p>
        )}
        <button
          type="button"
          onClick={() => dismiss(t.id)}
          aria-label="Cerrar aviso"
          className="touch-target grid size-8 place-items-center rounded-full text-ink-3 transition-colors duration-120 hover:bg-sunken hover:text-ink"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
    );
  }
}
