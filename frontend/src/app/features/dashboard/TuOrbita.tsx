import { useEffect, useRef, type CSSProperties } from 'react';
import { Link } from 'react-router';

import type { CompanyRef, TimeEntry } from '../../api/types';
import { formatDuration, plural } from '../../lib/format';
import { stickerFill } from '../../lib/stickers';
import { pauseOrbitsWhenHidden } from '../../../scripts/universe';
import { MotionToggle } from '../../ui/MotionToggle';

/** Lienzo de diseño (px) del componente «Tu órbita» en Figma; todo escala con el ancho (cqw). */
const W = 520;
const H = 440;
const CX = 260;
const CY = 238;
const TILT = -12;
const K = 0.4;
/** Radio de cada órbita (de la más cercana al sol a la más lejana) y segundos por vuelta. */
const RINGS = [
  { r: 96, dur: 70 },
  { r: 156, dur: 96 },
  { r: 214, dur: 124 },
];

const cq = (px: number) => `${(px / W) * 100}cqw`;

export interface OrbitRow {
  company: CompanyRef;
  duration_seconds: number;
}

/**
 * Firma del dashboard: cada empresa es un planeta. Tamaño = horas del período; cercanía al sol =
 * actividad reciente. Los planetas orbitan despacio (se detienen al pasar el puntero, fuera de
 * vista, con «Pausar animación» y con movimiento reducido) y son enlaces a la empresa. Alternativa accesible: la lista
 * «Por empresa».
 */
export function TuOrbita({
  rows,
  recentEntries,
  running,
  runningSeconds,
  subtitle,
}: {
  rows: OrbitRow[];
  /** Registros recientes: el último de cada empresa decide su órbita. */
  recentEntries: TimeEntry[];
  running: TimeEntry | null;
  runningSeconds: number;
  subtitle: string;
}) {
  const systemRef = useRef<HTMLDivElement>(null);
  useEffect(() => (systemRef.current ? pauseOrbitsWhenHidden(systemRef.current) : undefined), []);

  const lastSeen = new Map<string, number>();
  for (const e of recentEntries) {
    const t = Date.parse(e.ended_at ?? e.started_at);
    if (t > (lastSeen.get(e.company.id) ?? 0)) lastSeen.set(e.company.id, t);
  }
  if (running) lastSeen.set(running.company.id, Date.now());

  const bodies = rows.filter((r) => r.duration_seconds > 0 || r.company.id === running?.company.id);
  // Más reciente primero → órbita interior.
  const ordered = [...bodies].sort((a, b) => (lastSeen.get(b.company.id) ?? 0) - (lastSeen.get(a.company.id) ?? 0));
  const maxSeconds = Math.max(1, ...bodies.map((b) => b.duration_seconds));
  const perRing = Math.ceil(ordered.length / RINGS.length) || 1;

  return (
    <section
      aria-labelledby="orbit-title"
      className="space relative flex min-h-[360px] flex-col overflow-hidden rounded-[var(--radius-space)] bg-surface shadow-[var(--shadow-space)]"
    >
      <StarDust />
      <div className="relative flex items-start gap-3 pt-6 pr-3 pl-6">
        <div className="min-w-0 flex-1">
          <h2 id="orbit-title" className="text-[1.0625rem] font-semibold tracking-[-0.01em]">
            Tu órbita
          </h2>
          <p className="mt-1 text-[0.8125rem] text-ink-3 tnum">{subtitle}</p>
        </div>
        <MotionToggle className="-mt-2.5 shrink-0" />
      </div>

      <div className="relative -mt-4 flex flex-1 items-center">
        <div
          ref={systemRef}
          className="orbit-system w-full [container-type:inline-size]"
          style={{ aspectRatio: `${W} / ${H - 60}` }}
        >
          <svg
            className="absolute inset-0 size-full"
            viewBox={`0 30 ${W} ${H - 60}`}
            preserveAspectRatio="xMidYMid meet"
            fill="none"
            aria-hidden="true"
          >
            {RINGS.map((ring) => (
              <ellipse
                key={ring.r}
                cx={CX}
                cy={CY}
                rx={ring.r}
                ry={ring.r * K}
                transform={`rotate(${TILT} ${CX} ${CY})`}
                stroke="#3A3A48"
              />
            ))}
            <circle cx={CX} cy={CY} r="44" fill="#FF5A1F" fillOpacity="0.14" />
            <circle cx={CX} cy={CY} r="23.25" fill="#FF5A1F" stroke="#F5F5F7" strokeWidth="1.5" />
          </svg>

          {ordered.map((row, i) => {
            const ringIndex = Math.min(RINGS.length - 1, Math.floor(i / perRing));
            const ring = RINGS[ringIndex];
            const slot = i % perRing;
            const size = 16 + Math.sqrt(row.duration_seconds / maxSeconds) * 16;
            const angle = (360 / perRing) * slot + ringIndex * 47 + 25;
            const isRunning = row.company.id === running?.company.id;
            const seconds = isRunning ? Math.max(row.duration_seconds, runningSeconds) : row.duration_seconds;
            return (
              <div
                key={row.company.id}
                className="orbit-track"
                style={
                  {
                    '--cx': `${(CX / W) * 100}%`,
                    '--cy': `${((CY - 30) / (H - 60)) * 100}%`,
                    '--tilt': `${TILT}deg`,
                    '--k': K,
                  } as CSSProperties
                }
              >
                <div className="orbit-arm" style={{ '--a': `${angle}deg`, '--dur': `${ring.dur}s` } as CSSProperties}>
                  <div className="orbit-body" style={{ '--r': cq(ring.r) } as CSSProperties}>
                    <div className="orbit-upright">
                      <Link
                        to={`/app/companies?id=${row.company.id}`}
                        aria-label={`${row.company.name}, ${formatDuration(seconds)}${isRunning ? ', en marcha' : ''}`}
                        className="orbit-hold group/planet grid place-items-center rounded-full focus-visible:outline-offset-4 before:absolute before:top-1/2 before:left-1/2 before:size-11 before:-translate-1/2 before:rounded-full before:content-['']"
                        style={{ width: cq(size + 14), height: cq(size + 14) }}
                      >
                        {isRunning && (
                          <span
                            className="absolute inset-0 rounded-full border-2 border-solar motion-safe:animate-[ring-breathe_2s_var(--ease-in-out)_infinite]"
                            data-loop
                            aria-hidden="true"
                          />
                        )}
                        <span
                          className="planet transition-transform duration-200 ease-[var(--ease-out-expo)] group-hover/planet:scale-110"
                          style={
                            {
                              width: cq(size),
                              '--c': stickerFill(row.company.color),
                              '--planet-edge': 'transparent',
                            } as CSSProperties
                          }
                          aria-hidden="true"
                        />
                        <span
                          className={`pointer-events-none absolute top-full left-1/2 mt-1 -translate-x-1/2 rounded-full border px-2.5 py-1 text-[0.6875rem] font-medium whitespace-nowrap tnum ${
                            isRunning
                              ? 'border-solar bg-surface text-ink'
                              : 'border-line bg-sunken text-ink opacity-0 transition-opacity duration-120 group-hover/planet:opacity-100 group-focus-visible/planet:opacity-100'
                          }`}
                          aria-hidden="true"
                        >
                          {row.company.name}{' '}
                          <span className={isRunning ? 'text-solar-text' : 'text-ink-3'}>
                            {isRunning ? 'en marcha · ' : ''}
                            {formatDuration(seconds)}
                          </span>
                        </span>
                      </Link>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <p className="relative px-6 pb-5 text-[0.75rem] text-ink-3">
        {bodies.length === 0
          ? 'Sin horas en este período: tus empresas aparecerán aquí como planetas.'
          : `Tamaño = horas · cercanía al sol = actividad reciente · ${plural(bodies.length, 'empresa', 'empresas')}`}
      </p>
    </section>
  );
}

/** Polvo de estrellas estático de la tarjeta (sin animación). */
function StarDust() {
  return (
    <svg className="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
      <defs>
        <pattern id="orbit-stars" width="140" height="120" patternUnits="userSpaceOnUse">
          <circle cx="12" cy="18" r="0.9" fill="#fff" fillOpacity="0.7" />
          <circle cx="78" cy="9" r="0.6" fill="#fff" fillOpacity="0.5" />
          <circle cx="121" cy="47" r="1.1" fill="#fff" fillOpacity="0.8" />
          <circle cx="46" cy="66" r="0.6" fill="#fff" fillOpacity="0.45" />
          <circle cx="98" cy="96" r="0.8" fill="#fff" fillOpacity="0.6" />
          <circle cx="23" cy="104" r="0.5" fill="#fff" fillOpacity="0.4" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#orbit-stars)" />
    </svg>
  );
}
