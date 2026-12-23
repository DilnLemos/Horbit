import { useEffect, useRef, useState } from 'react';

interface DueReminder {
  /** Identifica la cuenta atrás: cambia al responder, al cambiar el umbral o el cronómetro. */
  key: string;
  /** Ya estaba vencido al verlo por primera vez: se muestra sin animación ni campana. */
  onLoad: boolean;
}

/** El aviso vencido, o `null`. Al llegar la hora vuelve a preguntar al servidor antes de mostrarlo. */
export function useDueReminder(
  entryId: string | undefined,
  reminderAt: string | null,
  skewMs: number,
  refetch: () => Promise<unknown>,
): DueReminder | null {
  const key = entryId && reminderAt ? `${entryId}:${reminderAt}` : null;
  const [due, setDue] = useState<DueReminder | null>(null);
  const waited = useRef<string | null>(null);

  useEffect(() => {
    if (!key || !reminderAt || due?.key === key) return;
    const wait = Date.parse(reminderAt) - (Date.now() + skewMs);
    if (wait > 0) waited.current = key;
    else if (waited.current !== key) {
      setDue({ key, onLoad: true });
      return;
    }
    const id = window.setTimeout(
      // Si la consulta falla se conserva lo último sabido y el aviso aparece igual.
      () => void refetch().finally(() => setDue({ key, onLoad: false })),
      Math.max(wait, 0),
    );
    return () => window.clearTimeout(id);
  }, [key, reminderAt, skewMs, refetch, due]);

  return due && due.key === key ? due : null;
}
