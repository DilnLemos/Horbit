import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { ApiError, errorMessage } from '../../api/client';
import { keys } from '../../api/hooks';
import { ErrorState } from '../../ui/misc';
import { NoAccess } from './AdminGate';

export function isAdminRequired(error: unknown): boolean {
  return error instanceof ApiError && error.status === 403 && error.code === 'admin_required';
}

/**
 * Error de una consulta del panel. Un 403 `admin_required` (el rol se quitó mientras la página
 * estaba abierta) muestra «Sin acceso» y vuelve a pedir `me` para que el raíl oculte el enlace.
 */
export function AdminError({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const qc = useQueryClient();
  const denied = isAdminRequired(error);
  useEffect(() => {
    if (denied) void qc.invalidateQueries({ queryKey: keys.me });
  }, [denied, qc]);
  if (denied) return <NoAccess />;
  return <ErrorState message={errorMessage(error)} onRetry={onRetry} />;
}
