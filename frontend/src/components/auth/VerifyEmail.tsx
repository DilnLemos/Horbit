import { useEffect, useRef, useState } from 'react';

import { api, ApiError, errorMessage } from '../../app/api/client';
import { Button, buttonClass } from '../../app/ui/Button';

type State = 'ready' | 'confirming' | 'done' | 'invalid' | 'network';

const COPY: Record<State, { title: string; lead: string }> = {
  ready: { title: 'Confirma tu correo', lead: 'Pulsa el botón para terminar de verificar tu correo.' },
  confirming: { title: 'Confirma tu correo', lead: 'Estamos confirmando tu correo…' },
  done: { title: 'Correo confirmado', lead: 'Listo: tu correo quedó verificado.' },
  invalid: { title: 'Este enlace ya no sirve', lead: 'Venció o ya se usó. Pide uno nuevo para confirmar tu correo.' },
  network: { title: 'No pudimos confirmar', lead: 'Algo falló al conectar. Inténtalo de nuevo.' },
};

/** Página a la que lleva el enlace del correo: solo confirma al pulsar el botón (D4 de F1-04). */
export default function VerifyEmail() {
  const [token] = useState(() => new URLSearchParams(window.location.search).get('token'));
  const [state, setState] = useState<State>(token ? 'ready' : 'invalid');
  const [signedIn, setSignedIn] = useState(false);
  const [resend, setResend] = useState<{ pending: boolean; message?: string; failed?: boolean }>({ pending: false });
  const [detail, setDetail] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  // La sesión solo decide qué acción se ofrece (ir a la app o entrar); el token manda sobre la cuenta.
  useEffect(() => {
    api('/auth/me', { quietUnauthorized: true }).then(
      () => setSignedIn(true),
      () => undefined,
    );
  }, []);

  // Al cambiar de estado el foco va al h1, para teclado y lectores de pantalla.
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus();
  }, [state]);

  async function confirm() {
    setState('confirming');
    try {
      await api('/auth/email/verify', { method: 'POST', body: { token } });
      setState('done');
    } catch (error) {
      if (error instanceof ApiError && error.code === 'invalid_verification_token') setState('invalid');
      else {
        setDetail(errorMessage(error));
        setState('network');
      }
    }
  }

  async function sendNewLink() {
    setResend({ pending: true });
    try {
      const res = await api<{ message: string }>('/auth/email/resend', { method: 'POST' });
      setResend({ pending: false, message: res.message });
    } catch (error) {
      setResend({ pending: false, message: errorMessage(error), failed: true });
    }
  }

  const { title, lead } = COPY[state];
  return (
    <div>
      <h1 ref={headingRef} tabIndex={-1} className="display text-[3rem] outline-none lg:text-[4rem]">
        {title}
      </h1>
      <p className="mt-4 text-[0.9375rem] leading-relaxed text-ink-2">
        {state === 'network' && detail ? detail : lead}
      </p>
      <div className="mt-8 flex flex-col gap-3">
        {(state === 'ready' || state === 'confirming') && (
          <Button variant="primary" loading={state === 'confirming'} onClick={confirm}>
            {state === 'confirming' ? 'Confirmando…' : 'Confirmar mi correo'}
          </Button>
        )}
        {state === 'network' && (
          <Button variant="primary" onClick={confirm}>
            Reintentar
          </Button>
        )}
        {state === 'done' && (
          <a href={signedIn ? '/app/dashboard' : '/login'} className={buttonClass('primary', 'md')}>
            {signedIn ? 'Ir a Horbit' : 'Iniciar sesión'}
          </a>
        )}
        {state === 'invalid' &&
          (signedIn ? (
            <>
              <Button variant="primary" loading={resend.pending} onClick={sendNewLink}>
                Enviarme un enlace nuevo
              </Button>
              <p
                role="status"
                className={`text-[0.8125rem] ${resend.failed ? 'font-medium text-danger' : 'text-ink-2'}`}
              >
                {resend.message}
              </p>
            </>
          ) : (
            <a href="/login?next=/app/settings" className={buttonClass('primary', 'md')}>
              Iniciar sesión para pedir uno nuevo
            </a>
          ))}
      </div>
    </div>
  );
}
