import { zodResolver } from '@hookform/resolvers/zod';
import { Info, Lock } from 'lucide-react';
import { useEffect, useId, useRef, type RefObject } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useLocation } from 'react-router';
import { z } from 'zod';

import { ApiError, errorMessage } from '../../api/client';
import { useSendFeedback } from '../../api/hooks';
import { formatCount, plural } from '../../lib/format';
import { useUser } from '../../session';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { FieldError, FormError, Textarea } from '../../ui/Field';
import { Segmented } from '../../ui/misc';
import { useToast } from '../../ui/Toast';

const MAX = 2000;
const NEAR = 1800;

/** La sección es el segundo tramo de la ruta: ni filtros ni identificadores. */
const SECTIONS: Record<string, string> = {
  dashboard: 'Dashboard',
  activities: 'Actividades',
  calendar: 'Calendario',
  companies: 'Empresas',
  reports: 'Reportes',
  settings: 'Configuración',
  admin: 'Administración',
};

const KINDS = {
  bug: {
    option: 'Un error',
    label: 'Cuéntanos qué pasó',
    placeholder: 'Qué hacías, qué esperabas y qué salió.',
    empty: 'Escribe qué pasó.',
    sent: 'Reporte enviado. Gracias.',
  },
  suggestion: {
    option: 'Una sugerencia',
    label: 'Cuéntanos tu idea',
    placeholder: 'Qué mejorarías y para qué te serviría.',
    empty: 'Escribe tu idea.',
    sent: 'Sugerencia enviada. Gracias.',
  },
};
type Kind = keyof typeof KINDS;

/** Cuenta como Python: un emoji es un carácter y los espacios de los extremos no cuentan. */
const length = (text: string) => [...text.trim()].length;

const schema = z
  .object({ kind: z.enum(['bug', 'suggestion']), section: z.string(), message: z.string() })
  .superRefine(({ kind, message }, ctx) => {
    const count = length(message);
    const error =
      count === 0
        ? KINDS[kind].empty
        : count > MAX
          ? `Te pasaste por ${plural(count - MAX, 'carácter', 'caracteres')}. Acorta el mensaje.`
          : null;
    if (error) ctx.addIssue({ code: 'custom', path: ['message'], message: error });
  });
type Values = z.infer<typeof schema>;

interface Props {
  open: boolean;
  onClose: () => void;
  returnFocus?: RefObject<HTMLElement | null>;
}

/** «Reportar o sugerir» (feedback.spec.md). Siempre montado, para animar la salida. */
export function FeedbackDialog({ open, onClose, returnFocus }: Props) {
  const user = useUser();
  const toast = useToast();
  const id = useId();
  const submit = useRef<HTMLButtonElement>(null);
  const section = useLocation().pathname.split('/')[2] ?? '';
  const send = useSendFeedback();
  const { register, handleSubmit, reset, setValue, setError, clearErrors, trigger, control, formState } =
    useForm<Values>({
      resolver: zodResolver(schema),
      defaultValues: { kind: 'bug', section, message: '' },
    });
  const [kind, message, openedIn] = useWatch({ control, name: ['kind', 'message', 'section'] });
  const sending = send.isPending;
  const fieldError = formState.errors.message?.message;
  const general = send.error && !(send.error instanceof ApiError && send.error.fieldMessage('message'));
  const count = length(message);
  const copy = KINDS[kind];

  // Cada apertura empieza limpia, con la sección de ese momento.
  useEffect(() => {
    if (!open) return;
    reset({ kind: 'bug', section, message: '' });
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // El botón pierde el foco al deshabilitarse: tras un fallo general se le devuelve.
  useEffect(() => {
    if (general) submit.current?.focus();
  }, [general]);

  const close = () => {
    if (sending) return;
    send.reset();
    clearErrors();
    onClose();
  };

  function pick(next: Kind) {
    setValue('kind', next);
    if (formState.isSubmitted) void trigger('message');
  }

  const onSubmit = handleSubmit((values) =>
    send.mutate(values, {
      onSuccess: () => {
        toast(copy.sent, 'success', `Si necesitamos más datos, te escribimos a ${user.email}.`);
        onClose();
      },
      onError: (error) => {
        const field = error instanceof ApiError && error.fieldMessage('message');
        if (field) setError('message', { message: field }, { shouldFocus: true });
      },
    }),
  );

  return (
    <Dialog
      open={open}
      onClose={close}
      closeDisabled={sending}
      returnFocus={returnFocus}
      title="Reportar o sugerir"
      fitTitle
      size="sm"
      footer={
        <>
          <Button onClick={close} disabled={sending} className="max-sm:flex-1">
            Cancelar
          </Button>
          <Button
            ref={submit}
            type="submit"
            form={`${id}-form`}
            variant="primary"
            loading={sending}
            className="max-sm:flex-1"
          >
            {sending ? 'Enviando…' : 'Enviar'}
          </Button>
        </>
      }
    >
      <form id={`${id}-form`} onSubmit={onSubmit} noValidate>
        <fieldset disabled={sending} className="flex min-w-0 flex-col gap-2 disabled:opacity-45">
          <span className="text-[0.8125rem] font-medium" aria-hidden="true">
            ¿Qué quieres enviar?
          </span>
          <Segmented
            label="¿Qué quieres enviar?"
            value={kind}
            options={(Object.keys(KINDS) as Kind[]).map((value) => ({ value, label: KINDS[value].option }))}
            onChange={pick}
            className="h-12! w-full! pointer-coarse:h-auto! [&>button]:flex-1"
          />
        </fieldset>

        <div className="mt-5 flex flex-col gap-2">
          <label htmlFor={`${id}-message`} className="text-[0.8125rem] font-medium">
            {copy.label}
          </label>
          <Textarea
            id={`${id}-message`}
            rows={5}
            className="min-h-34"
            placeholder={copy.placeholder}
            readOnly={sending}
            aria-invalid={!!fieldError}
            aria-describedby={`${fieldError ? `${id}-error ` : ''}${id}-hint ${id}-count`}
            {...register('message')}
          />
          {fieldError && <FieldError id={`${id}-error`}>{fieldError}</FieldError>}
          <div className="flex items-start justify-between gap-4 text-[0.8125rem]">
            <p id={`${id}-hint`} className="flex items-start gap-1.5">
              <Lock className="mt-0.5 size-3.5 shrink-0" strokeWidth={2} aria-hidden="true" />
              No escribas datos de clientes, importes ni contraseñas.
            </p>
            <p id={`${id}-count`} className={`tnum shrink-0 ${count > MAX ? 'text-danger' : 'text-ink-3'}`}>
              {formatCount(count)} / {formatCount(MAX)}
            </p>
          </div>
          {/* Solo cambia al cruzar un umbral: el contador no se lee en cada tecla. */}
          <p role="status" className="sr-only">
            {count > MAX
              ? `Pasaste el límite de ${formatCount(MAX)} caracteres.`
              : count >= NEAR
                ? `Te acercas al límite de ${formatCount(MAX)} caracteres.`
                : ''}
          </p>
        </div>

        <div className="mt-3 flex items-start gap-2.5 rounded-[var(--radius-field)] bg-ground px-3.5 py-3 text-[0.8125rem] text-ink-2">
          <Info className="mt-0.5 size-4 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <p className="[&_b]:font-semibold [&_b]:text-ink">
            Al enviar se agregan tu <b>nombre</b>, tu <b>correo</b>, la{' '}
            <b>sección{SECTIONS[openedIn] && ` (${SECTIONS[openedIn]})`}</b>, tu <b>navegador</b> y la{' '}
            <b>fecha y hora</b>. Nada más.
          </p>
        </div>

        <FormError message={general ? errorMessage(send.error) : null} className="mt-4" />
      </form>
    </Dialog>
  );
}
