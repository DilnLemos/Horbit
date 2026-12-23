import { Play, Square, Trash2 } from 'lucide-react';
import { useSyncExternalStore, type ReactNode } from 'react';

import { formatMoney, formatTime, formatTimer } from '../../lib/format';
import { usePrefs } from '../../session';
import { Button, IconButton } from '../../ui/Button';
import { CompanyDot, Skeleton } from '../../ui/misc';
import { useTimerControls, useTimerElapsed } from './TimerProvider';

const reducedQuery = typeof window !== 'undefined' ? window.matchMedia?.('(prefers-reduced-motion: reduce)') : null;
function useReducedMotion(): boolean {
  return useSyncExternalStore(
    (cb) => {
      reducedQuery?.addEventListener('change', cb);
      return () => reducedQuery?.removeEventListener('change', cb);
    },
    () => !!reducedQuery?.matches,
    () => false,
  );
}

/** Ángulo del satélite: una vuelta = 60 min. Con movimiento reducido salta una vez por minuto. */
function useDialAngle(elapsed: number): number {
  const reduced = useReducedMotion();
  const inHour = elapsed % 3600;
  return ((reduced ? Math.floor(inHour / 60) * 60 : inHour) / 3600) * 360;
}

export function LiveDot({ className = 'bg-ink' }: { className?: string }) {
  return (
    <span
      className={`inline-block size-2 rounded-full ${className} motion-safe:animate-[pulse-dot_2s_var(--ease-in-out)_infinite]`}
      data-loop
      aria-hidden="true"
    />
  );
}

/** Dial pequeño: anillo con su satélite (decorativo). */
function MiniDial({ elapsed, running }: { elapsed: number; running: boolean }) {
  const angle = useDialAngle(elapsed);
  return (
    <svg className="size-6" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeOpacity={running ? 1 : 0.55} strokeWidth="1.5" />
      <g style={{ transform: `rotate(${running ? angle : -40}deg)`, transformOrigin: '12px 12px' }}>
        <circle cx="12" cy="2.5" r="2.2" fill="currentColor" fillOpacity={running ? 1 : 0.55} />
      </g>
    </svg>
  );
}

/** Bloque del cronómetro en el raíl (escritorio). Reposo: tarjeta espacial. En marcha: Solar. */
export function TimerBlock() {
  const { running, loading, openStart, stop, stopping, requestDiscard } = useTimerControls();
  const elapsed = useTimerElapsed();

  if (loading) return <Skeleton className="h-[216px] rounded-[var(--radius-card)]" />;

  if (!running) {
    return (
      <section
        aria-label="Cronómetro"
        className="rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-[var(--shadow-space)]"
      >
        <div className="flex items-center justify-between text-ink-3">
          <p className="label-caps">Cronómetro</p>
          <MiniDial elapsed={0} running={false} />
        </div>
        <p className="numeral mt-3 text-[3.25rem] text-ink-3">00:00:00</p>
        <p className="mt-3 text-[0.875rem] font-medium text-ink">Sin actividad en curso</p>
        <p className="mt-0.5 text-[0.8125rem] text-ink-3">Elige una actividad y empieza.</p>
        <Button
          variant="primary"
          size="sm"
          className="mt-4 w-full"
          icon={<Play className="size-4" strokeWidth={1.75} aria-hidden="true" />}
          onClick={() => openStart()}
        >
          Iniciar cronómetro
        </Button>
      </section>
    );
  }

  return (
    // Sobre Solar el texto es tinta: se sale del tema espacio.
    <section aria-label="Cronómetro en marcha" className="rounded-[var(--radius-card)] bg-solar p-4 text-[#0d0d12]">
      <div className="flex items-center gap-2">
        <LiveDot className="bg-[#0d0d12]" />
        <p className="label-caps">En marcha</p>
        <span className="ml-auto">
          <MiniDial elapsed={elapsed} running />
        </span>
      </div>
      <p role="timer" aria-label="Tiempo transcurrido" className="numeral mt-3 text-[3.25rem]">
        {formatTimer(elapsed)}
      </p>
      <p className="mt-3 line-clamp-2 text-[0.9375rem] leading-snug font-medium" title={running.task.title}>
        {running.task.title}
      </p>
      <p className="mt-1 flex items-center gap-1.5 truncate text-[0.8125rem]">
        <CompanyDot color={running.company.color} />
        {running.company.name}
      </p>
      <div className="mt-4 flex items-center gap-1">
        <button
          type="button"
          onClick={stop}
          disabled={stopping}
          aria-busy={stopping || undefined}
          className="touch-target inline-flex h-9 flex-1 items-center justify-center gap-2 rounded-full bg-[#0d0d12] px-4 text-[0.8125rem] font-semibold text-white transition-transform duration-160 ease-[var(--ease-out-expo)] active:scale-[0.97] disabled:opacity-60 motion-reduce:active:scale-100"
        >
          <Square className="size-3.5" strokeWidth={2} aria-hidden="true" />
          Detener y guardar
        </button>
        <IconButton label="Descartar cronómetro" onClick={requestDiscard} className="text-[#0d0d12] hover:bg-black/10">
          <Trash2 className="size-4" strokeWidth={1.75} aria-hidden="true" />
        </IconButton>
      </div>
    </section>
  );
}

/** Botón redondo del cronómetro (raíl compacto de tableta). */
export function TimerRoundButton({ onOpen }: { onOpen: () => void }) {
  const { running } = useTimerControls();
  const elapsed = useTimerElapsed();
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={running ? `Cronómetro en marcha: ${formatTimer(elapsed)}, ${running.task.title}` : 'Cronómetro'}
      title={running ? running.task.title : 'Cronómetro'}
      className={`touch-target grid size-12 place-items-center rounded-full transition-transform duration-160 active:scale-[0.94] ${
        running ? 'bg-solar text-[#0d0d12]' : 'bg-surface text-ink'
      }`}
    >
      <MiniDial elapsed={elapsed} running={!!running} />
    </button>
  );
}

/** Botón central del dock móvil: Solar solo si el cronómetro está en marcha. */
export function DockTimerButton({ onOpen }: { onOpen: () => void }) {
  const { running } = useTimerControls();
  const elapsed = useTimerElapsed();
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={running ? `Ver cronómetro: ${running.task.title}` : 'Cronómetro'}
      className={`touch-target -my-1 flex h-14 min-w-[5.5rem] items-center justify-center gap-2 rounded-full px-4 transition-transform duration-160 active:scale-[0.96] ${
        running ? 'bg-solar text-[#0d0d12]' : 'border border-line bg-sunken text-ink'
      }`}
    >
      {running ? (
        <>
          <LiveDot className="bg-[#0d0d12]" />
          <span role="timer" className="numeral text-[1.5rem]">
            {formatTimer(elapsed).replace(/^0(?=\d:)/, '')}
          </span>
        </>
      ) : (
        <Play className="size-5" strokeWidth={1.75} aria-hidden="true" />
      )}
    </button>
  );
}

/** Dial grande de la hoja del cronómetro (móvil): el arco Solar avanza una vuelta por hora. */
function BigDial({ elapsed, children }: { elapsed: number; children: ReactNode }) {
  const angle = useDialAngle(elapsed);
  const r = 116;
  const c = 2 * Math.PI * r;
  const rad = ((angle - 90) * Math.PI) / 180;
  return (
    <div className="relative mx-auto grid size-[260px] place-items-center">
      <svg className="absolute inset-0 size-full" viewBox="0 0 260 260" fill="none" aria-hidden="true">
        <circle cx="130" cy="130" r={r} stroke="var(--color-line-strong)" strokeWidth="1.5" />
        <circle
          cx="130"
          cy="130"
          r={r}
          stroke="var(--color-solar)"
          strokeWidth="3"
          strokeLinecap="round"
          strokeDasharray={`${(angle / 360) * c} ${c}`}
          transform="rotate(-90 130 130)"
        />
        <circle
          cx={130 + r * Math.cos(rad)}
          cy={130 + r * Math.sin(rad)}
          r="6"
          fill="var(--color-solar)"
          stroke="#f5f5f7"
          strokeWidth="1.5"
        />
      </svg>
      <div className="relative flex flex-col items-center gap-3">{children}</div>
    </div>
  );
}

/** Hoja del cronómetro en móvil y tableta: el tiempo en marcha ocupa la pantalla. */
export function TimerScreen({ onClose }: { onClose: () => void }) {
  const { running, openStart, stop, stopping, requestDiscard } = useTimerControls();
  const { tz, timeFormat } = usePrefs();
  const elapsed = useTimerElapsed();
  if (!running) {
    return (
      <div className="flex flex-col items-center gap-6 py-4 text-center">
        <BigDial elapsed={0}>
          <p className="label-caps text-ink-3">Sin cronómetro en marcha</p>
          <p className="numeral text-[4rem] text-ink-3">00:00:00</p>
        </BigDial>
        <Button
          variant="primary"
          className="w-full"
          icon={<Play className="size-4" strokeWidth={1.75} aria-hidden="true" />}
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
    <div className="flex flex-col items-center gap-6 py-2 text-center">
      <BigDial elapsed={elapsed}>
        <p role="timer" aria-label="Tiempo transcurrido" className="numeral text-[4.5rem]">
          {formatTimer(elapsed).replace(/^0(?=\d:)/, '')}
        </p>
        <p className="inline-flex items-center gap-2 text-[0.875rem] text-ink-2">
          <CompanyDot color={running.company.color} />
          {running.company.name}
        </p>
      </BigDial>
      <div>
        <p className="text-[1.375rem] leading-tight font-semibold">{running.task.title}</p>
        <p className="mt-2 text-[0.8125rem] text-ink-3 tnum">
          Desde las {formatTime(running.started_at, tz, timeFormat)} ·{' '}
          {formatMoney(running.hourly_rate, running.company.currency)} / h
        </p>
      </div>
      <div className="flex w-full flex-col gap-3">
        <Button
          variant="solar"
          className="h-14 w-full text-[0.9375rem]"
          onClick={stop}
          loading={stopping}
          icon={<Square className="size-4" strokeWidth={2} aria-hidden="true" />}
        >
          Detener y guardar
        </Button>
        <Button
          variant="secondary"
          className="h-12 w-full"
          onClick={requestDiscard}
          icon={<Trash2 className="size-4" strokeWidth={1.75} aria-hidden="true" />}
        >
          Descartar sin guardar
        </Button>
      </div>
    </div>
  );
}
