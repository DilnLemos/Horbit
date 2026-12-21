import { useMutationState } from '@tanstack/react-query';
import { BadgeCheck, MailWarning, TriangleAlert } from 'lucide-react';
import { useEffect, useId, useState } from 'react';

import { RESEND_VERIFICATION_KEY, useResendVerification } from '../../api/hooks';
import { useUser } from '../../session';
import { Button, Spinner } from '../../ui/Button';
import { useToast } from '../../ui/Toast';
import { formatCountdown, resendView, type ResendAttempt } from './verification';

/** Último reenvío conocido: el aviso y Configuración lo comparten y sobrevive al cambiar de ruta. */
function useLatestResend(): ResendAttempt | undefined {
  const attempts = useMutationState({
    filters: { mutationKey: RESEND_VERIFICATION_KEY },
    select: (m) => ({ status: m.state.status, submittedAt: m.state.submittedAt, error: m.state.error }),
  });
  const last = attempts.at(-1);
  return last && last.status !== 'idle' ? { ...last, status: last.status } : undefined;
}

const STATUS_TEXT = {
  idle: '',
  sending: 'Enviando…',
  sent: 'Correo enviado. Revisa tu bandeja de entrada y la carpeta de spam.',
  limited: 'Llegaste al límite de reenvíos. Intenta de nuevo en una hora.',
  error: 'No pudimos enviar el correo. Inténtalo de nuevo.',
} as const;

/** Botón «Reenviar correo» con su texto de estado y la espera de 60 s tras un envío. */
export function ResendVerificationButton({
  fullWidthOnMobile = false,
  announce = true,
}: {
  fullWidthOnMobile?: boolean;
  /** `false` cuando otro aviso de la misma pantalla ya anuncia el estado. */
  announce?: boolean;
}) {
  const user = useUser();
  const toast = useToast();
  const resend = useResendVerification();
  const latest = useLatestResend();
  const [now, setNow] = useState(() => Date.now());
  const { phase, secondsLeft } = resendView(latest, Math.max(now, latest?.submittedAt ?? 0));

  // Un tic por segundo solo mientras corre la espera; el contador no se anuncia (no es role=status).
  const counting = phase === 'sent';
  useEffect(() => {
    if (!counting) return;
    setNow(Date.now());
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [counting]);

  // `aria-disabled` y no `disabled`: así el botón conserva el foco del teclado mientras envía, espera o está limitado.
  const blocked = phase === 'sending' || counting || phase === 'limited';
  const statusId = useId();
  const label =
    phase === 'sending' ? 'Enviando…' : counting ? `Reenviar en ${formatCountdown(secondsLeft)}` : 'Reenviar correo';
  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
      <Button
        size="sm"
        variant="secondary"
        className={`${fullWidthOnMobile ? 'max-sm:h-11 max-sm:w-full ' : ''}aria-disabled:cursor-not-allowed aria-disabled:opacity-45 aria-disabled:active:scale-100`}
        aria-disabled={blocked || undefined}
        aria-busy={phase === 'sending' || undefined}
        aria-describedby={blocked ? statusId : undefined}
        onClick={() => {
          if (blocked) return;
          resend.mutate(undefined, { onSuccess: () => toast('Correo enviado', 'success', user.email) });
        }}
      >
        {phase === 'sending' && <Spinner />}
        {label}
      </Button>
      {/* La región existe siempre: un lector de pantalla solo anuncia lo que cambia dentro de ella. */}
      <p
        id={statusId}
        role={announce ? 'status' : undefined}
        className={`text-[0.8125rem] ${phase === 'limited' || phase === 'error' ? 'font-medium text-danger' : 'text-ink-2'}`}
      >
        {phase !== 'idle' && (
          <span key={phase} className="inline-block animate-[fade-in_120ms_ease_both]">
            {STATUS_TEXT[phase]}
          </span>
        )}
      </p>
    </div>
  );
}

/** Franja de aviso al inicio de cada pantalla de /app/* mientras el correo no esté verificado. */
export function EmailVerificationBanner() {
  const user = useUser();
  // `=== null`, no `!`: un backend viejo no envía el campo y entonces no hay aviso.
  if (user.email_verified_at !== null) return null;
  return (
    <section
      aria-label="Verificación del correo"
      className="mb-6 flex flex-col gap-3 rounded-[var(--radius-field)] border border-warning/35 bg-warning-soft px-4 py-3.5 text-ink md:flex-row md:items-center md:justify-between md:gap-6"
    >
      <div className="flex min-w-0 items-start gap-3">
        <MailWarning className="mt-0.5 size-5 shrink-0 text-warning" strokeWidth={1.75} aria-hidden="true" />
        <p className="text-[0.9375rem] [overflow-wrap:anywhere]">
          <strong className="font-semibold">Confirma tu correo:</strong> te enviamos un enlace a{' '}
          <span className="font-medium">{user.email}</span>.
        </p>
      </div>
      <ResendVerificationButton fullWidthOnMobile />
    </section>
  );
}

/** Estado del correo junto a su etiqueta en Configuración; sin el campo (backend viejo) no muestra nada. */
export function EmailStatusChip() {
  const { email_verified_at } = useUser();
  if (email_verified_at === undefined) return null;
  const verified = email_verified_at !== null;
  const Icon = verified ? BadgeCheck : TriangleAlert;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[0.75rem] font-semibold ${
        verified ? 'bg-success-soft text-success' : 'bg-warning-soft text-warning'
      }`}
    >
      <Icon className="size-3.5" strokeWidth={2} aria-hidden="true" />
      {verified ? 'Verificado' : 'Sin verificar'}
    </span>
  );
}
