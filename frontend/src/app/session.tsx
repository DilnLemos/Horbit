import { createContext, useContext, useEffect, type ReactNode } from 'react';

import { ApiError, sessionEnded, UNAUTHORIZED_EVENT } from './api/client';
import { useMe } from './api/hooks';
import type { User } from './api/types';
import { ErrorState, OrbitGlyph } from './ui/misc';

const UserContext = createContext<User | null>(null);

export function useUser(): User {
  const user = useContext(UserContext);
  if (!user) throw new Error('useUser fuera de la sesión');
  return user;
}

function goToLogin() {
  if (sessionEnded()) return;
  const next = window.location.pathname + window.location.search + window.location.hash;
  window.location.replace(`/login?next=${encodeURIComponent(next)}`);
}

/** Exige sesión: sin ella redirige al login conservando la ruta a la que se quería ir. */
export function SessionGate({ children }: { children: ReactNode }) {
  const me = useMe();

  useEffect(() => {
    window.addEventListener(UNAUTHORIZED_EVENT, goToLogin);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, goToLogin);
  }, []);

  useEffect(() => {
    if (me.error instanceof ApiError && me.error.status === 401) goToLogin();
  }, [me.error]);

  if (me.data) return <UserContext.Provider value={me.data}>{children}</UserContext.Provider>;

  if (me.error && !(me.error instanceof ApiError && me.error.status === 401)) {
    return (
      <div className="mx-auto mt-24 max-w-md px-6">
        <ErrorState message="No pudimos cargar tu cuenta." onRetry={() => void me.refetch()} />
      </div>
    );
  }

  return (
    <div className="grid min-h-dvh place-items-center" role="status" aria-label="Cargando tu cuenta">
      <OrbitGlyph className="size-12 motion-safe:animate-pulse" onSpace />
    </div>
  );
}

/** Preferencias de presentación del usuario (zona horaria, formato de hora, semana). */
export function usePrefs() {
  const user = useUser();
  return {
    tz: user.timezone,
    timeFormat: user.preferences.time_format,
    weekStart: user.preferences.week_starts_on,
    calendarView: user.preferences.calendar_view,
    currency: user.currency,
  };
}
