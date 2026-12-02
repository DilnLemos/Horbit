import { Play, Square, Trash2 } from 'lucide-react';

import { formatTimer } from '../../lib/format';
import { Button, IconButton } from '../../ui/Button';
import { CompanyDot, Skeleton } from '../../ui/misc';
import { useTimerControls, useTimerElapsed } from './TimerProvider';

function LiveDot() {
  return (
    <span className="relative inline-flex size-2" aria-hidden="true">
      <span className="absolute inset-0 rounded-full bg-brass motion-safe:motion-safe:animate-[pulse-dot_2s_ease-in-out_infinite]" />
    </span>
  );
}

/** Bloque del cronómetro en la barra lateral (escritorio). */
export function TimerBlock() {
  const { running, loading, openStart, stop, stopping, requestDiscard } = useTimerControls();
  const elapsed = useTimerElapsed();

  if (loading) return <Skeleton className="h-[183px] rounded-xl" />;

  if (!running) {
    return (
      <section aria-label="Cronómetro" className="rounded-xl border border-line bg-surface p-4">
        <p className="label-caps text-ink-3">Cronómetro</p>
        <p className="mt-2 font-semibold tracking-[-0.01em] text-ink-3 tnum text-[1.75rem] leading-none">00:00:00</p>
        <p className="mt-2.5 text-[0.875rem] font-medium text-ink-2">Sin actividad en curso</p>
        <p className="mt-0.5 text-[0.8125rem] text-ink-3">Elige una actividad y empieza.</p>
        <Button
          variant="primary"
          size="sm"
          className="mt-3.5 w-full"
          icon={<Play className="size-3.5" aria-hidden="true" />}
          onClick={() => openStart()}
        >
          Iniciar cronómetro
        </Button>
      </section>
    );
  }

  return (
    <section aria-label="Cronómetro en marcha" className="rounded-xl border border-brass/45 bg-brass-deep/60 p-4">
      <div className="flex items-center gap-2">
        <LiveDot />
        <p className="label-caps text-brass-light">En marcha</p>
        <IconButton label="Descartar cronómetro" onClick={requestDiscard} className="-my-2 ml-auto -mr-2 size-7">
          <Trash2 className="size-3.5" aria-hidden="true" />
        </IconButton>
      </div>
      <p
        role="timer"
        aria-label="Tiempo transcurrido"
        className="mt-2 font-semibold tracking-[-0.01em] text-brass-light tnum text-[1.75rem] leading-none"
      >
        {formatTimer(elapsed)}
      </p>
      <p className="mt-2.5 truncate text-[0.875rem] font-medium text-ink" title={running.task.title}>
        {running.task.title}
      </p>
      <p className="mt-0.5 flex items-center gap-1.5 truncate text-[0.8125rem] text-ink-2">
        <CompanyDot color={running.company.color} />
        {running.company.name}
      </p>
      <Button
        variant="primary"
        size="sm"
        className="mt-3.5 w-full"
        loading={stopping}
        icon={<Square className="size-3 fill-current" aria-hidden="true" />}
        onClick={stop}
      >
        Detener y guardar
      </Button>
    </section>
  );
}

/** Barra fija del cronómetro en marcha sobre las pestañas (móvil). */
export function MobileTimerBar({ onOpen }: { onOpen: () => void }) {
  const { running, stop, stopping } = useTimerControls();
  const elapsed = useTimerElapsed();
  if (!running) return null;
  return (
    <div className="flex items-center gap-3 border-t border-brass/40 bg-brass-deep px-4 py-2">
      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-center gap-3 text-left"
        aria-label={`Ver cronómetro: ${running.task.title}`}
      >
        <LiveDot />
        <span role="timer" className="font-semibold text-brass-light tnum">
          {formatTimer(elapsed)}
        </span>
        <span className="truncate text-[0.875rem] text-ink-2">{running.task.title}</span>
      </button>
      <Button
        variant="primary"
        size="sm"
        onClick={stop}
        loading={stopping}
        icon={<Square className="size-3 fill-current" aria-hidden="true" />}
      >
        Detener
      </Button>
    </div>
  );
}

/** Pantalla del cronómetro en móvil: el tiempo en marcha ocupa la pantalla. */
export function TimerScreen({ onClose }: { onClose: () => void }) {
  const { running, openStart, stop, stopping, requestDiscard } = useTimerControls();
  const elapsed = useTimerElapsed();
  if (!running) {
    return (
      <div className="flex flex-col items-center gap-6 py-10 text-center">
        <p className="label-caps text-ink-3">Sin cronómetro en marcha</p>
        <p className="font-semibold text-ink-3 tnum text-[3.5rem] leading-none tracking-[-0.02em]">00:00:00</p>
        <Button
          variant="primary"
          className="w-full max-w-xs"
          icon={<Play className="size-4" aria-hidden="true" />}
          onClick={() => {
            onClose();
            openStart();
          }}
        >
          Iniciar cronómetro
        </Button>
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-5 py-8 text-center">
      <p className="flex items-center gap-2 label-caps text-brass-light">
        <LiveDot /> En marcha
      </p>
      <p
        role="timer"
        aria-label="Tiempo transcurrido"
        className="font-semibold text-brass-light tnum text-[3.5rem] leading-none tracking-[-0.02em]"
      >
        {formatTimer(elapsed)}
      </p>
      <div>
        <p className="text-lg font-semibold">{running.task.title}</p>
        <p className="mt-1 inline-flex items-center gap-2 text-ink-2">
          <CompanyDot color={running.company.color} />
          {running.company.name}
        </p>
      </div>
      <Button
        variant="primary"
        className="w-full max-w-xs"
        onClick={stop}
        loading={stopping}
        icon={<Square className="size-3.5 fill-current" aria-hidden="true" />}
      >
        Detener y guardar
      </Button>
      <Button variant="ghost" size="sm" onClick={requestDiscard}>
        Descartar sin guardar
      </Button>
    </div>
  );
}
