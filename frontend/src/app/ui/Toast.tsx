import { CircleCheck, CircleAlert, X } from 'lucide-react';
import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

type Tone = 'success' | 'error';
interface Toast {
  id: number;
  tone: Tone;
  message: string;
}

const ToastContext = createContext<(message: string, tone?: Tone) => void>(() => {});

export function useToast() {
  return useContext(ToastContext);
}

let nextId = 1;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), []);
  const push = useCallback(
    (message: string, tone: Tone = 'success') => {
      const id = nextId++;
      setToasts((t) => [...t.slice(-2), { id, tone, message }]);
      // Los errores se quedan hasta que se cierran (WCAG 2.2.1): pueden traer algo que leer con calma.
      if (tone === 'success') window.setTimeout(() => dismiss(id), 4000);
    },
    [dismiss],
  );
  const value = useMemo(() => push, [push]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="pointer-events-none fixed inset-x-4 bottom-24 z-50 flex flex-col items-center gap-2 lg:inset-x-auto lg:right-6 lg:bottom-6 lg:items-end">
        {/* Regiones vivas siempre montadas (un lector solo anuncia cambios dentro de una región
            que ya existía); cada aviso se anuncia una vez, en la región de su tono. */}
        <div role="status" className="flex w-full flex-col items-center gap-2 lg:items-end">
          {toasts.filter((t) => t.tone === 'success').map(renderToast)}
        </div>
        <div role="alert" className="flex w-full flex-col items-center gap-2 lg:items-end">
          {toasts.filter((t) => t.tone === 'error').map(renderToast)}
        </div>
      </div>
    </ToastContext.Provider>
  );

  function renderToast(t: Toast) {
    return (
      <div
        key={t.id}
        className="pointer-events-auto flex w-full max-w-sm animate-[fade-in_180ms_var(--ease-out-expo)] items-start gap-3 rounded-lg border border-line-strong bg-raised px-4 py-3 shadow-float"
      >
        {t.tone === 'success' ? (
          <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
        ) : (
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
        )}
        <p className="flex-1 text-[0.875rem]">{t.message}</p>
        <button
          type="button"
          onClick={() => dismiss(t.id)}
          aria-label="Cerrar aviso"
          className="touch-target -my-1 grid size-7 place-items-center rounded-md text-ink-3 hover:text-ink"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      </div>
    );
  }
}
