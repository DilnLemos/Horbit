/**
 * Puerta del panel: decide con el rol de `me` antes de descargar nada del panel. Una cuenta sin
 * rol admin ve «Sin acceso» dentro del shell (la ruta no se oculta: el repositorio es público) y
 * no pide datos de administración; el fragmento perezoso `AdminSection` solo lo baja un admin.
 */
import { House } from 'lucide-react';
import { lazy } from 'react';

import { useDocumentTitle } from '../../lib/forms';
import { useUser } from '../../session';
import { ButtonLink } from '../../ui/Button';
import planetUrl from './planet-undiscovered.svg?url';

const AdminSection = lazy(() => import('./AdminSection'));

export function AdminGate() {
  const user = useUser();
  return user.role === 'admin' ? <AdminSection /> : <NoAccess />;
}

/** «Esta sección es solo para administradores» (también ante un 403 `admin_required`). */
export function NoAccess() {
  useDocumentTitle('Sin acceso');
  return (
    <div className="grid min-h-[calc(100dvh-14rem)] place-items-center md:min-h-[calc(100dvh-8rem)]">
      <div className="flex max-w-[30rem] flex-col items-center gap-3 px-2 text-center">
        <img src={planetUrl} alt="" width={132} height={96} className="mb-1" />
        <h1 className="font-display text-[2rem] leading-[0.96] font-extrabold uppercase sm:text-[2.5rem]">
          Esta sección es solo para administradores
        </h1>
        <p className="text-[0.9375rem] text-ink-2">
          Tu cuenta no tiene permiso para abrir el panel de administración. Si crees que deberías tenerlo, pídeselo a
          quien administra Horbit.
        </p>
        <ButtonLink to="/app/dashboard" variant="primary" className="mt-3" data-testid="no-access-home">
          <House className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
          Volver al dashboard
        </ButtonLink>
      </div>
    </div>
  );
}
