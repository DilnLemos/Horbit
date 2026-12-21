import { describe, expect, it } from 'vitest';

import { ApiError } from '../../api/client';
import { RESEND_COOLDOWN_MS, formatCountdown, resendView } from './verification';

// AC-AUTH-20 y AC-AUTH-23 (lógica del aviso): fases del reenvío y espera de 60 s en la interfaz.
const T0 = 1_000_000;
const sent = { status: 'success', submittedAt: T0 } as const;

describe('resendView', () => {
  it('sin intento previo está en reposo', () => {
    expect(resendView(undefined, T0)).toEqual({ phase: 'idle', secondsLeft: 0 });
  });

  it('mientras la petición viaja está enviando', () => {
    expect(resendView({ status: 'pending', submittedAt: T0 }, T0 + 100).phase).toBe('sending');
  });

  it('tras un envío correcto cuenta hacia atrás desde 60 s', () => {
    expect(RESEND_COOLDOWN_MS).toBe(60_000);
    expect(resendView(sent, T0)).toEqual({ phase: 'sent', secondsLeft: 60 });
    expect(resendView(sent, T0 + 2_000)).toEqual({ phase: 'sent', secondsLeft: 58 });
    expect(resendView(sent, T0 + 59_001)).toEqual({ phase: 'sent', secondsLeft: 1 });
  });

  it('a los 60 s exactos vuelve a reposo y se puede reenviar', () => {
    expect(resendView(sent, T0 + 60_000)).toEqual({ phase: 'idle', secondsLeft: 0 });
  });

  it('un 429 es el estado de límite alcanzado', () => {
    const error = new ApiError(429, 'rate_limited', 'Demasiados intentos');
    expect(resendView({ status: 'error', submittedAt: T0, error }, T0 + 1_000).phase).toBe('limited');
  });

  it('cualquier otro fallo es un error reintentable', () => {
    const error = new ApiError(500, 'internal_error', 'Error');
    expect(resendView({ status: 'error', submittedAt: T0, error }, T0 + 1_000).phase).toBe('error');
    expect(resendView({ status: 'error', submittedAt: T0, error: new TypeError('red') }, T0).phase).toBe('error');
  });
});

describe('formatCountdown', () => {
  it('formatea minutos y segundos con dos dígitos de segundos', () => {
    expect(formatCountdown(58)).toBe('0:58');
    expect(formatCountdown(5)).toBe('0:05');
    expect(formatCountdown(60)).toBe('1:00');
  });
});
