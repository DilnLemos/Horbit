import { useEffect, useState } from 'react';

/**
 * Segundos transcurridos desde `startedAt` según el reloj del servidor (corrigiendo el desfase
 * del reloj local). Es solo presentación: la duración que cuenta la calcula el backend al detener.
 */
export function elapsedSeconds(startedAt: string, skewMs: number, nowMs: number = Date.now()): number {
  return Math.max(0, Math.floor((nowMs + skewMs - Date.parse(startedAt)) / 1000));
}

export function useElapsed(startedAt: string | null | undefined, skewMs: number): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!startedAt) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [startedAt]);
  return startedAt ? elapsedSeconds(startedAt, skewMs, now) : 0;
}
