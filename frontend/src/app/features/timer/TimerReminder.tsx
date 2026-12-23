import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

import { ApiError } from '../../api/client';
import { keys, useContinueTimer } from '../../api/hooks';
import type { TimeEntry } from '../../api/types';
import { formatDuration } from '../../lib/format';
import { onTabChange } from '../../lib/tabs';
import { useUser } from '../../session';
import { Button, Spinner } from '../../ui/Button';
import { CompanyDot } from '../../ui/misc';
import { useToast, useToastDock } from '../../ui/Toast';
import { ringOnce } from './chime';
import { useDueReminder } from './reminder';
import { useTimerControls } from './TimerProvider';
import { LiveDot } from './TimerViews';
import { elapsedSeconds, useElapsed } from './useElapsed';

/** Lo que dura la salida, con margen, si no llega `transitionend`. */
const EXIT_FALLBACK_MS = 320;
const TITLE = 'Tu cronómetro sigue encendido';

interface Shown {
  key: string;
  onLoad: boolean;
  entry: TimeEntry;
}

/** Aviso de cronómetro encendido (AC-TIME-15): no roba el foco y suena una sola vez. */
export function TimerReminder() {
  const { running, skewMs, reminderAt, refetch } = useTimerControls();
  const chime = useUser().preferences.timer_chime_enabled !== false;
  const dock = useToastDock();
  const qc = useQueryClient();
  const due = useDueReminder(running?.id, reminderAt, skewMs, refetch);
  const visibleKey = due && running ? due.key : null;

  useEffect(
    () =>
      onTabChange(() => {
        void qc.invalidateQueries({ queryKey: keys.timer });
        void qc.invalidateQueries({ queryKey: keys.me });
      }),
    [qc],
  );

  // La copia mantiene montado el aviso durante la salida, con el último contenido visible.
  const [shown, setShown] = useState<Shown | null>(null);
  if (due && running && (shown?.key !== due.key || shown.entry !== running)) setShown({ ...due, entry: running });
  const closing = !!shown && shown.key !== visibleKey;

  const ringKey = due && !due.onLoad && chime ? visibleKey : null;
  useEffect(() => {
    if (ringKey) return ringOnce(ringKey);
  }, [ringKey]);

  // Se anuncia una vez; con un diálogo modal abierto el resto es inerte y espera a que se cierre.
  const [announcement, setAnnouncement] = useState('');
  useEffect(() => {
    if (!visibleKey || !running) {
      setAnnouncement('');
      return;
    }
    const time = formatDuration(elapsedSeconds(running.started_at, skewMs));
    const say = () => setAnnouncement(`${TITLE}. Lleva ${time} en marcha.`);
    const dialog = document.querySelector('dialog[open]');
    if (!dialog) return say();
    dialog.addEventListener('close', say, { once: true });
    return () => dialog.removeEventListener('close', say);
  }, [visibleKey]);

  return (
    <>
      <p role="status" className="sr-only">
        {announcement}
      </p>
      {shown &&
        dock &&
        createPortal(
          <Notice
            key={shown.key}
            entry={shown.entry}
            onLoad={shown.onLoad}
            closing={closing}
            onClosed={() => setShown(null)}
          />,
          dock,
        )}
    </>
  );
}

function Notice({
  entry,
  onLoad,
  closing,
  onClosed,
}: Pick<Shown, 'entry' | 'onLoad'> & {
  closing: boolean;
  onClosed: () => void;
}) {
  const { skewMs, stopWith, stopping, refetch } = useTimerControls();
  const minutes = useUser().preferences.timer_reminder_minutes ?? 120;
  const keepWorking = useContinueTimer();
  const toast = useToast();
  const elapsed = useElapsed(entry.started_at, skewMs);
  const [error, setError] = useState<string | null>(null);
  const ref = useRef<HTMLElement>(null);
  const hadFocus = useRef(false);
  const busy = stopping || keepWorking.isPending;

  const focusMain = () => document.getElementById('main')?.focus({ preventScroll: true });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || closing) return;
    const root = document.documentElement;
    const reserve = () => {
      const offset = parseFloat(getComputedStyle(el.parentElement!.parentElement!).bottom) || 0;
      root.style.setProperty('--timer-reminder-h', `${el.offsetHeight + offset}px`);
    };
    reserve();
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(reserve);
    observer?.observe(el);
    return () => {
      observer?.disconnect();
      root.style.removeProperty('--timer-reminder-h');
    };
  }, [closing]);

  function finish() {
    // Un diálogo pudo intentar devolver el foco a un botón de este aviso, ya inerte.
    if (hadFocus.current && document.activeElement === document.body) focusMain();
    onClosed();
  }

  useLayoutEffect(() => {
    if (!closing) return;
    if (ref.current?.contains(document.activeElement)) focusMain();
    const id = window.setTimeout(finish, EXIT_FALLBACK_MS);
    return () => window.clearTimeout(id);
  }, [closing]);

  function stop() {
    if (busy) return;
    setError(null);
    stopWith(() => setError('No pudimos detener el cronómetro. Revisa tu conexión e inténtalo de nuevo.'));
  }

  function respond() {
    if (busy) return;
    setError(null);
    keepWorking.mutate(undefined, {
      onSuccess: () => toast(`Te avisaremos de nuevo en ${formatDuration(minutes * 60)}.`),
      onError: (e) => {
        if (e instanceof ApiError && e.code === 'no_running_timer') void refetch();
        else setError('No pudimos guardar tu respuesta. Revisa tu conexión e inténtalo de nuevo.');
      },
    });
  }

  return (
    <section
      ref={ref}
      aria-label="Aviso del cronómetro"
      inert={closing}
      onFocus={() => (hadFocus.current = true)}
      onTransitionEnd={(e) => closing && e.target === e.currentTarget && finish()}
      className={`space pointer-events-auto flex w-full max-w-sm flex-col gap-3 rounded-[var(--radius-card)] border-[1.5px] border-edge bg-space-850 p-4 shadow-float ${
        closing ? 'toast-out' : onLoad ? '' : 'toast-in'
      }`}
    >
      <div className="flex flex-col gap-1">
        <p className="flex items-center gap-2 text-[0.9375rem] font-semibold">
          <LiveDot className="bg-solar" />
          {TITLE}
        </p>
        <p className="tnum text-[0.8125rem] text-ink-2">Lleva {formatDuration(elapsed)} en marcha</p>
        <p className="flex min-w-0 items-center gap-2 text-[0.875rem]">
          {entry.company.color && <CompanyDot color={entry.company.color} />}
          <span className="truncate">
            {entry.task.title} · {entry.company.name}
          </span>
        </p>
      </div>
      {error && (
        <p role="alert" className="text-[0.8125rem] font-medium text-danger">
          {error}
        </p>
      )}
      {/* `aria-disabled` y no `disabled`: el botón conserva el foco mientras dura la petición. */}
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          onClick={stop}
          aria-disabled={busy || undefined}
          aria-busy={stopping || undefined}
          icon={stopping ? <Spinner /> : undefined}
          className="aria-disabled:opacity-45"
        >
          Detener
        </Button>
        <Button
          variant="primary"
          onClick={respond}
          aria-disabled={busy || undefined}
          aria-busy={keepWorking.isPending || undefined}
          icon={keepWorking.isPending ? <Spinner /> : undefined}
          className="aria-disabled:opacity-45"
        >
          Sigo trabajando
        </Button>
      </div>
    </section>
  );
}
