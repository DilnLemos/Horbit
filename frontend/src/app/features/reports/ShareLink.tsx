/** «Enlace temporal» del diálogo «Enviar a aprobación»: crear, copiar y revocar. */
import { Check, CircleAlert, CircleCheck, Copy, Link as LinkIcon, RotateCcw, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { ApiError } from '../../api/client';
import { useCreateShare, useRevokeShare, useShares } from '../../api/hooks';
import type { Report, ShareItem } from '../../api/types';
import { formatDate, formatDateTime, formatTime } from '../../lib/format';
import { localDate } from '../../lib/zoned';
import { usePrefs } from '../../session';
import { Button } from '../../ui/Button';
import { Field, Input } from '../../ui/Field';
import { Segmented, Skeleton } from '../../ui/misc';

/**
 * Se ve «30 min» y se lee «30 minutos»: el resto va en el texto, a tamaño cero. Con `aria-label`
 * el nombre no contendría la etiqueta visible (WCAG 2.5.3, lo marca axe).
 */
const short = (visible: string, rest: string) => (
  <>
    {visible}
    <span className="text-[0px]">{rest}</span>
  </>
);

const EXPIRATIONS = [
  { value: '30', label: short('30 min', 'utos') },
  { value: '60', label: short('1 h', 'ora') },
  { value: '720', label: short('12 h', 'oras') },
  { value: '1440', label: short('24 h', 'oras') },
];

const periodText = (period: ShareItem['period']) => `${formatDate(period.from)} – ${formatDate(period.to)}`;

/**
 * Devuelve el cuerpo y el pie. Es un hook para que «creado» sobreviva al cambiar a PDF y volver:
 * vive en el diálogo y se pierde al cerrarlo.
 */
export function useShareLink(report: Report, active: boolean, onClose: () => void) {
  const { tz, timeFormat } = usePrefs();
  const companyId = report.company.id;
  const shares = useShares(companyId, active);
  const create = useCreateShare(companyId);
  const [expiresIn, setExpiresIn] = useState('1440');
  const [copy, setCopy] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [flash, setFlash] = useState(false);
  const [revoked, setRevoked] = useState(0);
  const focusCopy = useRef(false);
  const focusCreate = useRef(false);
  const listTitle = useRef<HTMLHeadingElement>(null);
  const createError = useRef<HTMLDivElement>(null);
  const created = create.data;
  const creating = create.isPending;
  const limited = create.error instanceof ApiError && create.error.status === 429;
  // Con el límite no se ofrece reintentar: enseguida volvería a fallar.
  const retry = create.isError && !limited;

  useEffect(() => {
    if (!flash) return;
    const timer = window.setTimeout(() => setFlash(false), 2000);
    return () => window.clearTimeout(timer);
  }, [flash]);

  useEffect(() => {
    if (!revoked) return;
    const timer = window.setTimeout(() => setRevoked(0), 4000);
    return () => window.clearTimeout(timer);
  }, [revoked]);

  // El pie queda fijo: sin esto el error podría quedar fuera de la vista.
  useEffect(() => {
    if (create.isError) createError.current?.scrollIntoView?.({ block: 'nearest' });
  }, [create.isError]);

  function submit() {
    if (creating) return;
    create.mutate(
      { from: report.period.from, to: report.period.to, expires_in_minutes: Number(expiresIn) },
      // Mientras crea, el botón está deshabilitado y pierde el foco: se le devuelve si falla.
      { onSuccess: () => (focusCopy.current = true), onError: () => (focusCreate.current = true) },
    );
  }

  function reset() {
    create.reset();
    setCopy('idle');
    setFlash(false);
  }

  async function copyLink(url: string) {
    try {
      await navigator.clipboard.writeText(url);
      setCopy('copied');
      setFlash(true);
    } catch {
      setCopy('failed');
      setFlash(false);
    }
  }

  function onRevoked(id: string) {
    if (id === created?.id) reset(); // No se ofrece copiar un enlace que ya no abre.
    setRevoked((n) => n + 1);
    listTitle.current?.focus();
  }

  const body = (
    <div className="flex flex-col gap-5">
      {/* La región viva existe siempre: un lector solo anuncia cambios dentro de una que ya estaba. */}
      <div role="status" className={created ? '' : 'sr-only'}>
        {creating && 'Creando enlace…'}
        {created && (
          <div className="flex gap-3 rounded-[16px] bg-success-soft px-4 py-3.5 text-[0.8125rem]">
            <Check className="mt-0.5 size-[18px] shrink-0 text-success" strokeWidth={2} aria-hidden="true" />
            <div>
              <p className="text-[0.9375rem] font-semibold text-success">
                {copy === 'copied' ? 'Enlace copiado' : 'Enlace creado'}
              </p>
              <p className="mt-0.5">
                {copy === 'copied'
                  ? 'Pégalo en el mensaje para la empresa. No volverá a mostrarse.'
                  : 'Cópialo ahora: por seguridad, solo se muestra esta vez.'}
              </p>
            </div>
          </div>
        )}
      </div>

      {created ? (
        <div className="flex flex-col gap-2">
          <Field label="Enlace">
            {(control) => (
              <Input
                {...control}
                readOnly
                value={created.url}
                onFocus={(e) => e.target.select()}
                className="cursor-text! border-edge! bg-surface! text-ellipsis text-ink!"
              />
            )}
          </Field>
          {copy === 'failed' ? (
            <p role="alert" className="text-[0.8125rem] font-medium text-danger">
              No se pudo copiar. Selecciona el enlace y cópialo a mano.
            </p>
          ) : (
            <p className="text-[0.8125rem] text-ink-3 tnum">
              Vence el {formatDate(localDate(created.expires_at, tz))} a las{' '}
              {formatTime(created.expires_at, tz, timeFormat)}. Si lo pierdes, crea otro.
            </p>
          )}
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            <span className="text-[0.8125rem] font-medium" aria-hidden="true">
              Vence en
            </span>
            <Segmented
              label="Vence en"
              value={expiresIn}
              options={EXPIRATIONS}
              onChange={setExpiresIn}
              className="h-12! w-full! pointer-coarse:h-auto! [&>button]:flex-1 [&>button]:px-2"
            />
            <p className="text-[0.8125rem] text-ink-2">
              El enlace muestra una copia fija de estas horas. Si las corriges después, crea otro.
            </p>
          </div>
          <div className="flex gap-3 rounded-[16px] bg-warning-soft px-4 py-3.5 text-[0.8125rem]">
            <TriangleAlert className="mt-0.5 size-[18px] shrink-0 text-warning" strokeWidth={1.75} aria-hidden="true" />
            <div>
              <p className="text-[0.9375rem] font-semibold text-warning">Cualquiera que tenga el enlace podrá verlo</p>
              <p className="mt-1">
                Verá tu nombre, la empresa y las horas con sus descripciones, tarifas e importes, sin iniciar sesión. No
                verá tu documento, tu correo ni tus notas.
              </p>
            </div>
          </div>
          {create.isError && (
            <div
              role="alert"
              ref={createError}
              className="flex gap-3 rounded-[16px] border-[1.5px] border-danger bg-danger-soft px-4 py-3.5 text-[0.8125rem]"
            >
              <CircleAlert className="mt-0.5 size-[18px] shrink-0 text-danger" strokeWidth={1.75} aria-hidden="true" />
              <div>
                <p className="text-[0.9375rem] font-semibold text-danger">
                  {limited ? 'Llegaste al límite de 10 enlaces por día' : 'No se pudo crear el enlace'}
                </p>
                <p className="mt-1">
                  {limited
                    ? 'Inténtalo más tarde o envía el PDF. Tus enlaces vigentes siguen funcionando.'
                    : 'Revisa tu conexión e inténtalo de nuevo. No se compartió nada.'}
                </p>
              </div>
            </div>
          )}
        </>
      )}

      <section aria-labelledby="live-shares">
        <h3 id="live-shares" ref={listTitle} tabIndex={-1} className="text-[1.0625rem] font-semibold break-words">
          Enlaces vigentes de {report.company.name}
        </h3>
        {shares.data ? (
          shares.data.length === 0 ? (
            <p className="pt-4 text-[0.8125rem] text-ink-2">
              No hay enlaces vigentes. Cuando crees uno, podrás revocarlo desde aquí.
            </p>
          ) : (
            <ul className="mt-3 divide-y divide-line border-t border-line">
              {shares.data.map((share) => (
                <ShareRow
                  key={share.id}
                  share={share}
                  isNew={share.id === created?.id}
                  onRevoked={onRevoked}
                  companyId={companyId}
                />
              ))}
            </ul>
          )
        ) : shares.isError ? (
          <div className="flex items-center justify-between gap-3 pt-4">
            <p role="alert" className="text-[0.8125rem] font-medium text-danger">
              No se pudieron cargar tus enlaces vigentes.
            </p>
            <Button variant="secondary" className="shrink-0" onClick={() => void shares.refetch()}>
              Reintentar
            </Button>
          </div>
        ) : (
          <div className="flex flex-col gap-9 pt-6 pb-2" role="status">
            <span className="sr-only">Cargando enlaces vigentes…</span>
            {[0, 1].map((i) => (
              <div key={i} className="flex flex-col gap-2.5">
                <Skeleton className="h-3.5 w-45" />
                <Skeleton className="h-3.5 w-60" />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Dentro del diálogo: lo de fuera de un modal queda tapado e inerte, y no se anunciaría. */}
      <div role="status" className="pointer-events-none sticky bottom-0 flex justify-center empty:-mt-5">
        {revoked > 0 && (
          <p className="space toast-in flex items-center gap-3 rounded-full bg-space-850 px-4 py-3 text-[0.875rem] font-medium shadow-float">
            <CircleCheck className="size-[18px] shrink-0 text-success" aria-hidden="true" />
            Enlace revocado. Ya no abre.
          </p>
        )}
      </div>
    </div>
  );

  const copied = flash && copy === 'copied';
  const swap = 'col-start-1 row-start-1 size-[18px] transition-[opacity,scale] duration-160 motion-reduce:scale-100';
  const footer = created ? (
    <>
      <Button
        key="again"
        variant="secondary"
        onClick={() => {
          focusCreate.current = true;
          reset();
        }}
      >
        Crear otro
      </Button>
      <Button
        key="copy"
        variant="primary"
        ref={(el) => {
          if (el && focusCopy.current) {
            focusCopy.current = false;
            el.focus();
          }
        }}
        onClick={() => void copyLink(created.url)}
        icon={
          <span className="grid">
            <Copy className={`${swap} ${copied ? 'scale-90 opacity-0' : ''}`} strokeWidth={1.75} aria-hidden="true" />
            <Check className={`${swap} ${copied ? '' : 'scale-90 opacity-0'}`} strokeWidth={1.75} aria-hidden="true" />
          </span>
        }
      >
        {copied ? 'Copiado' : 'Copiar enlace'}
      </Button>
    </>
  ) : (
    <>
      <Button key="cancel" variant="secondary" onClick={onClose} disabled={creating}>
        Cancelar
      </Button>
      <Button
        key="create"
        variant="primary"
        loading={creating}
        ref={(el) => {
          if (el && !el.disabled && focusCreate.current) {
            focusCreate.current = false;
            el.focus();
          }
        }}
        onClick={submit}
        icon={
          retry ? (
            <RotateCcw className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
          ) : (
            <LinkIcon className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />
          )
        }
      >
        {creating ? 'Creando enlace…' : retry ? 'Reintentar' : 'Crear enlace'}
      </Button>
    </>
  );

  return { body, footer, creating };
}

function ShareRow({
  share,
  companyId,
  isNew,
  onRevoked,
}: {
  share: ShareItem;
  companyId: string;
  isNew: boolean;
  onRevoked: (id: string) => void;
}) {
  const { tz, timeFormat } = usePrefs();
  const revoke = useRevokeShare(companyId, onRevoked);
  const busy = revoke.isPending || revoke.isSuccess;
  const expires = formatDateTime(share.expires_at, tz, timeFormat);
  const name = `el enlace del ${periodText(share.period)}, vence ${expires}`;

  return (
    <li className="flex items-center justify-between gap-3 py-4">
      <div className="min-w-0 text-[0.8125rem] text-ink-2 tnum">
        <p className="flex flex-wrap items-center gap-x-2 text-[0.9375rem] font-medium text-ink">
          {periodText(share.period)}
          {isNew && (
            <span className="rounded-full bg-success-soft px-2 py-0.5 text-[0.6875rem] font-medium text-success">
              Nuevo
            </span>
          )}
        </p>
        <p className="mt-0.5">Creado {formatDateTime(share.created_at, tz, timeFormat)}</p>
        <p>Vence {expires}</p>
        {revoke.isError && (
          <p role="alert" className="mt-1 font-medium text-danger">
            No se pudo revocar. Inténtalo de nuevo.
          </p>
        )}
      </div>
      {/* `aria-disabled` y no `disabled`: el foco no se pierde mientras se revoca. */}
      <Button
        variant="danger"
        className="shrink-0 aria-disabled:opacity-45"
        aria-disabled={busy || undefined}
        aria-label={revoke.isError ? `Reintentar revocar ${name}` : busy ? `Revocando ${name}` : `Revocar ${name}`}
        onClick={() => !busy && revoke.mutate(share.id)}
      >
        {busy ? 'Revocando…' : revoke.isError ? 'Reintentar' : 'Revocar'}
      </Button>
    </li>
  );
}
