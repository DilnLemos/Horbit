import { ApiError } from '../../api/client';

/** Espera entre reenvíos, solo en la interfaz: el límite real (3 por hora) vive en el backend. */
export const RESEND_COOLDOWN_MS = 60_000;

export type ResendPhase = 'idle' | 'sending' | 'sent' | 'limited' | 'error';

/** Lo que `useMutationState` conoce del último reenvío. */
export interface ResendAttempt {
  status: 'pending' | 'success' | 'error';
  /** Milisegundos desde la época en que se lanzó la petición. */
  submittedAt: number;
  error?: unknown;
}

/** Fase del aviso y segundos de espera restantes, a partir del último intento y de la hora. */
export function resendView(
  latest: ResendAttempt | undefined,
  now: number,
): { phase: ResendPhase; secondsLeft: number } {
  if (!latest) return { phase: 'idle', secondsLeft: 0 };
  if (latest.status === 'pending') return { phase: 'sending', secondsLeft: 0 };
  if (latest.status === 'error') {
    const limited = latest.error instanceof ApiError && latest.error.status === 429;
    return { phase: limited ? 'limited' : 'error', secondsLeft: 0 };
  }
  const left = RESEND_COOLDOWN_MS - (now - latest.submittedAt);
  return left > 0 ? { phase: 'sent', secondsLeft: Math.ceil(left / 1000) } : { phase: 'idle', secondsLeft: 0 };
}

/** 58 → «0:58». */
export function formatCountdown(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}
