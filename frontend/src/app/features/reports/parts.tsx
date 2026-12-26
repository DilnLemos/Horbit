/** Piezas comunes de los dos diálogos de PDF de Reportes. */
import { CircleAlert, Download, RotateCcw } from 'lucide-react';
import type { ReactNode } from 'react';

import { ApiError, errorMessage } from '../../api/client';
import { Button } from '../../ui/Button';
import { Checkbox } from '../../ui/Field';

export function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="grid grid-cols-[6rem_minmax(0,1fr)] items-center gap-4 py-3.5 sm:grid-cols-[7.5rem_minmax(0,1fr)]">
      <dt className="text-[0.875rem] text-ink-2">{label}</dt>
      <dd className="min-w-0">{children}</dd>
    </div>
  );
}

export function SignaturesField({
  checked,
  disabled,
  onChange,
}: {
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <div className="text-[0.9375rem]">
      <Checkbox
        label="Incluir espacio para firmas"
        hint="Nombre, firma y fecha de «Prestador» y «Aprobado por»."
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
      />
    </div>
  );
}

export function PdfError({ error }: { error: unknown }) {
  return (
    <>
      {error !== null && (
        <div
          role="alert"
          className="mt-5 flex gap-3 rounded-[16px] border-[1.5px] border-danger bg-danger-soft px-4 py-3.5 text-[0.875rem]"
        >
          <CircleAlert className="mt-px size-[18px] shrink-0 text-danger" strokeWidth={1.75} aria-hidden="true" />
          <div>
            <p className="font-semibold text-danger">No se pudo generar el PDF</p>
            <p className="mt-0.5 text-ink">
              {error instanceof ApiError && error.code === 'network_error'
                ? 'Revisa tu conexión e inténtalo de nuevo.'
                : errorMessage(error)}{' '}
              Tus datos no cambiaron.
            </p>
          </div>
        </div>
      )}
    </>
  );
}

export function PdfFooter({
  form,
  generating,
  failed,
  onClose,
}: {
  form: string;
  generating: boolean;
  failed: boolean;
  onClose: () => void;
}) {
  const Icon = failed ? RotateCcw : Download;
  return (
    <>
      <Button variant="secondary" onClick={onClose} disabled={generating}>
        Cancelar
      </Button>
      <Button
        variant="primary"
        loading={generating}
        type="submit"
        form={form}
        icon={<Icon className="size-[18px]" strokeWidth={1.75} aria-hidden="true" />}
      >
        {generating ? 'Generando PDF…' : failed ? 'Reintentar' : 'Descargar PDF'}
      </Button>
    </>
  );
}
