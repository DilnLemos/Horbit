import { Pause, Play } from 'lucide-react';
import { useEffect, useState } from 'react';

import { MOTION_EVENT, motionPaused } from '../../scripts/universe';

const STORAGE_KEY = 'horbit:motion';

/**
 * «Pausar animación» dentro de la app (WCAG 2.2.2): la misma preferencia que el botón de las
 * páginas estáticas (`MotionToggle.astro`). Detiene órbitas, estrellas y meteoritos y se recuerda.
 * No aparece con movimiento reducido: ahí nada se mueve.
 */
export function MotionToggle({ className = '' }: { className?: string }) {
  const [paused, setPaused] = useState(motionPaused);

  useEffect(() => {
    const sync = () => setPaused(motionPaused());
    document.addEventListener(MOTION_EVENT, sync);
    return () => document.removeEventListener(MOTION_EVENT, sync);
  }, []);

  function toggle() {
    const next = !motionPaused();
    document.documentElement.toggleAttribute('data-motion-paused', next);
    try {
      if (next) localStorage.setItem(STORAGE_KEY, 'paused');
      else localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Sin almacenamiento: la pausa dura lo que la página.
    }
    document.dispatchEvent(new Event(MOTION_EVENT));
  }

  const Icon = paused ? Play : Pause;
  return (
    <button
      type="button"
      onClick={toggle}
      className={`inline-flex h-11 items-center gap-2 rounded-full px-3 text-[0.8125rem] text-ink-2 transition-colors duration-120 hover:text-ink motion-reduce:hidden ${className}`}
    >
      <Icon className="size-3.5" fill="currentColor" strokeWidth={0} aria-hidden="true" />
      {paused ? 'Reanudar animación' : 'Pausar animación'}
    </button>
  );
}
