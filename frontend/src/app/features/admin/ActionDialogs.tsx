/**
 * Diálogos de las acciones de la ficha (Figma «Diálogos y avisos»): Suspender (con motivo),
 * Cambiar rol, Cerrar sesiones y Enviar enlace. Al confirmar, el botón pasa a carga y el diálogo
 * sigue abierto; con éxito se cierra y sale un aviso. Un 409/422 se muestra dentro del diálogo
 * con el `error.message` de la API; un error de red sale como aviso. El diálogo nunca se cierra
 * por un error.
 */
import { Ban, CircleAlert } from 'lucide-react';
import { useEffect, useId, useState, type ReactNode, type SubmitEvent } from 'react';

import { ApiError } from '../../api/client';
import { useRevokeSessions, useSendPasswordReset, useSetRole, useSuspendUser } from '../../api/admin';
import type { AdminUserDetail } from '../../api/types';
import { useUser } from '../../session';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { FieldError, Textarea } from '../../ui/Field';
import { useToast } from '../../ui/Toast';
import { describeUserAgent, type ActionKey } from './rules';

export type DialogAction = Exclude<ActionKey, 'reactivate'>;

export const REASON_MIN = 3;
export const REASON_MAX = 500;

/** Valida el motivo como el backend (recortado, 3–500). Devuelve el error o null. */
export function reasonError(reason: string): string | null {
  const length = reason.trim().length;
  if (length < REASON_MIN) return `Escribe al menos ${REASON_MIN} caracteres.`;
  if (length > REASON_MAX) return `Usa como máximo ${REASON_MAX} caracteres.`;
  return null;
}

function firstName(fullName: string): string {
  return fullName.trim().split(/\s+/)[0] ?? fullName;
}

/** «en Chrome en Windows y en Safari en iPhone»: los dispositivos distintos de las sesiones. */
function devicesPhrase(user: AdminUserDetail): string | null {
  const labels = [...new Set(user.sessions.map((s) => describeUserAgent(s.user_agent).label))];
  if (labels.length === 0) return null;
  const parts = labels.map((l) => `en ${l}`);
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} y ${parts[parts.length - 1]}`;
}

/** Error del servidor dentro del diálogo (role="alert"), con un título que dice qué falló. */
function ServerError({ title, message }: { title: string; message: string }) {
  return (
    <div
      role="alert"
      className="mt-4 flex items-start gap-2.5 rounded-[var(--radius-field)] border-[1.5px] border-danger/50 bg-danger-soft px-3.5 py-3 text-[0.8125rem]"
    >
      <CircleAlert className="mt-0.5 size-4 shrink-0 text-danger" strokeWidth={2} aria-hidden="true" />
      <div className="min-w-0">
        <p className="font-medium text-danger">{title}</p>
        <p className="mt-0.5 text-ink">{message}</p>
      </div>
    </div>
  );
}

/** Botones del pie: en escritorio Cancelar a la izquierda; en móvil apilados, la acción arriba. */
function Footer({ children }: { children: ReactNode }) {
  return <div className="flex w-full flex-col-reverse gap-2.5 sm:w-auto sm:flex-row">{children}</div>;
}

interface Props {
  action: DialogAction | null;
  user: AdminUserDetail;
  onClose: () => void;
}

/**
 * Un único diálogo montado que cambia de contenido según la acción: así el `<dialog>` conserva
 * el foco de quien lo abrió y la salida anima con el último contenido.
 */
export function ActionDialog({ action, user, onClose }: Props) {
  const me = useUser();
  const toast = useToast();
  const formId = useId();
  const suspend = useSuspendUser();
  const setRole = useSetRole();
  const revoke = useRevokeSessions();
  const reset = useSendPasswordReset();
  const [reason, setReason] = useState('');
  const [reasonErr, setReasonErr] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  // Cada apertura empieza limpia.
  useEffect(() => {
    if (!action) return;
    setReason('');
    setReasonErr(null);
    setServerError(null);
  }, [action]);

  const self = me.id === user.id;
  const name = user.full_name;
  const sessions = user.active_sessions;

  /** 409/422/429 → dentro del diálogo. Red (status 0) → aviso. El diálogo sigue abierto. */
  function fail(title: string) {
    return (error: unknown) => {
      if (error instanceof ApiError && error.status !== 0) setServerError(error.message);
      else toast(title, 'error', 'Revisa tu conexión e inténtalo de nuevo.');
    };
  }

  const pending = suspend.isPending || setRole.isPending || revoke.isPending || reset.isPending;
  const close = () => {
    if (!pending) onClose();
  };

  function submitSuspend(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const err = reasonError(reason);
    setReasonErr(err);
    if (err) return;
    setServerError(null);
    suspend.mutate(
      { id: user.id, reason: reason.trim() },
      {
        onSuccess: () => {
          onClose();
          toast(
            'Cuenta suspendida',
            'success',
            sessions > 0 ? `${name} · ${sessions === 1 ? '1 sesión cerrada' : `${sessions} sesiones cerradas`}` : name,
          );
        },
        onError: fail('No se pudo suspender'),
      },
    );
  }

  const toAdmin = user.role !== 'admin';
  function confirmRole() {
    setServerError(null);
    setRole.mutate(
      { id: user.id, role: toAdmin ? 'admin' : 'user' },
      {
        onSuccess: () => {
          onClose();
          toast('Rol actualizado', 'success', `${name} ahora es ${toAdmin ? 'Admin' : 'Usuario'}`);
        },
        onError: fail('No se pudo cambiar el rol'),
      },
    );
  }

  function confirmRevoke() {
    setServerError(null);
    revoke.mutate(user.id, {
      onSuccess: () => {
        onClose();
        toast('Sesiones cerradas', 'success', `${sessions === 1 ? '1 sesión' : `${sessions} sesiones`} de ${name}`);
      },
      onError: fail('No se pudieron cerrar las sesiones'),
    });
  }

  function confirmReset() {
    setServerError(null);
    reset.mutate(user.id, {
      onSuccess: () => {
        onClose();
        toast('Enlace enviado', 'success', `A ${user.email}`);
      },
      onError: fail('No se pudo enviar el enlace'),
    });
  }

  const cancel = (
    <Button onClick={close} data-autofocus={action === 'suspend' ? undefined : true} className="max-sm:w-full">
      Cancelar
    </Button>
  );

  let title = '';
  let description: ReactNode = null;
  let footer: ReactNode = null;
  let body: ReactNode = null;

  switch (action) {
    case 'suspend': {
      const length = reason.trim().length;
      const near = length >= REASON_MAX - 50;
      title = `¿Suspender a ${name}?`;
      description =
        sessions > 0
          ? `Dejará de poder entrar y se cerrarán ${sessions === 1 ? 'su sesión abierta' : `sus ${sessions} sesiones abiertas`}. Sus datos se conservan y puedes reactivarla cuando quieras.`
          : 'Dejará de poder entrar. Sus datos se conservan y puedes reactivarla cuando quieras.';
      body = (
        <form id={formId} onSubmit={submitSuspend} noValidate className="flex flex-col gap-2">
          <label htmlFor={`${formId}-reason`} className="text-[0.8125rem] font-medium">
            Motivo
          </label>
          <Textarea
            id={`${formId}-reason`}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              if (reasonErr) setReasonErr(reasonError(e.target.value));
            }}
            maxLength={REASON_MAX}
            rows={3}
            aria-invalid={!!reasonErr}
            aria-describedby={`${formId}-${reasonErr ? 'error' : 'hint'} ${formId}-count`}
            data-testid="admin-suspend-reason"
          />
          <div className="flex items-start justify-between gap-4 text-[0.8125rem]">
            {reasonErr ? (
              <FieldError id={`${formId}-error`}>{reasonErr}</FieldError>
            ) : (
              <p id={`${formId}-hint`} className="text-ink-3">
                Entre 3 y 500 caracteres. Queda en Auditoría; la persona no lo ve.
              </p>
            )}
            <p
              id={`${formId}-count`}
              className={`shrink-0 tnum ${reasonErr ? 'text-danger' : near ? 'text-ink' : 'text-ink-3'}`}
              aria-live={near ? 'polite' : 'off'}
            >
              <span className="sr-only">{near ? `Quedan ${REASON_MAX - length} caracteres. ` : ''}</span>
              <span aria-hidden={near}>
                {length} / {REASON_MAX}
              </span>
            </p>
          </div>
          {serverError && <ServerError title="No se pudo suspender" message={serverError} />}
        </form>
      );
      footer = (
        <Footer>
          {cancel}
          <Button
            type="submit"
            form={formId}
            variant="danger"
            loading={suspend.isPending}
            icon={<Ban className="size-4" strokeWidth={1.75} aria-hidden="true" />}
            className="max-sm:w-full"
            data-testid="admin-suspend-confirm"
          >
            Suspender cuenta
          </Button>
        </Footer>
      );
      break;
    }
    case 'role':
      title = toAdmin ? `¿Hacer admin a ${firstName(name)}?` : `¿Quitar el rol Admin a ${firstName(name)}?`;
      description = toAdmin
        ? 'Podrá ver este panel con los metadatos de todas las cuentas y suspender, reactivar o cerrar sesiones de otras personas. Puedes quitarle el rol cuando quieras.'
        : 'Dejará de ver este panel. Su cuenta y sus datos no cambian, y puedes devolverle el rol cuando quieras.';
      body = serverError && <ServerError title="No se pudo cambiar el rol" message={serverError} />;
      footer = (
        <Footer>
          {cancel}
          <Button variant="primary" loading={setRole.isPending} onClick={confirmRole} className="max-sm:w-full">
            {toAdmin ? 'Hacer admin' : 'Quitar admin'}
          </Button>
        </Footer>
      );
      break;
    case 'revoke_sessions': {
      const devices = devicesPhrase(user);
      title = sessions === 1 ? '¿Cerrar su sesión?' : `¿Cerrar sus ${sessions} sesiones?`;
      description = `${name} tendrá que volver a entrar${devices ? ` ${devices}` : ''}. Su contraseña no cambia.`;
      body = serverError && <ServerError title="No se pudieron cerrar las sesiones" message={serverError} />;
      footer = (
        <Footer>
          {cancel}
          <Button variant="primary" loading={revoke.isPending} onClick={confirmRevoke} className="max-sm:w-full">
            Cerrar sesiones
          </Button>
        </Footer>
      );
      break;
    }
    case 'password_reset':
      title = '¿Enviar el enlace?';
      description = self
        ? `Te llegará un correo a ${user.email} para elegir una contraseña nueva.`
        : `Le llegará un correo a ${user.email} para elegir una contraseña nueva. Tú no verás el enlace.`;
      body = serverError && <ServerError title="No se pudo enviar el enlace" message={serverError} />;
      footer = (
        <Footer>
          {cancel}
          <Button variant="primary" loading={reset.isPending} onClick={confirmReset} className="max-sm:w-full">
            Enviar enlace
          </Button>
        </Footer>
      );
      break;
  }

  return (
    <Dialog open={action !== null} onClose={close} title={title} description={description} size="sm" footer={footer}>
      {body ?? null}
    </Dialog>
  );
}
