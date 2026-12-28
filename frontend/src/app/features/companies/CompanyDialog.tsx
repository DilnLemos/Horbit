import { zodResolver } from '@hookform/resolvers/zod';
import { Check } from 'lucide-react';
import { useState, type CSSProperties } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';

import { useSaveCompany, type CompanyInput } from '../../api/hooks';
import { CURRENCIES, type Company, type Currency } from '../../api/types';
import { CURRENCY_LABELS } from '../../lib/format';
import { applyApiErrors } from '../../lib/forms';
import { moneyToInput, parseMoneyInput } from '../../lib/money';
import { stickerFill, stickerName } from '../../lib/stickers';
import { useUser } from '../../session';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Field, FormError, Input, Textarea } from '../../ui/Field';
import { Select } from '../../ui/Select';
import { useToast } from '../../ui/Toast';

/** Paleta de series de datos (misma que valida el backend). */
export const COMPANY_COLORS = ['#7C9CFF', '#4FD1C5', '#F6AD55', '#F687B3', '#9AE66E', '#B794F4', '#FC8181', '#63B3ED'];

const schema = z.object({
  name: z.string().trim().min(1, 'Escribe el nombre de la empresa.').max(120, 'Máximo 120 caracteres.'),
  tax_id: z.string().max(40, 'Máximo 40 caracteres.'),
  email: z.union([z.literal(''), z.email('Escribe un correo válido.')]),
  description: z.string().max(2000, 'Máximo 2000 caracteres.'),
  rate: z.string().refine((v) => parseMoneyInput(v) !== null, 'Escribe una tarifa válida, p. ej. 50.000.'),
  currency: z.enum(CURRENCIES as [Currency, ...Currency[]]),
  color: z.string(),
});
type Values = z.infer<typeof schema>;

export function CompanyDialog({ company, onClose }: { company?: Company; onClose: () => void }) {
  const user = useUser();
  const save = useSaveCompany();
  const toast = useToast();
  const [formError, setFormError] = useState<string | null>(null);
  const { register, handleSubmit, setError, control, formState } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: company?.name ?? '',
      tax_id: company?.tax_id ?? '',
      email: company?.email ?? '',
      description: company?.description ?? '',
      rate: moneyToInput(company?.default_hourly_rate ?? user.default_hourly_rate),
      currency: company?.currency ?? user.currency,
      color: company?.color ?? '',
    },
  });

  function onSubmit(v: Values) {
    setFormError(null);
    const body: CompanyInput = {
      name: v.name.trim(),
      tax_id: v.tax_id.trim() || null,
      email: v.email.trim() || null,
      description: v.description.trim() || null,
      default_hourly_rate: parseMoneyInput(v.rate)!,
      currency: v.currency,
      ...(v.color ? { color: v.color } : {}),
    };
    save.mutate(
      { id: company?.id, body },
      {
        onSuccess: () => {
          toast(company ? 'Empresa actualizada.' : 'Empresa creada.');
          onClose();
        },
        onError: (error) => setFormError(applyApiErrors(error, setError, { default_hourly_rate: 'rate' })),
      },
    );
  }

  const e = formState.errors;
  return (
    <Dialog
      open
      onClose={onClose}
      title={company ? 'Editar empresa' : 'Nueva empresa'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" type="submit" form="company-form" loading={save.isPending}>
            {company ? 'Guardar cambios' : 'Crear empresa'}
          </Button>
        </>
      }
    >
      <form
        id="company-form"
        onSubmit={handleSubmit(onSubmit)}
        className="grid grid-cols-1 gap-4 sm:grid-cols-2"
        noValidate
      >
        <Field label="Nombre" error={e.name?.message} className="sm:col-span-2">
          {(a) => <Input {...a} {...register('name')} maxLength={120} autoComplete="organization" />}
        </Field>
        <Field label="NIT o identificación (opcional)" error={e.tax_id?.message}>
          {(a) => <Input {...a} {...register('tax_id')} maxLength={40} placeholder="900.123.456-7" />}
        </Field>
        <Field label="Correo de facturación (opcional)" error={e.email?.message}>
          {(a) => <Input {...a} type="email" {...register('email')} autoComplete="off" />}
        </Field>
        <Field label="Tarifa por hora" error={e.rate?.message} hint="Se aplica a sus actividades sin tarifa propia.">
          {(a) => <Input {...a} inputMode="decimal" autoComplete="off" {...register('rate')} />}
        </Field>
        <Field
          label="Moneda"
          error={e.currency?.message}
          hint={company ? 'No se puede cambiar si ya tiene horas registradas.' : undefined}
        >
          {(a) => (
            <Controller
              control={control}
              name="currency"
              render={({ field }) => (
                <Select
                  {...a}
                  ref={field.ref}
                  value={field.value}
                  onChange={field.onChange}
                  options={CURRENCIES.map((c) => ({
                    value: c,
                    label: CURRENCY_LABELS[c].replace(` (${c})`, ''),
                    hint: c,
                  }))}
                />
              )}
            />
          )}
        </Field>
        <Field label="Descripción (opcional)" error={e.description?.message} className="sm:col-span-2">
          {(a) => <Textarea {...a} rows={2} {...register('description')} />}
        </Field>
        <Controller
          control={control}
          name="color"
          render={({ field }) => (
            <fieldset className="sm:col-span-2">
              <legend className="mb-2 text-[0.8125rem] font-medium text-ink">
                Color de su planeta{' '}
                {company ? '' : <span className="font-normal text-ink-3">(automático si no eliges)</span>}
              </legend>
              <div className="flex flex-wrap gap-2.5">
                {COMPANY_COLORS.map((color) => {
                  const selected = field.value.toUpperCase() === color;
                  const name = stickerName(color);
                  return (
                    <label key={color} className="relative cursor-pointer" title={name}>
                      <input
                        type="radio"
                        name={field.name}
                        value={color}
                        checked={selected}
                        onChange={() => field.onChange(color)}
                        className="peer sr-only"
                      />
                      <span className="sr-only">{name}</span>
                      <span
                        className={`grid size-11 place-items-center rounded-full border-[1.5px] transition-[border-color,transform] duration-160 ease-[var(--ease-out-expo)] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-solar active:scale-95 ${
                          selected ? 'border-ink' : 'border-transparent hover:border-line-strong'
                        }`}
                        aria-hidden="true"
                      >
                        <span
                          className="planet grid size-8 place-items-center"
                          style={{ '--c': stickerFill(color) } as CSSProperties}
                        >
                          {selected && <Check className="relative z-10 size-4 text-[#0d0d12]" strokeWidth={2.5} />}
                        </span>
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}
        />
        <div className="sm:col-span-2">
          <FormError message={formError} />
        </div>
      </form>
    </Dialog>
  );
}
